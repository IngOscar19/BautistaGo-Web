/**
 * Sintetizador de alertas sonoras con Web Audio API para BautistaGo Admin.
 * No depende de archivos externos (.mp3/.wav), garantizando reproducción
 * instantánea en línea o sin conexión en cualquier navegador moderno.
 */

export type SoundTone = 'chime' | 'executive' | 'urgent';

export const SOUND_TONE_LABELS: Record<SoundTone, { label: string; description: string }> = {
  chime: {
    label: 'Campana de Comanda',
    description: 'Acorde cálido de cocina para nuevas órdenes',
  },
  executive: {
    label: 'Timbre Ejecutivo',
    description: 'Tono doble suave para avisos de gestión',
  },
  urgent: {
    label: 'Alerta Prioritaria',
    description: 'Pulso triple de alta visibilidad acústica',
  },
};

let sharedAudioContext: AudioContext | null = null;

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

interface NoteSpec {
  freq: number;
  startOffset: number;
  duration: number;
  type?: OscillatorType;
  gainMultiplier?: number;
}

const TONE_SEQUENCES: Record<SoundTone, NoteSpec[]> = {
  // Acorde ascendente estilo campana de despacho (Mi5 -> Si5 -> Mi6 + armónico suave)
  chime: [
    { freq: 659.25, startOffset: 0, duration: 0.38, type: 'sine', gainMultiplier: 0.9 },
    { freq: 1318.51, startOffset: 0, duration: 0.22, type: 'triangle', gainMultiplier: 0.25 },
    { freq: 987.77, startOffset: 0.13, duration: 0.42, type: 'sine', gainMultiplier: 0.95 },
    { freq: 1318.51, startOffset: 0.27, duration: 0.62, type: 'sine', gainMultiplier: 1.0 },
    { freq: 2637.02, startOffset: 0.27, duration: 0.35, type: 'sine', gainMultiplier: 0.2 },
  ],
  // Timbre ejecutivo limpio de dos notas (Do5 -> Sol5)
  executive: [
    { freq: 523.25, startOffset: 0, duration: 0.28, type: 'sine', gainMultiplier: 0.85 },
    { freq: 783.99, startOffset: 0.16, duration: 0.52, type: 'sine', gainMultiplier: 1.0 },
    { freq: 1567.98, startOffset: 0.16, duration: 0.3, type: 'triangle', gainMultiplier: 0.18 },
  ],
  // Alerta prioritaria (La5 -> La5 -> Re6)
  urgent: [
    { freq: 880, startOffset: 0, duration: 0.16, type: 'triangle', gainMultiplier: 0.9 },
    { freq: 880, startOffset: 0.18, duration: 0.16, type: 'triangle', gainMultiplier: 0.95 },
    { freq: 1174.66, startOffset: 0.36, duration: 0.48, type: 'sine', gainMultiplier: 1.0 },
  ],
};

export async function playAlertSound(
  tone: SoundTone = 'chime',
  volume: number = 0.8
): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const clampedVolume = Math.max(0.05, Math.min(1, volume));
    const now = ctx.currentTime;
    const notes = TONE_SEQUENCES[tone] || TONE_SEQUENCES.chime;

    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = note.type || 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.startOffset);

      const peakGain = 0.32 * clampedVolume * (note.gainMultiplier ?? 1);
      const noteStart = now + note.startOffset;
      const noteEnd = noteStart + note.duration;

      // Ataque suave de 12ms para evitar clics y caída exponencial natural
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.linearRampToValueAtTime(peakGain, noteStart + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(noteStart);
      osc.stop(noteEnd + 0.02);
    });

    return true;
  } catch {
    return false;
  }
}
