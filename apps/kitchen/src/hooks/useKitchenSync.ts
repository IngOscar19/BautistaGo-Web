"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import {
  WS_CLIENT_EVENTS,
  WS_SERVER_EVENTS,
  WS_URL,
  type OrderNewPayload,
  type OrderStatusChangedPayload,
} from "@bautistago/ws-client";
import { api } from "@/lib/api";
import { playChicharra } from "@/lib/chicharra";
import { shortFolio } from "@/lib/format";
import { useAuthStore } from "@/store/auth";
import { useKitchenStore } from "@/store/kitchen";

const POLL_FALLBACK_MS = 30_000;

/**
 * Sincroniza la pantalla de cocina con el backend:
 *  1. Carga inicial REST de PENDING_KITCHEN / IN_PREPARATION / READY_FOR_PICKUP.
 *  2. Socket.io autenticado → `kitchen:subscribe` (órdenes nuevas) y
 *     `order:subscribe` por cada orden activa (cambios hechos desde otras terminales o reparto).
 *  3. Respaldo por sondeo cada 30 s si el socket se cae.
 */
export function useKitchenSync() {
  const socketRef = useRef<Socket | null>(null);
  const subscribedRef = useRef<Set<string>>(new Set());
  const orders = useKitchenStore((s) => s.orders);
  const hasSession = useAuthStore((s) => !!s.tokens);

  useEffect(() => {
    if (!hasSession) return;
    const store = useKitchenStore.getState();
    store.loadActive();
    store.loadProducts();

    const socket = io(WS_URL, {
      transports: ["websocket"],
      // Se evalúa en cada (re)conexión → siempre usa el access token vigente.
      auth: (cb) => cb({ token: useAuthStore.getState().tokens?.accessToken }),
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;
    const subscribed = subscribedRef.current;
    let hasConnectedBefore = false;

    socket.on("connect", () => {
      const s = useKitchenStore.getState();
      s.setSocketStatus("connected");
      socket.emit(WS_CLIENT_EVENTS.KITCHEN_SUBSCRIBE);
      subscribed.clear();
      for (const id of Object.keys(s.orders)) {
        socket.emit(WS_CLIENT_EVENTS.ORDER_SUBSCRIBE, id);
        subscribed.add(id);
      }
      // Reconciliación solo tras una reconexión (la carga inicial ya se hizo por REST).
      if (hasConnectedBefore) s.loadActive();
      hasConnectedBefore = true;
    });

    socket.on("disconnect", () => useKitchenStore.getState().setSocketStatus("disconnected"));

    socket.on("connect_error", async (err) => {
      useKitchenStore.getState().setSocketStatus("error");
      // El gateway rechaza tokens expirados: renovamos y reintentamos.
      if (/token|autenticaci/i.test(err.message)) {
        const renewed = await api.refreshTokens();
        if (renewed) socket.connect();
        else useAuthStore.getState().clear();
      }
    });

    socket.on(WS_SERVER_EVENTS.ORDER_NEW, async (payload: OrderNewPayload) => {
      const s = useKitchenStore.getState();
      const order = await s.fetchOrder(payload.orderId);
      if (!order) return;
      s.markFresh(order.id);
      s.toast("new", `Nueva comanda ${shortFolio(payload.orderNumber)} · ${order.items.length} producto(s)`);
      if (s.chicharra) playChicharra();
    });

    socket.on(WS_SERVER_EVENTS.ORDER_STATUS_CHANGED, (payload: OrderStatusChangedPayload) => {
      useKitchenStore.getState().fetchOrder(payload.orderId);
    });

    const poll = setInterval(() => {
      if (useKitchenStore.getState().socketStatus !== "connected") {
        useKitchenStore.getState().loadActive();
      }
    }, POLL_FALLBACK_MS);

    return () => {
      clearInterval(poll);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      subscribed.clear();
      useKitchenStore.getState().reset();
    };
  }, [hasSession]);

  // Suscribe las rooms de cada orden activa nueva.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    for (const id of Object.keys(orders)) {
      if (!subscribedRef.current.has(id)) {
        socket.emit(WS_CLIENT_EVENTS.ORDER_SUBSCRIBE, id);
        subscribedRef.current.add(id);
      }
    }
  }, [orders]);

  return {
    reconnect: () => {
      const socket = socketRef.current;
      if (!socket) return;
      socket.disconnect();
      useKitchenStore.getState().setSocketStatus("connecting");
      socket.connect();
    },
  };
}
