"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, type Order, type OrderStatus, type OrderType } from "@bautistago/api-client";
import { Icon } from "@/components/Icons";
import { TypeBadge } from "@/components/OrderCards";
import { api } from "@/lib/api";
import {
  clockTime,
  formatGrams,
  formatQuantity,
  money,
  orderTargetGrams,
  ORDER_TYPE_LABEL,
  shortFolio,
  STATUS_LABEL,
  targetGrams,
} from "@/lib/format";
import { useKitchenStore } from "@/store/kitchen";

type StatusFilter = "ALL" | Extract<OrderStatus, "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED">;
type TypeFilter = "ALL" | OrderType;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "ALL", label: "Todo el historial" },
  { key: "OUT_FOR_DELIVERY", label: "En reparto" },
  { key: "DELIVERED", label: "Entregados" },
  { key: "CANCELLED", label: "Cancelados" },
];

const TYPE_FILTERS: { key: TypeFilter; label: string }[] = [
  { key: "ALL", label: "Todos" },
  { key: "DELIVERY", label: "Reparto" },
  { key: "COUNTER", label: "Mostrador" },
  { key: "DINE_IN", label: "Comer aquí" },
];

const CLOSED: OrderStatus[] = ["OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
const PAGE_SIZE = 30;

const STATUS_BADGE: Record<OrderStatus, string> = {
  PENDING_KITCHEN: "bg-blue-100 text-blue-800",
  IN_PREPARATION: "bg-amber-100 text-amber-800",
  READY_FOR_PICKUP: "bg-slate-200 text-slate-700",
  OUT_FOR_DELIVERY: "bg-blue-700 text-white",
  DELIVERED: "bg-emerald-600 text-white",
  CANCELLED: "bg-red-100 text-red-700",
};

export default function HistorialPage() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [type, setType] = useState<TypeFilter>("ALL");
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const products = useKitchenStore((s) => s.products);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.orders.list({
          status: status === "ALL" ? undefined : status,
          page: nextPage,
          limit: PAGE_SIZE,
        });
        setOrders((prev) => (replace ? res.data : [...prev, ...res.data]));
        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotal(res.total);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "No se pudo cargar el historial.");
      } finally {
        setLoading(false);
      }
    },
    [status],
  );

  useEffect(() => {
    load(1, true);
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, "");
    return orders
      .filter((o) => CLOSED.includes(o.status))
      .filter((o) => type === "ALL" || o.orderType === type)
      .filter((o) => !q || o.orderNumber.toLowerCase().includes(q));
  }, [orders, type, search]);

  const selected = visible.find((o) => o.id === selectedId) ?? visible[0] ?? null;

  const today = new Date().toDateString();
  const todayOrders = orders.filter((o) => new Date(o.createdAt).toDateString() === today && CLOSED.includes(o.status));
  const deliveredToday = todayOrders.filter((o) => o.status !== "CANCELLED");
  const gramsToday = deliveredToday.reduce((s, o) => s + orderTargetGrams(o), 0);
  const salesToday = deliveredToday.reduce((s, o) => s + o.total, 0);

  return (
    <div className="px-4 py-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-lg font-extrabold text-blue-800 shadow-sm">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-700" /> Historial de Despachos
        </h1>
        <Pill icon={<Icon.CheckCircle size={16} />} label="Despachadas hoy" value={String(deliveredToday.length)} />
        <Pill icon={<Icon.Receipt size={16} />} label="Venta del turno" value={money(salesToday)} />
        <span className="ml-auto text-xs text-slate-500">{total} registros en servidor</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
        <div className="flex min-w-64 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5">
          <Icon.Search className="text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar folio (#BG-1234)"
            className="flex-1 bg-transparent outline-none"
          />
          {search && (
            <button onClick={() => setSearch("")} aria-label="Limpiar">
              <Icon.X size={16} />
            </button>
          )}
        </div>
        {STATUS_FILTERS.map((f) => (
          <Chip key={f.key} active={status === f.key} onClick={() => setStatus(f.key)}>
            {f.label}
          </Chip>
        ))}
        <span className="mx-1 h-6 w-px bg-slate-200" />
        {TYPE_FILTERS.map((f) => (
          <Chip key={f.key} active={type === f.key} onClick={() => setType(f.key)} subtle>
            {f.label}
          </Chip>
        ))}
        <button
          onClick={() => load(1, true)}
          className="flex items-center gap-1 rounded-xl px-3 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
        >
          <Icon.Refresh size={16} className={loading ? "animate-spin" : ""} /> Actualizar
        </button>
      </div>

      {error && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
          <Icon.Alert size={16} /> {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold">
            Comandas recientes{" "}
            <span className="text-xs font-normal text-slate-500">Ordenadas cronológicamente inverso</span>
          </h2>

          {!loading && visible.length === 0 && (
            <p className="rounded-xl border-2 border-dashed border-slate-300 py-12 text-center text-sm text-slate-400">
              No hay comandas con estos filtros.
            </p>
          )}

          {visible.map((o) => (
            <article
              key={o.id}
              onClick={() => setSelectedId(o.id)}
              onDoubleClick={() => printTicket()}
              className={`cursor-pointer rounded-2xl bg-white p-4 shadow-sm transition ${selected?.id === o.id ? "ring-2 ring-blue-700" : "hover:ring-1 hover:ring-slate-300"
                }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-extrabold">{shortFolio(o.orderNumber)}</h3>
                <TypeBadge order={o} />
                <span className="ml-auto rounded-md px-2 py-1 text-[11px] font-bold">
                  <span className={`rounded-md px-2 py-1 ${STATUS_BADGE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                <Icon.Clock size={14} /> Entrada: <b className="text-slate-700">{clockTime(o.createdAt)}</b>
                <span className="mx-1">·</span>
                {new Date(o.createdAt).toLocaleDateString("es-MX")}
                <span className="mx-1">·</span>
                {o.orderNumber}
              </p>
              <div className="mt-3 flex flex-wrap gap-3 rounded-xl bg-slate-50 p-3">
                <ul className="min-w-56 flex-1 space-y-1 text-sm">
                  {o.items.map((i, idx) => (
                    <li key={idx} className={idx === 0 ? "font-bold" : "text-slate-600"}>
                      {idx === 0 && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red-700" />}
                      {idx > 0 && "+ "}
                      {formatQuantity(i.quantity, i.pricingTypeSnapshot)} {products[i.productId]?.name ?? "Producto"}
                      {i.notes && <span className="text-xs font-normal text-slate-400"> · {i.notes}</span>}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col justify-center rounded-lg bg-white px-4 py-2 text-right shadow-sm">
                  <span className="text-[11px] font-semibold text-slate-500">Total</span>
                  <span className="text-base font-extrabold text-blue-700">{money(o.total)}</span>
                </div>
              </div>
            </article>
          ))}

          {page < totalPages && (
            <button
              disabled={loading}
              onClick={() => load(page + 1, false)}
              className="w-full rounded-xl bg-white py-3 text-sm font-bold text-blue-700 shadow-sm hover:bg-blue-50 disabled:opacity-50"
            >
              {loading ? "Cargando…" : "Cargar más comandas"}
            </button>
          )}
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {selected ? <Detail order={selected} /> : null}
        </aside>
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-2xl bg-slate-200/70 p-4 text-sm text-slate-600">
        <Icon.Printer />
        <p>
          <b className="text-slate-800">Atajo táctil:</b> toca 2 veces cualquier comanda para reimprimir su ticket.
        </p>
      </div>
    </div>
  );
}

function Detail({ order }: { order: Order }) {
  const products = useKitchenStore((s) => s.products);
  // Versión recién consultada al servidor (si corresponde a la orden seleccionada).
  const [fetched, setFetched] = useState<Order | null>(null);
  const fresh = fetched?.id === order.id ? fetched : order;

  useEffect(() => {
    let alive = true;
    api.orders
      .get(order.id)
      .then((o) => {
        if (alive) setFetched(o);
      })
      .catch(() => { });
    return () => {
      alive = false;
    };
  }, [order]);

  const name = (id: string) => products[id]?.name ?? "Producto";

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-white">
          <Icon.CheckCircle />
        </div>
        <div className="flex-1">
          <p className="text-[10px] font-bold tracking-wide text-slate-500">DETALLE DE COMANDA</p>
          <h2 className="text-lg font-extrabold">Comanda {shortFolio(fresh.orderNumber)}</h2>
        </div>
        <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${STATUS_BADGE[fresh.status]}`}>
          {STATUS_LABEL[fresh.status].toUpperCase()}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <Info label="Tipo" value={ORDER_TYPE_LABEL[fresh.orderType]} />
        <Info label="Entrada" value={new Date(fresh.createdAt).toLocaleString("es-MX")} />
        <Info label="Estado" value={STATUS_LABEL[fresh.status]} />
        <Info label="Folio completo" value={fresh.orderNumber} />
      </dl>

      {fresh.deliveryAddress && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
          <Icon.Pin size={14} className="mt-0.5 shrink-0" /> {fresh.deliveryAddress}
        </p>
      )}

      <h3 className="mt-4 text-xs font-bold tracking-wide text-slate-500">PRODUCTOS</h3>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {fresh.items.map((i, idx) => (
          <li key={idx} className="flex items-start gap-2 py-2">
            <div className="flex-1">
              <p className="font-semibold">
                {formatQuantity(i.quantity, i.pricingTypeSnapshot)} {name(i.productId)}
              </p>
              {i.notes && <p className="text-xs text-slate-500">“{i.notes}”</p>}
            </div>
            <span className="font-mono text-xs">{money(i.subtotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-sm">
        <Row label="Subtotal" value={money(fresh.subtotal)} />
        {fresh.deliveryFee > 0 && <Row label="Envío" value={money(fresh.deliveryFee)} />}
        <Row label="Total" value={money(fresh.total)} bold />
      </div>

      <button
        onClick={printTicket}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-800 py-3.5 font-extrabold text-white hover:bg-blue-900"
      >
        <Icon.Printer /> REIMPRIMIR TICKET
      </button>

      <Ticket order={fresh} name={name} />
    </div>
  );
}

/** Ticket térmico 80 mm (solo visible al imprimir). */
function Ticket({ order, name }: { order: Order; name: (id: string) => string }) {
  return (
    <div id="ticket-print" className="hidden print:block">
      <p style={{ textAlign: "center", fontWeight: 700 }}>CARNITAS BAUTISTA</p>
      <p style={{ textAlign: "center" }}>BautistaGo KDS</p>
      <p>--------------------------------</p>
      <p>Folio: {order.orderNumber}</p>
      <p>Tipo: {ORDER_TYPE_LABEL[order.orderType]}</p>
      <p>Fecha: {new Date(order.createdAt).toLocaleString("es-MX")}</p>
      {order.deliveryAddress && <p>Dir: {order.deliveryAddress}</p>}
      <p>--------------------------------</p>
      {order.items.map((i, idx) => (
        <div key={idx}>
          <p>
            {formatQuantity(i.quantity, i.pricingTypeSnapshot)} {name(i.productId)}
          </p>
          {i.notes && <p> * {i.notes}</p>}
          <p style={{ textAlign: "right" }}>{money(i.subtotal)}</p>
        </div>
      ))}
      <p>--------------------------------</p>
      {order.deliveryFee > 0 && <p>Envío: {money(order.deliveryFee)}</p>}
      <p style={{ fontWeight: 700 }}>TOTAL: {money(order.total)}</p>
      <p style={{ textAlign: "center" }}>¡Gracias por su compra!</p>
    </div>
  );
}

function printTicket() {
  // Deja que React pinte el ticket de la comanda seleccionada antes de imprimir.
  setTimeout(() => window.print(), 50);
}

function Chip({
  active,
  onClick,
  children,
  subtle,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  subtle?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active
          ? subtle
            ? "bg-slate-800 text-white"
            : "bg-blue-700 text-white shadow"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
        }`}
    >
      {children}
    </button>
  );
}

function Pill({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <span className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
      <span className="text-blue-700">{icon}</span>
      {label}: <b className="text-sm text-slate-900">{value}</b>
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2">
      <dt className="text-[10px] font-bold text-slate-500">{label.toUpperCase()}</dt>
      <dd className="font-semibold text-slate-800">{value}</dd>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <p className={`flex justify-between ${bold ? "text-base font-extrabold" : "text-slate-600"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </p>
  );
}
