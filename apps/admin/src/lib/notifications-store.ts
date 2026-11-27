import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { WS_URL } from '@bautistago/ws-client';
import { ordersApi, productsApi } from './api';
import { authStorage } from './auth-storage';
import { Order, OrderStatus, Product } from './types';
import { ensureAudioUnlocked, playAlertSound, SoundTone } from './sound';

export type NotificationCategory =
  | 'NEW_ORDER'
  | 'READY_DISPATCH'
  | 'IN_ROUTE'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'LOW_STOCK'
  | 'SYSTEM';

export interface AdminNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  href?: string;
}

interface SoundPrefs {
  soundEnabled: boolean;
  volume: number;
  tone: SoundTone;
}

interface PersistedNotifMeta {
  readIds: string[];
  dismissedIds: string[];
  customItems: AdminNotification[];
}

const SOUND_PREFS_KEY = 'bautistago_admin_sound_prefs';
const NOTIF_META_KEY = 'bautistago_admin_notif_meta';

function loadSoundPrefs(): SoundPrefs {
  if (typeof window === 'undefined') {
    return { soundEnabled: true, volume: 0.8, tone: 'chime' };
  }
  try {
    const raw = localStorage.getItem(SOUND_PREFS_KEY);
    if (!raw) return { soundEnabled: true, volume: 0.8, tone: 'chime' };
    const parsed = JSON.parse(raw) as Partial<SoundPrefs>;
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      volume: typeof parsed.volume === 'number' ? Math.max(0.1, Math.min(1, parsed.volume)) : 0.8,
      tone:
        parsed.tone === 'chime' || parsed.tone === 'executive' || parsed.tone === 'urgent'
          ? parsed.tone
          : 'chime',
    };
  } catch {
    return { soundEnabled: true, volume: 0.8, tone: 'chime' };
  }
}

function saveSoundPrefs(prefs: SoundPrefs) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignorar errores de cuota de almacenamiento
  }
}

function loadNotifMeta(): PersistedNotifMeta {
  if (typeof window === 'undefined') {
    return { readIds: [], dismissedIds: [], customItems: [] };
  }
  try {
    const raw = sessionStorage.getItem(NOTIF_META_KEY);
    if (!raw) return { readIds: [], dismissedIds: [], customItems: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedNotifMeta>;
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
    };
  } catch {
    return { readIds: [], dismissedIds: [], customItems: [] };
  }
}

function saveNotifMeta(meta: PersistedNotifMeta) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      NOTIF_META_KEY,
      JSON.stringify({
        readIds: meta.readIds.slice(-200),
        dismissedIds: meta.dismissedIds.slice(-200),
        customItems: meta.customItems.slice(0, 30),
      })
    );
  } catch {
    // Ignorar errores de cuota
  }
}

// Estado interno del monitor en tiempo real (singleton en cliente)
let pollIntervalId: ReturnType<typeof setInterval> | null = null;
let activeSocket: Socket | null = null;
let hasCompletedInitialSync = false;
const knownOrderStatuses = new Map<string, OrderStatus>();
const knownOutOfStockIds = new Set<string>();

function buildOrderNotification(
  order: Order,
  readSet: Set<string>
): AdminNotification | null {
  const customerName = order.customer?.name || 'Cliente Mostrador';
  const totalFormatted = `$${Number(order.total || 0).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  if (order.status === 'PENDING_KITCHEN') {
    const id = `order-pending-${order.id}`;
    return {
      id,
      category: 'NEW_ORDER',
      title: `Nueva comanda #${order.orderNumber}`,
      message: `${customerName} • ${totalFormatted} MXN en espera de preparación en cazo.`,
      createdAt: order.createdAt || new Date().toISOString(),
      read: readSet.has(id),
      href: '/deliveries',
    };
  }

  if (order.status === 'IN_PREPARATION') {
    const id = `order-prep-${order.id}`;
    return {
      id,
      category: 'NEW_ORDER',
      title: `Comanda #${order.orderNumber} en cazo`,
      message: `En pesaje y preparación para ${customerName} (${totalFormatted} MXN).`,
      createdAt: order.createdAt || new Date().toISOString(),
      read: readSet.has(id),
      href: '/deliveries',
    };
  }

  if (order.status === 'READY_FOR_PICKUP') {
    const id = `order-ready-${order.id}`;
    const needsDriver = order.orderType === 'DELIVERY' && !order.driverId;
    return {
      id,
      category: 'READY_DISPATCH',
      title: `Comanda #${order.orderNumber} lista para despacho`,
      message: needsDriver
        ? `Pedido listo sin repartidor asignado • ${customerName}.`
        : `Pedido empaquetado listo para entrega • ${customerName}.`,
      createdAt: order.createdAt || new Date().toISOString(),
      read: readSet.has(id),
      href: '/deliveries',
    };
  }

  if (order.status === 'OUT_FOR_DELIVERY') {
    const id = `order-route-${order.id}`;
    const driverName = order.driver?.name ? ` con ${order.driver.name}` : '';
    return {
      id,
      category: 'IN_ROUTE',
      title: `Reparto activo #${order.orderNumber}`,
      message: `En ruta hacia ${order.deliveryAddress || customerName}${driverName}.`,
      createdAt: order.createdAt || new Date().toISOString(),
      read: readSet.has(id),
      href: '/deliveries',
    };
  }

  return null;
}

function buildStockNotification(
  product: Product,
  readSet: Set<string>
): AdminNotification | null {
  if (product.isAvailable || product.deletedAt) return null;
  const id = `stock-out-${product.id}`;
  return {
    id,
    category: 'LOW_STOCK',
    title: `Corte agotado: ${product.name}`,
    message: `Marcado sin existencias en cazo (${product.category || 'Catálogo general'}).`,
    createdAt: new Date().toISOString(),
    read: readSet.has(id),
    href: '/catalog',
  };
}

interface NotificationStoreState {
  notifications: AdminNotification[];
  soundEnabled: boolean;
  volume: number;
  tone: SoundTone;
  isPlayingPreview: boolean;
  isSyncing: boolean;
  wsConnected: boolean;
  hydrated: boolean;

  hydrate: () => void;
  startRealtime: () => void;
  stopRealtime: () => void;
  syncNow: (silent?: boolean) => Promise<void>;

  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  setVolume: (volume: number) => void;
  setTone: (tone: SoundTone) => void;
  playTestSound: (overrideTone?: SoundTone) => Promise<boolean>;

  pushNotification: (
    item: Omit<AdminNotification, 'id' | 'createdAt' | 'read'> & {
      id?: string;
      playSound?: boolean;
    }
  ) => void;
  triggerSampleNotification: () => Promise<void>;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissNotification: (id: string) => void;
  clearAllNotifications: () => void;
}

export const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  notifications: [],
  soundEnabled: true,
  volume: 0.8,
  tone: 'chime',
  isPlayingPreview: false,
  isSyncing: false,
  wsConnected: false,
  hydrated: false,

  hydrate: () => {
    if (typeof window === 'undefined' || get().hydrated) return;
    const prefs = loadSoundPrefs();
    const meta = loadNotifMeta();
    const readSet = new Set(meta.readIds);
    const dismissedSet = new Set(meta.dismissedIds);

    const restoredCustom = meta.customItems
      .filter((item) => !dismissedSet.has(item.id))
      .map((item) => ({ ...item, read: item.read || readSet.has(item.id) }));

    set({
      soundEnabled: prefs.soundEnabled,
      volume: prefs.volume,
      tone: prefs.tone,
      notifications: restoredCustom,
      hydrated: true,
    });
  },

  syncNow: async (silent = false) => {
    if (typeof window === 'undefined') return;
    if (!authStorage.getToken()) return;

    if (!silent) {
      set({ isSyncing: true });
    }

    try {
      const [ordersRes, products] = await Promise.all([
        ordersApi
          .list({ limit: 50 })
          .catch(() => ({ items: [] as Order[], total: 0, page: 1, totalPages: 1 })),
        productsApi.list(true).catch(() => [] as Product[]),
      ]);

      const orders = ordersRes.items || [];
      const meta = loadNotifMeta();
      const readSet = new Set(meta.readIds);
      const dismissedSet = new Set(meta.dismissedIds);

      let shouldRingAlert = false;
      const dynamicTransitions: AdminNotification[] = [];

      // Detectar cambios en tiempo real después de la carga inicial
      orders.forEach((order) => {
        const prevStatus = knownOrderStatuses.get(order.id);
        if (hasCompletedInitialSync) {
          if (!prevStatus) {
            shouldRingAlert = true;
          } else if (prevStatus !== order.status) {
            shouldRingAlert = true;
            if (order.status === 'DELIVERED') {
              const deliveredId = `order-delivered-${order.id}-${Date.now()}`;
              dynamicTransitions.push({
                id: deliveredId,
                category: 'DELIVERED',
                title: `Pedido #${order.orderNumber} entregado`,
                message: `Entrega completada con éxito para ${order.customer?.name || 'el cliente'}.`,
                createdAt: new Date().toISOString(),
                read: false,
                href: '/deliveries',
              });
            } else if (order.status === 'CANCELLED') {
              const cancelledId = `order-cancelled-${order.id}-${Date.now()}`;
              dynamicTransitions.push({
                id: cancelledId,
                category: 'CANCELLED',
                title: `Comanda #${order.orderNumber} cancelada`,
                message: `El pedido de ${order.customer?.name || 'mostrador'} fue cancelado.`,
                createdAt: new Date().toISOString(),
                read: false,
                href: '/deliveries',
              });
            }
          }
        }
        knownOrderStatuses.set(order.id, order.status);
      });

      products.forEach((prod) => {
        const isOut = !prod.isAvailable && !prod.deletedAt;
        if (hasCompletedInitialSync && isOut && !knownOutOfStockIds.has(prod.id)) {
          shouldRingAlert = true;
        }
        if (isOut) {
          knownOutOfStockIds.add(prod.id);
        } else {
          knownOutOfStockIds.delete(prod.id);
        }
      });

      hasCompletedInitialSync = true;

      // Construir notificaciones activas desde órdenes y productos reales
      const activeItems: AdminNotification[] = [];

      orders.forEach((order) => {
        const n = buildOrderNotification(order, readSet);
        if (n && !dismissedSet.has(n.id)) {
          activeItems.push(n);
        }
      });

      products.forEach((prod) => {
        const n = buildStockNotification(prod, readSet);
        if (n && !dismissedSet.has(n.id)) {
          activeItems.push(n);
        }
      });

      // Preservar notificaciones de eventos / personalizadas recientes no descartadas
      const mergedCustom = [...dynamicTransitions, ...meta.customItems].filter(
        (item) => !dismissedSet.has(item.id)
      );

      // Deduplicar por id y ordenar más recientes primero
      const byId = new Map<string, AdminNotification>();
      [...mergedCustom, ...activeItems].forEach((item) => {
        if (!byId.has(item.id)) {
          byId.set(item.id, {
            ...item,
            read: item.read || readSet.has(item.id),
          });
        }
      });

      const sorted = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      if (dynamicTransitions.length > 0) {
        saveNotifMeta({
          ...meta,
          customItems: [...dynamicTransitions, ...meta.customItems].slice(0, 30),
        });
      }

      set({ notifications: sorted, isSyncing: false });

      if (shouldRingAlert && get().soundEnabled) {
        void get().playTestSound();
      }
    } catch {
      set({ isSyncing: false });
    }
  },

  startRealtime: () => {
    if (typeof window === 'undefined') return;
    ensureAudioUnlocked();
    get().hydrate();

    if (!pollIntervalId) {
      void get().syncNow(true);
      pollIntervalId = setInterval(() => {
        void get().syncNow(true);
      }, 20000);
    }

    if (!activeSocket && WS_URL) {
      try {
        const token = authStorage.getToken();
        const socket = io(WS_URL, {
          transports: ['websocket', 'polling'],
          auth: token ? { token } : undefined,
          reconnectionAttempts: 5,
          reconnectionDelay: 4000,
        });

        socket.on('connect', () => {
          set({ wsConnected: true });
        });

        socket.on('disconnect', () => {
          set({ wsConnected: false });
        });

        const realtimeEvents = [
          'order:created',
          'order:new',
          'order:updated',
          'order:statusChanged',
          'orders:updated',
          'product:updated',
        ];

        realtimeEvents.forEach((eventName) => {
          socket.on(eventName, () => {
            void get().syncNow(true);
          });
        });

        activeSocket = socket;
      } catch {
        // El respaldo por polling HTTP continúa activo
      }
    }
  },

  stopRealtime: () => {
    if (pollIntervalId) {
      clearInterval(pollIntervalId);
      pollIntervalId = null;
    }
    if (activeSocket) {
      activeSocket.disconnect();
      activeSocket = null;
    }
    set({ wsConnected: false });
  },

  setSoundEnabled: (enabled: boolean) => {
    const { volume, tone } = get();
    // Disparar primero el sonido de forma síncrona en el evento del clic antes de mutar estado
    if (enabled) {
      void get().playTestSound();
    }
    saveSoundPrefs({ soundEnabled: enabled, volume, tone });
    set({ soundEnabled: enabled });
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    get().setSoundEnabled(next);
  },

  setVolume: (volume: number) => {
    const clamped = Math.max(0.1, Math.min(1, volume));
    const { soundEnabled, tone } = get();
    saveSoundPrefs({ soundEnabled, volume: clamped, tone });
    set({ volume: clamped });
  },

  setTone: (tone: SoundTone) => {
    const { soundEnabled, volume } = get();
    // Reproducir primero dentro del gesto de usuario antes de re-renderizar
    void get().playTestSound(tone);
    saveSoundPrefs({ soundEnabled, volume, tone });
    set({ tone });
  },

  playTestSound: async (overrideTone?: SoundTone) => {
    const { tone, volume } = get();
    // Iniciar el audio ANTES de set() para conservar el token de gesto de usuario en Safari/macOS
    const soundPromise = playAlertSound(overrideTone || tone, volume);
    set({ isPlayingPreview: true });
    const ok = await soundPromise;
    setTimeout(() => {
      set({ isPlayingPreview: false });
    }, 750);
    return ok;
  },

  pushNotification: ({ id, category, title, message, href, playSound }) => {
    const meta = loadNotifMeta();
    const newItem: AdminNotification = {
      id: id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category,
      title,
      message,
      createdAt: new Date().toISOString(),
      read: false,
      href,
    };

    const updatedCustom = [
      newItem,
      ...meta.customItems.filter((c) => c.id !== newItem.id),
    ].slice(0, 30);

    const updatedDismissed = meta.dismissedIds.filter((d) => d !== newItem.id);
    const updatedRead = meta.readIds.filter((r) => r !== newItem.id);

    saveNotifMeta({
      readIds: updatedRead,
      dismissedIds: updatedDismissed,
      customItems: updatedCustom,
    });

    set((state) => ({
      notifications: [
        newItem,
        ...state.notifications.filter((n) => n.id !== newItem.id),
      ],
    }));

    if (playSound && get().soundEnabled) {
      void get().playTestSound();
    }
  },

  triggerSampleNotification: async () => {
    // Iniciar el sonido en la primera línea síncrona del clic antes de actualizar sessionStorage/React
    const soundPromise = get().playTestSound();
    const folio = Math.floor(1000 + Math.random() * 9000);
    get().pushNotification({
      category: 'NEW_ORDER',
      title: `Prueba de alerta • Comanda #BAU-${folio}`,
      message: 'Notificación de prueba generada desde el panel de control con alerta sonora.',
      href: '/deliveries',
      playSound: false,
    });
    await soundPromise;
  },

  markAsRead: (id: string) => {
    const meta = loadNotifMeta();
    const readIds = meta.readIds.includes(id) ? meta.readIds : [...meta.readIds, id];
    const customItems = meta.customItems.map((c) =>
      c.id === id ? { ...c, read: true } : c
    );
    saveNotifMeta({ ...meta, readIds, customItems });

    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  },

  markAllAsRead: () => {
    const current = get().notifications;
    const meta = loadNotifMeta();
    const allIds = Array.from(new Set([...meta.readIds, ...current.map((n) => n.id)]));
    const customItems = meta.customItems.map((c) => ({ ...c, read: true }));
    saveNotifMeta({ ...meta, readIds: allIds, customItems });

    set({
      notifications: current.map((n) => ({ ...n, read: true })),
    });
  },

  dismissNotification: (id: string) => {
    const meta = loadNotifMeta();
    const dismissedIds = meta.dismissedIds.includes(id)
      ? meta.dismissedIds
      : [...meta.dismissedIds, id];
    const customItems = meta.customItems.filter((c) => c.id !== id);
    saveNotifMeta({ ...meta, dismissedIds, customItems });

    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    }));
  },

  clearAllNotifications: () => {
    const current = get().notifications;
    const meta = loadNotifMeta();
    const dismissedIds = Array.from(
      new Set([...meta.dismissedIds, ...current.map((n) => n.id)])
    );
    saveNotifMeta({
      readIds: meta.readIds,
      dismissedIds,
      customItems: [],
    });

    set({ notifications: [] });
  },
}));
