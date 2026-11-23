"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useKitchenSync } from "@/hooks/useKitchenSync";
import { KITCHEN_ROLES, useAuthStore } from "@/store/auth";
import { readChecklist, useKitchenStore } from "@/store/kitchen";
import { DesabastoModal } from "./DesabastoModal";
import { Header } from "./Header";
import { Icon } from "./Icons";
import { Toasts } from "./Toasts";

/**
 * Contenedor de la terminal KDS: rehidrata la sesión, protege rutas por rol
 * (KITCHEN_OPERATOR / ADMIN) y mantiene la sincronización en tiempo real.
 */
export function KitchenShell({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const tokens = useAuthStore((s) => s.tokens);

  useEffect(() => {
    Promise.resolve(useAuthStore.persist.rehydrate()).then(() => {
      useKitchenStore.setState({ checklist: readChecklist() });
      setHydrated(true);
    });
  }, []);

  const isLogin = pathname === "/login";
  const allowed = !!user && (KITCHEN_ROLES as readonly string[]).includes(user.role);

  useEffect(() => {
    if (!hydrated) return;
    if (!tokens && !isLogin) router.replace("/login");
    if (tokens && allowed && isLogin) router.replace("/");
  }, [hydrated, tokens, allowed, isLogin, router]);

  if (!hydrated) return <Splash />;
  if (isLogin) return <>{children}</>;
  if (!tokens) return <Splash />;
  if (!allowed) return <Forbidden />;
  return <Authenticated>{children}</Authenticated>;
}

function Authenticated({ children }: { children: React.ReactNode }) {
  const [desabasto, setDesabasto] = useState(false);
  const { reconnect } = useKitchenSync();

  const logout = async () => {
    const tokens = useAuthStore.getState().tokens;
    try {
      if (tokens) await api.auth.logout(tokens.refreshToken);
    } catch {
      /* se cierra localmente de todos modos */
    }
    useAuthStore.getState().clear();
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header onDesabasto={() => setDesabasto(true)} onLogout={logout} />
      <main className="flex-1">{children}</main>
      <Footer onReconnect={reconnect} />
      <DesabastoModal open={desabasto} onClose={() => setDesabasto(false)} />
      <Toasts />
    </div>
  );
}

function Footer({ onReconnect }: { onReconnect: () => void }) {
  const status = useKitchenStore((s) => s.socketStatus);
  const products = useKitchenStore((s) => s.products);
  const setAvailability = useKitchenStore((s) => s.setAvailability);
  const user = useAuthStore((s) => s.user);

  const dot =
    status === "connected" ? "bg-blue-600" : status === "connecting" ? "bg-amber-500 animate-pulse" : "bg-red-600";
  const label =
    status === "connected"
      ? "Conexión sincronizada Socket Cocina"
      : status === "connecting"
        ? "Conectando socket…"
        : "Socket desconectado · sondeo cada 30 s";

  const quick = Object.values(products)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 5);

  return (
    <footer className="sticky bottom-0 z-20 border-t border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
          <div>
            <p className="font-bold text-slate-800">{user?.name}</p>
            <p className="text-slate-500">{label}</p>
          </div>
          {status !== "connected" && (
            <button
              onClick={onReconnect}
              className="ml-2 flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-700"
            >
              <Icon.Refresh size={14} /> Reintentar
            </button>
          )}
        </div>
        {quick.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold tracking-wide text-slate-500">PAUSAR PRODUCTO:</span>
            {quick.map((p) => (
              <button
                key={p.id}
                onClick={() => setAvailability(p.id, !p.isAvailable)}
                title={p.isAvailable ? "Pausar por desabasto" : "Reactivar"}
                className={`max-w-48 truncate rounded-lg px-3 py-2 text-xs font-semibold ${
                  p.isAvailable ? "bg-slate-100 text-slate-700 hover:bg-slate-200" : "bg-red-100 text-red-700 line-through"
                }`}
              >
                Sin {p.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
      <div className="flex items-center gap-3">
        <span className="h-3 w-3 animate-ping rounded-full bg-blue-600" />
        Iniciando terminal de cocina…
      </div>
    </div>
  );
}

function Forbidden() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow">
        <Icon.Alert size={32} className="mx-auto text-red-700" />
        <h1 className="mt-3 text-lg font-extrabold">Acceso restringido</h1>
        <p className="mt-1 text-sm text-slate-500">
          Esta terminal solo está disponible para operadores de cocina y administradores.
        </p>
        <button
          onClick={() => useAuthStore.getState().clear()}
          className="mt-4 w-full rounded-xl bg-blue-700 py-3 font-bold text-white"
        >
          Cambiar de usuario
        </button>
      </div>
    </div>
  );
}
