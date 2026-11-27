/**
 * Motor dual de alertas sonoras para BautistaGo Admin (macOS / Windows / iOS / Android).
 *
 * - Genera en memoria buffers WAV PCM de 16 bits (44.1 kHz) con margen de encendido de DAC
 *   (60 ms) para evitar que CoreAudio en macOS recorte el inicio cuando el hardware de audio
 *   estaba en reposo.
 * - Mantiene referencias activas de `HTMLAudioElement` en memoria hasta finalizar cada nota
 *   para impedir que el recolector de basura corte la reproducción a mitad del timbre.
 * - Incluye respaldo automático con Web Audio API si el elemento `<audio>` es bloqueado.
 */

export type SoundTone = 'chime' | 'executive' | 'urgent';

export const SOUND_TONE_LABELS: Record<SoundTone, { label: string; description: string }> = {
  chime: {
    label: 'Campana de Comanda',
    description: 'Campanilla brillante de cocina para nuevas órdenes',
  },
  executive: {
    label: 'Timbre Ejecutivo',
    description: 'Acorde doble claro para avisos gerenciales',
  },
  urgent: {
    label: 'Alerta Prioritaria',
    description: 'Timbre repetido de alta intensidad acústica',
  },
};

interface NoteEvent {
  freq: number;
  startSec: number;
  durationSec: number;
  gain: number;
  brightness?: number;
}

const SAMPLE_RATE = 44100;

// Se incluye un margen inicial de 0.06s para despertar el DAC de audio en macOS sin perder el ataque
const TONE_NOTES: Record<SoundTone, { totalDurationSec: number; notes: NoteEvent[] }> = {
  // Campana triple ascendente clara y potente (La5 -> Do#6 -> Mi6)
  chime: {
    totalDurationSec: 1.3,
    notes: [
      { freq: 880.0, startSec: 0.06, durationSec: 0.45, gain: 0.9, brightness: 1.05 },
      { freq: 1108.73, startSec: 0.24, durationSec: 0.48, gain: 0.95, brightness: 1.1 },
      { freq: 1318.51, startSec: 0.43, durationSec: 0.8, gain: 1.0, brightness: 1.2 },
    ],
  },
  // Timbre ejecutivo moderno de dos tonos (Sol5 -> Re6)
  executive: {
    totalDurationSec: 1.15,
    notes: [
      { freq: 783.99, startSec: 0.06, durationSec: 0.42, gain: 0.9, brightness: 0.9 },
      { freq: 1174.66, startSec: 0.28, durationSec: 0.8, gain: 1.0, brightness: 1.05 },
    ],
  },
  // Alerta prioritaria tipo POS de restaurante (Si5 -> Si5 -> Fa#6 -> Fa#6)
  urgent: {
    totalDurationSec: 1.35,
    notes: [
      { freq: 987.77, startSec: 0.06, durationSec: 0.2, gain: 0.95, brightness: 1.25 },
      { freq: 987.77, startSec: 0.27, durationSec: 0.2, gain: 0.95, brightness: 1.25 },
      { freq: 1479.98, startSec: 0.49, durationSec: 0.3, gain: 1.0, brightness: 1.3 },
      { freq: 1479.98, startSec: 0.81, durationSec: 0.48, gain: 1.0, brightness: 1.3 },
    ],
  },
};

const wavBlobUrlCache = new Map<SoundTone, string>();
const activeAudioPool = new Set<HTMLAudioElement>();
let sharedAudioContext: AudioContext | null = null;
let unlockListenersAttached = false;

function buildWavArrayBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numSamples = samples.length;
  const bytesPerSample = 2; // 16-bit PCM
  const dataSize = numSamples * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // Cabecera RIFF WAVE estándar (Mono, 16-bit PCM, 44.1 kHz)
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const intSample = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, intSample, true);
    offset += 2;
  }

  return buffer;
}

function getOrBuildToneBlobUrl(tone: SoundTone): string {
  const cached = wavBlobUrlCache.get(tone);
  if (cached) return cached;

  const spec = TONE_NOTES[tone] || TONE_NOTES.chime;
  const totalSamples = Math.ceil(spec.totalDurationSec * SAMPLE_RATE);
  const mix = new Float32Array(totalSamples);

  // Señal imperceptible de activación durante los primeros 50ms para despertar CoreAudio en Mac
  const warmupSamples = Math.min(totalSamples, Math.floor(0.05 * SAMPLE_RATE));
  for (let i = 0; i < warmupSamples; i++) {
    mix[i] = Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE) * 0.0002;
  }

  for (const note of spec.notes) {
    const startIdx = Math.floor(note.startSec * SAMPLE_RATE);
    const lenSamples = Math.floor(note.durationSec * SAMPLE_RATE);
    const bright = note.brightness ?? 1.0;

    for (let i = 0; i < lenSamples && startIdx + i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.006);
      const bodyDecay = Math.exp((-4.2 * t) / note.durationSec);
      const strikeDecay = Math.exp(-35 * t);

      const fundamental = Math.sin(2 * Math.PI * note.freq * t);
      const octave = 0.48 * bright * Math.sin(2 * Math.PI * note.freq * 2 * t);
      const fifth = 0.28 * bright * Math.sin(2 * Math.PI * note.freq * 3 * t) * Math.exp(-7 * t);
      const strike = 0.25 * bright * Math.sin(2 * Math.PI * note.freq * 4 * t) * strikeDecay;

      mix[startIdx + i] += (fundamental + octave + fifth + strike) * attack * bodyDecay * note.gain;
    }
  }

  // Normalizar al 95% de escala completa para volumen nítido y audible en cualquier equipo
  let peak = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const abs = Math.abs(mix[i]);
    if (abs > peak) peak = abs;
  }
  const normFactor = 0.95 / peak;
  for (let i = 0; i < totalSamples; i++) {
    mix[i] = Math.tanh(mix[i] * normFactor * 1.2);
  }

  const wavBuffer = buildWavArrayBuffer(mix, SAMPLE_RATE);
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  const blobUrl = URL.createObjectURL(blob);
  wavBlobUrlCache.set(tone, blobUrl);
  return blobUrl;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

/**
 * Pre-genera los tonos WAV y desbloquea el audio en la primera interacción del usuario.
 */
export function ensureAudioUnlocked(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  try {
    getOrBuildToneBlobUrl('chime');
    getOrBuildToneBlobUrl('executive');
    getOrBuildToneBlobUrl('urgent');
  } catch {
    // Ignorar en entornos sin Blob
  }

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

async function playFallbackWebAudio(tone: SoundTone, clampedVolume: number): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state !== 'running') {
      await ctx.resume();
    }

    const spec = TONE_NOTES[tone] || TONE_NOTES.chime;
    const baseTime = ctx.currentTime + 0.04;

    spec.notes.forEach((note) => {
      const start = baseTime + note.startSec;
      const end = start + note.durationSec;

      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(note.freq, start);

      oscHarm.type = 'sine';
      oscHarm.frequency.setValueAtTime(note.freq * 2, start);

      const peakGain = Math.min(0.9, 0.72 * clampedVolume * note.gain);
      gainNode.gain.setValueAtTime(0.001, start);
      gainNode.gain.linearRampToValueAtTime(peakGain, start + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.001, end);

      oscMain.connect(gainNode);
      oscHarm.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscMain.start(start);
      oscHarm.start(start);
      oscMain.stop(end + 0.03);
      oscHarm.stop(end + 0.03);
    });

    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export async function playAlertSound(
  tone: SoundTone = 'chime',
  volume: number = 0.85
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const clampedVolume = Math.max(0.1, Math.min(1, volume));

  // Activar WebAudio en paralelo por si se requiere en alertas en segundo plano
  const ctx = getAudioContext();
  if (ctx && ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
  }

  // 1. Reproducir WAV PCM de 16 bits vía HTMLAudioElement retenido en pool activo
  try {
    const blobUrl = getOrBuildToneBlobUrl(tone);
    const audio = new Audio(blobUrl);
    audio.volume = clampedVolume;
    activeAudioPool.add(audio);

    const cleanup = () => {
      activeAudioPool.delete(audio);
    };
    audio.addEventListener('ended', cleanup, { once: true });
    audio.addEventListener('error', cleanup, { once: true });
    setTimeout(cleanup, 3000);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      await playPromise;
    }
    return true;
  } catch {
    // 2. Si el elemento multimedia falló, ejecutar sintetizador Web Audio API
    return playFallbackWebAudio(tone, clampedVolume);
  }
}
