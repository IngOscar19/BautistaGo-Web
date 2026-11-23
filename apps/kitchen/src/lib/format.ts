import type { Order, OrderItem, OrderStatus, OrderType, PricingType } from "@bautistago/api-client";

/** Folio corto legible: "BG-123456-7890" → "#BG-7890". */
export function shortFolio(orderNumber: string): string {
  const parts = orderNumber.split("-");
  return parts.length >= 3 ? `#${parts[0]}-${parts[parts.length - 1]}` : `#${orderNumber}`;
}

export function formatQuantity(quantity: number, pricing: PricingType): string {
  switch (pricing) {
    case "BY_WEIGHT_KG": {
      if (quantity < 1) return `${Math.round(quantity * 1000)} g`;
      return `${trimNumber(quantity, 3)} kg`;
    }
    case "BY_WEIGHT_G":
      return quantity >= 1000 ? `${trimNumber(quantity / 1000, 3)} kg` : `${trimNumber(quantity, 0)} g`;
    case "BY_PIECE":
    default:
      return `${trimNumber(quantity, 0)}x`;
  }
}

/** Gramos objetivo para la báscula (solo productos por peso). */
export function targetGrams(item: Pick<OrderItem, "quantity" | "pricingTypeSnapshot">): number | null {
  if (item.pricingTypeSnapshot === "BY_WEIGHT_KG") return Math.round(item.quantity * 1000);
  if (item.pricingTypeSnapshot === "BY_WEIGHT_G") return Math.round(item.quantity);
  return null;
}

export function orderTargetGrams(order: Order): number {
  return order.items.reduce((sum, i) => sum + (targetGrams(i) ?? 0), 0);
}

function trimNumber(n: number, decimals: number): string {
  return Number(n.toFixed(decimals)).toLocaleString("es-MX", { maximumFractionDigits: decimals });
}

export function formatGrams(g: number): string {
  return `${g.toLocaleString("es-MX")} g`;
}

export const money = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  DELIVERY: "Reparto Domicilio",
  COUNTER: "Mostrador Recoger",
  DINE_IN: "Comer Aquí",
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_KITCHEN: "Recibido · En cola",
  IN_PREPARATION: "En cazo & pesaje",
  READY_FOR_PICKUP: "Listo para despacho",
  OUT_FOR_DELIVERY: "En reparto",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export function elapsedMs(createdAt: string, now: number): number {
  return Math.max(0, now - new Date(createdAt).getTime());
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function minutesAgo(createdAt: string, now: number): number {
  return Math.floor(elapsedMs(createdAt, now) / 60000);
}

export function clockTime(date: Date | string): string {
  return new Date(date).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Umbrales del SLA de cocina (meta < 10 min). */
export const SLA_WARN_MIN = 7;
export const SLA_LATE_MIN = 10;
