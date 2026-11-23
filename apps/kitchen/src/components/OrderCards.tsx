"use client";

import { useState } from "react";
import type { Order, OrderItem, Product } from "@bautistago/api-client";
import {
  clockTime,
  elapsedMs,
  formatElapsed,
  formatGrams,
  formatQuantity,
  minutesAgo,
  money,
  orderTargetGrams,
  ORDER_TYPE_LABEL,
  shortFolio,
  SLA_LATE_MIN,
  SLA_WARN_MIN,
  targetGrams,
} from "@/lib/format";
import { useKitchenStore } from "@/store/kitchen";
import { Icon } from "./Icons";

// ─── Piezas compartidas ──────────────────────────────────────────────

export function TypeBadge({ order }: { order: Order }) {
  const delivery = order.orderType === "DELIVERY";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold ${delivery ? "bg-blue-100 text-blue-800" : "bg-slate-200 text-slate-700"
        }`}
    >
      {delivery ? <Icon.Scooter size={14} /> : <Icon.Store size={14} />}
      {ORDER_TYPE_LABEL[order.orderType]}
    </span>
  );
}

function productName(products: Record<string, Product>, item: OrderItem) {
  return products[item.productId]?.name ?? "Producto";
}

function QtyBadge({ item }: { item: OrderItem }) {
  const piece = item.pricingTypeSnapshot === "BY_PIECE";
  return (
    <span
      className={`grid min-w-9 place-items-center rounded-md px-1.5 py-1 text-xs font-extrabold text-white ${piece ? "bg-blue-700" : "bg-red-700"
        }`}
    >
      {piece ? `${item.quantity}x` : <Icon.Scale size={14} />}
    </span>
  );
}

function CancelButton({ order }: { order: Order }) {
  const [confirm, setConfirm] = useState(false);
  const cancel = useKitchenStore((s) => s.cancel);
  const busy = useKitchenStore((s) => !!s.busy[order.id]);
  if (!confirm) {
    return (
      <button
        onClick={() => setConfirm(true)}
        className="rounded-xl bg-slate-100 px-3 py-3 text-xs font-bold text-slate-500 hover:bg-red-50 hover:text-red-700"
        title="Cancelar comanda"
      >
        <Icon.X />
      </button>
    );
  }
  return (
    <div className="flex gap-1">
      <button
        disabled={busy}
        onClick={() => cancel(order, "Cancelada desde cocina")}
        className="rounded-xl bg-red-700 px-3 py-3 text-xs font-bold text-white disabled:opacity-50"
      >
        ¿Cancelar?
      </button>
      <button onClick={() => setConfirm(false)} className="rounded-xl bg-slate-100 px-3 py-3 text-xs font-bold">
        No
      </button>
    </div>
  );
}

function ActionButton({
  order,
  onClick,
  color,
  children,
}: {
  order: Order;
  onClick: () => void;
  color: "blue" | "red";
  children: React.ReactNode;
}) {
  const busy = useKitchenStore((s) => !!s.busy[order.id]);
  return (
    <button
      disabled={busy}
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60 ${color === "blue" ? "bg-blue-700 hover:bg-blue-800" : "bg-red-700 hover:bg-red-800"
        }`}
    >
      {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : null}
      {children}
    </button>
  );
}

function slaColor(min: number) {
  if (min >= SLA_LATE_MIN) return "text-red-700";
  if (min >= SLA_WARN_MIN) return "text-amber-600";
  return "text-blue-700";
}

// ─── Columna 1: Recibido · En cola ───────────────────────────────────

export function PendingCard({ order, now }: { order: Order; now: number }) {
  const products = useKitchenStore((s) => s.products);
  const fresh = useKitchenStore((s) => !!s.freshIds[order.id]);
  const advance = useKitchenStore((s) => s.advance);
  const mins = minutesAgo(order.createdAt, now);
  const grams = orderTargetGrams(order);

  return (
    <article
      className={`rounded-2xl border-t-4 border-blue-700 bg-white p-4 shadow-sm ${fresh ? "ring-4 ring-blue-300" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xl font-extrabold">
            {shortFolio(order.orderNumber)}
            {fresh && (
              <span className="animate-pulse rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                ¡NUEVA!
              </span>
            )}
          </h3>
          <p className={`flex items-center gap-1 text-xs font-semibold ${slaColor(mins)}`}>
            <Icon.Clock size={14} /> Hace {mins} min ({clockTime(order.createdAt)})
          </p>
        </div>
        <div className="text-right">
          <TypeBadge order={order} />
          {order.orderType === "DELIVERY" && (
            <p className={`mt-1 text-[11px] font-semibold ${order.driverId ? "text-blue-700" : "text-red-700"}`}>
              {order.driverId ? "Repartidor asignado" : "Repartidor por asignar"}
            </p>
          )}
        </div>
      </div>

      <ul className="mt-3 space-y-2 rounded-xl bg-slate-100 p-2">
        {order.items.map((item, i) => (
          <li key={i} className="flex items-start gap-3 rounded-lg bg-white p-2.5">
            <QtyBadge item={item} />
            <div className="flex-1">
              <p className="font-bold leading-tight">
                {item.pricingTypeSnapshot !== "BY_PIECE" && `${formatQuantity(item.quantity, item.pricingTypeSnapshot)} `}
                {productName(products, item)}
              </p>
              {item.notes && <p className="text-xs font-semibold text-red-700">{item.notes}</p>}
            </div>
          </li>
        ))}
      </ul>

      {order.deliveryAddress && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          <Icon.Pin size={14} className="mt-0.5 shrink-0" /> {order.deliveryAddress}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
        <span className="font-semibold text-slate-500">{order.items.length} producto(s)</span>
        <span className="font-bold text-blue-700">{money(order.total)}</span>
      </div>

      <div className="mt-3 flex gap-2">
        <ActionButton order={order} color="blue" onClick={() => advance(order)}>
          PASAR A CAZO / PESAJE <Icon.Arrow />
        </ActionButton>
        <CancelButton order={order} />
      </div>
    </article>
  );
}

// ─── Columna 2: En cazo & pesaje ─────────────────────────────────────

export function PrepCard({ order, now }: { order: Order; now: number }) {
  const products = useKitchenStore((s) => s.products);
  const checked = useKitchenStore((s) => s.checklist[order.id]);
  const toggleItem = useKitchenStore((s) => s.toggleItem);
  const advance = useKitchenStore((s) => s.advance);

  const ms = elapsedMs(order.createdAt, now);
  const mins = Math.floor(ms / 60000);
  const urgent = mins >= SLA_LATE_MIN;
  const done = checked?.length ?? 0;
  const allDone = done === order.items.length;

  return (
    <article className={`rounded-2xl border-t-4 bg-white p-4 shadow-sm ${urgent ? "border-red-700" : "border-amber-500"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xl font-extrabold">
            {shortFolio(order.orderNumber)}
            {urgent && <span className="rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">URGENTE</span>}
          </h3>
          <p className={`flex items-baseline gap-1 font-mono ${slaColor(mins)}`}>
            <Icon.Timer size={16} className="self-center" />
            <span className="text-2xl font-extrabold">{formatElapsed(ms)}</span>
            <span className="text-[10px] font-bold">MIN TRANSCURRIDOS</span>
          </p>
        </div>
        <TypeBadge order={order} />
      </div>

      <ul className="mt-3 space-y-2">
        {order.items.map((item, i) => {
          const isChecked = checked?.includes(i) ?? false;
          const grams = targetGrams(item);
          return (
            <li key={i}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-lg p-2.5 transition ${isChecked ? "bg-slate-200" : "bg-white ring-1 ring-slate-200"
                  }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleItem(order.id, i)}
                  className="mt-0.5 h-6 w-6 shrink-0 accent-red-700"
                />
                <div className="flex-1">
                  <p className={`font-bold leading-tight ${isChecked ? "text-slate-500 line-through" : ""}`}>
                    {formatQuantity(item.quantity, item.pricingTypeSnapshot)} {productName(products, item)}
                  </p>
                  {item.notes && <p className="text-xs text-blue-700">{item.notes}</p>}
                </div>
                <span
                  className={`rounded px-2 py-1 text-[11px] font-bold ${isChecked ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                    }`}
                >
                  {isChecked ? "LISTO" : "PENDIENTE"}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {order.orderType === "DELIVERY" && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 p-2.5 text-xs font-semibold text-blue-800">
          <Icon.Scooter size={14} /> Pedido a domicilio · Total {money(order.total)}
        </p>
      )}

      <div className="mt-3 flex items-center gap-2">
        <span className="rounded-xl bg-slate-100 px-3 py-3 text-xs font-bold text-slate-600">
          {done}/{order.items.length}
        </span>
        <ActionButton order={order} color="red" onClick={() => advance(order)}>
          <Icon.CheckCircle /> {allDone ? "EMPACADO Y LISTO" : "MARCAR LISTO"} <Icon.Arrow />
        </ActionButton>
        <CancelButton order={order} />
      </div>
    </article>
  );
}

// ─── Columna 3: Listo para despacho ──────────────────────────────────

export function ReadyCard({ order, now }: { order: Order; now: number }) {
  const products = useKitchenStore((s) => s.products);
  const handOff = useKitchenStore((s) => s.handOff);
  const delivery = order.orderType === "DELIVERY";
  const summary = order.items
    .map((i) => `${formatQuantity(i.quantity, i.pricingTypeSnapshot)} ${productName(products, i)}`)
    .join(" + ");

  return (
    <article className="rounded-2xl border-t-4 border-blue-700 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xl font-extrabold">{shortFolio(order.orderNumber)}</h3>
          <p className="flex items-center gap-1 text-xs text-blue-700">
            <Icon.CheckCircle size={14} /> Entrada {clockTime(order.createdAt)} · {minutesAgo(order.createdAt, now)} min
          </p>
        </div>
        {delivery ? (
          <span className="flex items-center gap-1 rounded-md bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">
            <Icon.Scooter size={14} /> PARA REPARTO
          </span>
        ) : (
          <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">EN MOSTRADOR</span>
        )}
      </div>

      {delivery && (
        <div
          className={`mt-3 flex items-center gap-3 rounded-xl p-3 ${order.driverId ? "bg-blue-100" : "bg-amber-50"}`}
        >
          <div
            className={`grid h-10 w-10 place-items-center rounded-full text-white ${order.driverId ? "bg-blue-700" : "bg-amber-500"
              }`}
          >
            <Icon.Scooter size={20} />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-bold">{order.driverId ? "Repartidor asignado" : "Esperando asignación"}</p>
            <p className="text-xs text-slate-600">
              {order.driverId ? `ID ${order.driverId.slice(0, 8)}` : "Administración asignará un repartidor"}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 rounded-lg bg-slate-100 p-2.5">
        <p className="text-sm font-bold">{summary}</p>
        {order.deliveryAddress && <p className="mt-1 text-xs text-slate-500">{order.deliveryAddress}</p>}
      </div>

      <div className="mt-3 flex">
        <ActionButton order={order} color="red" onClick={() => handOff(order)}>
          <Icon.Exit /> {delivery ? "ENTREGAR A REPARTIDOR / SALIDA" : "ENTREGAR EN MOSTRADOR"}
        </ActionButton>
      </div>
    </article>
  );
}
