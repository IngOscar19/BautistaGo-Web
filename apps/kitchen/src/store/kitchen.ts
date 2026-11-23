"use client";

import { create } from "zustand";
import { ApiError, type Order, type OrderStatus, type Product } from "@bautistago/api-client";
import { api } from "@/lib/api";
import { shortFolio } from "@/lib/format";

export const ACTIVE_STATUSES: OrderStatus[] = ["PENDING_KITCHEN", "IN_PREPARATION", "READY_FOR_PICKUP"];

export type SocketStatus = "connecting" | "connected" | "disconnected" | "error";

export interface Toast {
  id: number;
  kind: "info" | "success" | "error" | "new";
  message: string;
}

interface KitchenState {
  orders: Record<string, Order>;
  products: Record<string, Product>;
  loading: boolean;
  lastSync: number | null;
  socketStatus: SocketStatus;
  chicharra: boolean;
  /** Órdenes recién llegadas por socket (badge ¡NUEVA!). */
  freshIds: Record<string, true>;
  /** Peticiones en curso por orden (evita doble toque). */
  busy: Record<string, true>;
  /** Checklist local de empaque: orderId → índices de items marcados. */
  checklist: Record<string, number[]>;
  toasts: Toast[];

  loadActive: () => Promise<void>;
  loadProducts: () => Promise<void>;
  fetchOrder: (id: string) => Promise<Order | null>;
  upsertOrder: (order: Order) => void;
  setSocketStatus: (s: SocketStatus) => void;
  markFresh: (id: string) => void;
  toggleChicharra: () => void;
  toggleItem: (orderId: string, index: number) => void;
  advance: (order: Order) => Promise<void>;
  handOff: (order: Order) => Promise<void>;
  cancel: (order: Order, reason?: string) => Promise<void>;
  setAvailability: (productId: string, isAvailable: boolean) => Promise<void>;
  toast: (kind: Toast["kind"], message: string) => void;
  dismissToast: (id: number) => void;
  reset: () => void;
}

let toastSeq = 0;

const CHECKLIST_KEY = "bautistago-kitchen-checklist";

function persistChecklist(checklist: Record<string, number[]>) {
  try {
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist));
  } catch {
    /* almacenamiento no disponible */
  }
}

export function readChecklist(): Record<string, number[]> {
  try {
    return JSON.parse(localStorage.getItem(CHECKLIST_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isConflict) return "Otra terminal modificó esta comanda. Se recargó el estado.";
    return err.message;
  }
  return "No se pudo contactar al servidor de cocina.";
}

export const useKitchenStore = create<KitchenState>()((set, get) => ({
  orders: {},
  products: {},
  loading: false,
  lastSync: null,
  socketStatus: "connecting",
  chicharra: true,
  freshIds: {},
  busy: {},
  checklist: {},
  toasts: [],

  async loadActive() {
    set({ loading: true });
    try {
      const lists = await Promise.all(ACTIVE_STATUSES.map((s) => api.orders.byStatus(s)));
      const orders: Record<string, Order> = {};
      for (const o of lists.flat()) orders[o.id] = o;

      // Limpia checklist de órdenes que ya no están activas.
      const checklist = Object.fromEntries(
        Object.entries(get().checklist).filter(([id]) => orders[id]),
      );
      persistChecklist(checklist);
      set({ orders, checklist, lastSync: Date.now() });
    } catch (err) {
      get().toast("error", errorMessage(err));
    } finally {
      set({ loading: false });
    }
  },

  async loadProducts() {
    try {
      const list = await api.products.list(true);
      set({ products: Object.fromEntries(list.map((p) => [p.id, p])) });
    } catch (err) {
      get().toast("error", errorMessage(err));
    }
  },

  async fetchOrder(id) {
    try {
      const order = await api.orders.get(id);
      get().upsertOrder(order);
      return order;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        set((s) => {
          const { [id]: _removed, ...rest } = s.orders;
          return { orders: rest };
        });
      }
      return null;
    }
  },

  upsertOrder(order) {
    set((s) => {
      const orders = { ...s.orders };
      if (ACTIVE_STATUSES.includes(order.status)) orders[order.id] = order;
      else delete orders[order.id];
      return { orders, lastSync: Date.now() };
    });
  },

  setSocketStatus: (socketStatus) => set({ socketStatus }),

  markFresh(id) {
    set((s) => ({ freshIds: { ...s.freshIds, [id]: true } }));
    setTimeout(() => {
      set((s) => {
        const { [id]: _x, ...rest } = s.freshIds;
        return { freshIds: rest };
      });
    }, 120_000);
  },

  toggleChicharra: () => set((s) => ({ chicharra: !s.chicharra })),

  toggleItem(orderId, index) {
    set((s) => {
      const current = s.checklist[orderId] ?? [];
      const next = current.includes(index) ? current.filter((i) => i !== index) : [...current, index];
      const checklist = { ...s.checklist, [orderId]: next };
      persistChecklist(checklist);
      return { checklist };
    });
  },

  async advance(order) {
    if (get().busy[order.id]) return;
    set((s) => ({ busy: { ...s.busy, [order.id]: true } }));
    try {
      const updated = await api.orders.advance(order.id);
      get().upsertOrder(updated);
      if (updated.status === "READY_FOR_PICKUP") {
        get().toast("success", `${shortFolio(order.orderNumber)} empacada y lista en anaquel.`);
      }
    } catch (err) {
      get().toast("error", errorMessage(err));
      await get().fetchOrder(order.id);
    } finally {
      set((s) => {
        const { [order.id]: _x, ...rest } = s.busy;
        return { busy: rest };
      });
    }
  },

  /**
   * Salida de anaquel. La máquina de estados del backend es lineal:
   * READY_FOR_PICKUP → OUT_FOR_DELIVERY → DELIVERED.
   * - Reparto: se entrega al repartidor (OUT_FOR_DELIVERY).
   * - Mostrador / comer aquí: se entrega en mano, se cierra hasta DELIVERED.
   */
  async handOff(order) {
    if (get().busy[order.id]) return;
    set((s) => ({ busy: { ...s.busy, [order.id]: true } }));
    try {
      let updated = await api.orders.advance(order.id);
      if (order.orderType !== "DELIVERY" && updated.status === "OUT_FOR_DELIVERY") {
        updated = await api.orders.advance(order.id);
      }
      get().upsertOrder(updated);
      get().toast(
        "success",
        order.orderType === "DELIVERY"
          ? `${shortFolio(order.orderNumber)} entregada al repartidor.`
          : `${shortFolio(order.orderNumber)} entregada en mostrador.`,
      );
    } catch (err) {
      get().toast("error", errorMessage(err));
      await get().fetchOrder(order.id);
    } finally {
      set((s) => {
        const { [order.id]: _x, ...rest } = s.busy;
        return { busy: rest };
      });
    }
  },

  async cancel(order, reason) {
    if (get().busy[order.id]) return;
    set((s) => ({ busy: { ...s.busy, [order.id]: true } }));
    try {
      const updated = await api.orders.cancel(order.id, reason);
      get().upsertOrder(updated);
      get().toast("info", `${shortFolio(order.orderNumber)} cancelada.`);
    } catch (err) {
      get().toast("error", errorMessage(err));
      await get().fetchOrder(order.id);
    } finally {
      set((s) => {
        const { [order.id]: _x, ...rest } = s.busy;
        return { busy: rest };
      });
    }
  },

  async setAvailability(productId, isAvailable) {
    const prev = get().products[productId];
    if (!prev) return;
    set((s) => ({ products: { ...s.products, [productId]: { ...prev, isAvailable } } }));
    try {
      const updated = await api.products.setAvailability(productId, isAvailable);
      set((s) => ({ products: { ...s.products, [productId]: { ...prev, ...updated } } }));
      get().toast(
        isAvailable ? "success" : "info",
        isAvailable ? `${prev.name} disponible de nuevo.` : `${prev.name} pausado (desabasto).`,
      );
    } catch (err) {
      set((s) => ({ products: { ...s.products, [productId]: prev } }));
      get().toast("error", errorMessage(err));
    }
  },

  toast(kind, message) {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }));
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6000 : 4000);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  reset: () =>
    set({ orders: {}, freshIds: {}, busy: {}, lastSync: null, socketStatus: "connecting" }),
}));

/** Selector: órdenes activas de un estado, FIFO por hora de entrada. */
export function selectByStatus(orders: Record<string, Order>, status: OrderStatus): Order[] {
  return Object.values(orders)
    .filter((o) => o.status === status)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}
