"use client";

import { useMemo } from "react";
import type { OrderStatus, PricingType } from "@bautistago/api-client";
import { Icon } from "@/components/Icons";
import { formatGrams, formatQuantity, shortFolio, targetGrams } from "@/lib/format";
import { useKitchenStore } from "@/store/kitchen";

interface Row {
  productId: string;
  name: string;
  pricing: PricingType;
  grams: number;
  pieces: number;
  queued: number; // cantidad aún en cola
  cooking: number; // cantidad en cazo
  orders: { id: string; folio: string; qty: string; status: OrderStatus; notes?: string | null }[];
  available: boolean;
}

/**
 * Hoja de corte y pesaje consolidada: suma lo que el carnicero debe cortar/pesar
 * por producto a partir de las comandas PENDING_KITCHEN e IN_PREPARATION.
 */
export default function PorcionesPage() {
  const orders = useKitchenStore((s) => s.orders);
  const products = useKitchenStore((s) => s.products);
  const setAvailability = useKitchenStore((s) => s.setAvailability);

  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    const active = Object.values(orders)
      .filter((o) => o.status === "PENDING_KITCHEN" || o.status === "IN_PREPARATION")
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    for (const o of active) {
      for (const item of o.items) {
        const p = products[item.productId];
        const row =
          map.get(item.productId) ??
          ({
            productId: item.productId,
            name: p?.name ?? "Producto",
            pricing: item.pricingTypeSnapshot,
            grams: 0,
            pieces: 0,
            queued: 0,
            cooking: 0,
            orders: [],
            available: p?.isAvailable ?? true,
          } satisfies Row);
        const g = targetGrams(item);
        const amount = g ?? item.quantity;
        if (g !== null) row.grams += g;
        else row.pieces += item.quantity;
        if (o.status === "PENDING_KITCHEN") row.queued += amount;
        else row.cooking += amount;
        row.orders.push({
          id: o.id,
          folio: shortFolio(o.orderNumber),
          qty: formatQuantity(item.quantity, item.pricingTypeSnapshot),
          status: o.status,
          notes: item.notes,
        });
        map.set(item.productId, row);
      }
    }
    return [...map.values()].sort((a, b) => b.grams + b.pieces * 100 - (a.grams + a.pieces * 100));
  }, [orders, products]);

  const totalGrams = rows.reduce((s, r) => s + r.grams, 0);
  const totalPieces = rows.reduce((s, r) => s + r.pieces, 0);

  return (
    <div className="px-4 py-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-lg font-extrabold text-blue-800 shadow-sm">
          <Icon.Scale /> Pesaje y Porciones
        </h1>
        <Kpi label="CARNE POR CORTAR / PESAR" value={formatGrams(totalGrams)} />
        <Kpi label="PIEZAS POR ARMAR" value={String(totalPieces)} />
        <Kpi label="PRODUCTOS DISTINTOS" value={String(rows.length)} />
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-slate-300 py-16 text-center text-slate-400">
          No hay comandas en cola ni en cazo. Todo despachado.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const byWeight = r.pricing !== "BY_PIECE";
            const total = byWeight ? r.grams : r.pieces;
            const cookingPct = total ? Math.round((r.cooking / total) * 100) : 0;
            return (
              <article key={r.productId} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span
                    className={`grid h-10 w-10 place-items-center rounded-xl text-white ${
                      byWeight ? "bg-red-700" : "bg-blue-700"
                    }`}
                  >
                    {byWeight ? <Icon.Scale /> : <Icon.Box />}
                  </span>
                  <div className="flex-1">
                    <h2 className="font-extrabold leading-tight">{r.name}</h2>
                    <p className="text-xs text-slate-500">{r.orders.length} comanda(s)</p>
                  </div>
                  <p className="text-right text-2xl font-extrabold">
                    {byWeight ? formatGrams(r.grams) : `${r.pieces} pz`}
                  </p>
                </div>

                <div className="mt-3">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                    <span>
                      En cola: {byWeight ? formatGrams(r.queued) : `${r.queued} pz`}
                    </span>
                    <span>
                      En cazo: {byWeight ? formatGrams(r.cooking) : `${r.cooking} pz`}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-blue-100">
                    <div className="h-full bg-red-600" style={{ width: `${cookingPct}%` }} />
                  </div>
                </div>

                <ul className="mt-3 space-y-1.5 text-sm">
                  {r.orders.map((o, idx) => (
                    <li key={`${o.id}-${idx}`} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${o.status === "IN_PREPARATION" ? "bg-red-600" : "bg-blue-600"}`}
                      />
                      <span className="font-mono text-xs font-bold">{o.folio}</span>
                      <span className="flex-1 truncate text-xs text-slate-500">{o.notes}</span>
                      <span className="font-bold">{o.qty}</span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => setAvailability(r.productId, !r.available)}
                  className={`mt-3 w-full rounded-xl py-2.5 text-xs font-bold ${
                    products[r.productId]?.isAvailable === false
                      ? "bg-emerald-600 text-white"
                      : "bg-red-50 text-red-700 hover:bg-red-100"
                  }`}
                >
                  {products[r.productId]?.isAvailable === false ? "Reactivar producto" : "Pausar producto (se acabó)"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white px-4 py-2 shadow-sm">
      <p className="text-[10px] font-bold tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-extrabold">{value}</p>
    </div>
  );
}
