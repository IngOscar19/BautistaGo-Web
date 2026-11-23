"use client";

import type { Order, OrderStatus } from "@bautistago/api-client";
import { useNow } from "@/hooks/useNow";
import { elapsedMs, formatGrams, orderTargetGrams } from "@/lib/format";
import { selectByStatus, useKitchenStore } from "@/store/kitchen";
import { Icon } from "./Icons";
import { PendingCard, PrepCard, ReadyCard } from "./OrderCards";

const COLUMNS: {
  status: OrderStatus;
  title: string;
  subtitle: string;
  head: string;
  icon: React.ReactNode;
  empty: string;
  Card: (p: { order: Order; now: number }) => React.ReactNode;
}[] = [
  {
    status: "PENDING_KITCHEN",
    title: "RECIBIDO • EN COLA",
    subtitle: "Órdenes entrando a cazo",
    head: "bg-blue-700 text-white",
    icon: <Icon.Inbox size={22} />,
    empty: "Sin comandas en cola",
    Card: PendingCard,
  },
  {
    status: "IN_PREPARATION",
    title: "EN CAZO & PESAJE",
    subtitle: "Carnicero cortando y pesando",
    head: "bg-red-700 text-white",
    icon: <Icon.Scale size={22} />,
    empty: "Nada en el cazo",
    Card: PrepCard,
  },
  {
    status: "READY_FOR_PICKUP",
    title: "LISTO PARA DESPACHO",
    subtitle: "En anaquel térmico de salida",
    head: "bg-slate-200 text-slate-900",
    icon: <Icon.Box size={22} />,
    empty: "Anaquel vacío",
    Card: ReadyCard,
  },
];

export function KitchenBoard() {
  const orders = useKitchenStore((s) => s.orders);
  const loading = useKitchenStore((s) => s.loading);
  const lastSync = useKitchenStore((s) => s.lastSync);
  const now = useNow();

  const all = Object.values(orders);
  const inKitchen = all.filter((o) => o.status !== "READY_FOR_PICKUP");
  const avgMin =
    now && inKitchen.length
      ? inKitchen.reduce((s, o) => s + elapsedMs(o.createdAt, now), 0) / inKitchen.length / 60000
      : 0;
  const ready = selectByStatus(orders, "READY_FOR_PICKUP");
  const gramsPending = inKitchen.reduce((s, o) => s + orderTargetGrams(o), 0);

  return (
    <div className="px-4 py-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Stat icon={<Icon.Timer />} label="TIEMPO PROM. EN COCINA" value={avgMin.toFixed(1)} unit="min" />
        <Stat
          icon={<Icon.Box />}
          label="ESPERANDO EN BARRA"
          value={String(ready.length)}
          unit={ready.filter((o) => o.orderType === "DELIVERY").length + " a domicilio"}
          tone="red"
        />
        <Stat
          icon={<Icon.Receipt />}
          label="COMANDAS EN CURSO"
          value={String(inKitchen.length)}
          unit="en cocina"
        />
        <span className="ml-auto flex items-center gap-2 rounded-full bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">
          {loading ? (
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent" />
          ) : (
            <span className="h-2 w-2 rounded-full bg-blue-600" />
          )}
          {lastSync ? `Sincronizado ${new Date(lastSync).toLocaleTimeString("es-MX")}` : "Cargando comandas…"}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map(({ status, title, subtitle, head, icon, empty, Card }) => {
          const list = selectByStatus(orders, status);
          return (
            <section key={status} className="flex flex-col gap-3 rounded-2xl bg-slate-100 p-3">
              <div className={`flex items-center gap-3 rounded-xl px-4 py-4 ${head}`}>
                {icon}
                <div className="flex-1">
                  <h2 className="text-lg font-extrabold leading-tight">{title}</h2>
                  <p className="text-xs opacity-80">{subtitle}</p>
                </div>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-lg font-extrabold text-blue-800">
                  {list.length}
                </span>
              </div>
              {list.length === 0 && (
                <p className="rounded-xl border-2 border-dashed border-slate-300 py-10 text-center text-sm text-slate-400">
                  {empty}
                </p>
              )}
              {now !== null && list.map((o) => <Card key={o.id} order={o} now={now} />)}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  unit,
  tone = "blue",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  tone?: "blue" | "red";
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white px-4 py-2.5 shadow-sm">
      <span
        className={`grid h-9 w-9 place-items-center rounded-lg ${
          tone === "red" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-700"
        }`}
      >
        {icon}
      </span>
      <div>
        <p className="text-[10px] font-bold tracking-wide text-slate-500">{label}</p>
        <p className="text-xl font-extrabold leading-tight">
          {value} {unit && <span className="text-xs font-semibold text-slate-500">{unit}</span>}
        </p>
      </div>
    </div>
  );
}
