"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNow } from "@/hooks/useNow";
import { useAuthStore } from "@/store/auth";
import { useKitchenStore } from "@/store/kitchen";
import { Icon } from "./Icons";

const TABS = [
  { href: "/", label: "Comandas Activas" },
  { href: "/porciones", label: "Pesaje y Porciones" },
  { href: "/historial", label: "Historial Completadas" },
];

export function Header({ onDesabasto, onLogout }: { onDesabasto?: () => void; onLogout: () => void }) {
  const pathname = usePathname();
  const now = useNow();
  const user = useAuthStore((s) => s.user);
  const queue = useKitchenStore(
    (s) => Object.values(s.orders).filter((o) => o.status !== "READY_FOR_PICKUP").length,
  );

  const d = now ? new Date(now) : null;
  const hhmm = d ? d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--";
  const ss = d ? String(d.getSeconds()).padStart(2, "0") : "--";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.jpg"
            alt="BautistaGo Logo"
            className="h-11 w-11 rounded-xl object-cover shadow-sm ring-1 ring-slate-200"
          />
          <div className="leading-tight">
            <p className="text-lg font-extrabold text-slate-900">
              BautistaGo{" "}
              <span className="rounded bg-red-700 px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">KDS</span>
            </p>
            <p className="text-xs text-slate-500">Despacho &amp; Cazos</p>
          </div>
        </div>

        <div className="hidden items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 lg:flex">
          <Icon.Pot size={18} className="text-blue-700" />
          <div className="leading-tight">
            <p>{user?.name ?? "Operador"}</p>
            <p className="font-normal text-slate-500">{user?.role === "ADMIN" ? "Administrador" : "Operador de cocina"}</p>
          </div>
        </div>

        <nav className="flex rounded-xl bg-slate-100 p-1 text-sm">
          {TABS.map((t) => {
            const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={`rounded-lg px-3 py-2 font-semibold transition ${
                  active ? "bg-blue-700 text-white shadow" : "text-slate-600 hover:bg-white"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 font-mono">
            <Icon.Clock className="text-amber-700" />
            <span className="text-xl font-bold text-slate-900">{hhmm}</span>
            <span className="text-xs text-slate-500">:{ss}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-blue-100 px-3 py-2 text-blue-800">
            <Icon.Receipt />
            <span className="text-xl font-bold">{queue}</span>
            <span className="text-[10px] font-bold leading-none">
              EN
              <br />
              COLA
            </span>
          </div>
          <button
            onClick={onDesabasto}
            className="flex items-center gap-2 rounded-xl bg-red-700 px-3 py-2 text-sm font-bold text-white hover:bg-red-800"
          >
            <Icon.Alert />
            <span className="leading-tight">
              REPORTAR
              <br />
              DESABASTO
            </span>
          </button>
          <button
            onClick={onLogout}
            title="Cerrar sesión"
            className="rounded-xl bg-slate-100 p-2.5 text-slate-600 hover:bg-slate-200"
          >
            <Icon.Logout />
          </button>
        </div>
      </div>
    </header>
  );
}
