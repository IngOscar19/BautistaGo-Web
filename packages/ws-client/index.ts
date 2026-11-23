/**
 * Contrato de eventos Socket.io del backend BautistaGo
 * (src/http/gateways/TelemetryGateway.ts y src/application/facades/OrderFacade.ts).
 *
 * El handshake exige `auth: { token: <accessToken JWT> }`.
 */

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:3000";

/** Eventos que el cliente emite al servidor. */
export const WS_CLIENT_EVENTS = {
  /** Unirse a `kitchen_room` → recibe `order:new`. */
  KITCHEN_SUBSCRIBE: "kitchen:subscribe",
  /** Unirse a `order_room_<id>` → recibe `order:status_changed`. */
  ORDER_SUBSCRIBE: "order:subscribe",
} as const;

/** Eventos que el servidor emite. */
export const WS_SERVER_EVENTS = {
  ORDER_NEW: "order:new",
  ORDER_STATUS_CHANGED: "order:status_changed",
} as const;

export interface OrderNewPayload {
  orderId: string;
  orderNumber: string;
  items: unknown[];
}

export interface OrderStatusChangedPayload {
  orderId: string;
  status:
    | "PENDING_KITCHEN"
    | "IN_PREPARATION"
    | "READY_FOR_PICKUP"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
}
