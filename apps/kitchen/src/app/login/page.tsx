"use client";

import { useState } from "react";
import { ApiError } from "@bautistago/api-client";
import { Icon } from "@/components/Icons";
import { api } from "@/lib/api";
import { KITCHEN_ROLES, useAuthStore } from "@/store/auth";

export default function LoginPage() {
  const [email, setEmail] = useState("ana.cocina@bautistago.mx");
  const [password, setPassword] = useState("BautistaGo2026!");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user, accessToken, refreshToken } = await api.auth.login(email.trim(), password);
      if (!(KITCHEN_ROLES as readonly string[]).includes(user.role)) {
        await fetchLogoutSilently(accessToken, refreshToken);
        setError("Tu cuenta no tiene permisos de cocina.");
        return;
      }
      setSession(user, { accessToken, refreshToken });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.status === 401
            ? "Correo o contraseña incorrectos."
            : err.message
          : "No se pudo conectar con el servidor.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-blue-800 to-blue-950 p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <img
            src="/logo.jpg"
            alt="BautistaGo Logo"
            className="h-12 w-12 rounded-xl object-cover shadow-md ring-1 ring-slate-200"
          />
          <div>
            <h1 className="text-xl font-extrabold">
              BautistaGo{" "}
              <span className="rounded bg-red-700 px-1.5 py-0.5 align-middle text-[10px] text-white">KDS</span>
            </h1>
            <p className="text-xs text-slate-500">Terminal de cocina · Despacho &amp; Cazos</p>
          </div>
        </div>

        <label className="mb-1 block text-xs font-bold text-slate-600">Correo</label>
        <input
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-4 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
          placeholder="ana.cocina@bautistago.mx"
        />

        <label className="mb-1 block text-xs font-bold text-slate-600">Contraseña</label>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-4 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
        />

        {error && (
          <p className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">
            <Icon.Alert size={16} /> {error}
          </p>
        )}

        <button
          disabled={loading}
          className="w-full rounded-xl bg-blue-700 py-3.5 font-extrabold tracking-wide text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {loading ? "Entrando…" : "INICIAR TURNO"}
        </button>
      </form>
    </div>
  );
}

async function fetchLogoutSilently(accessToken: string, refreshToken: string) {
  // Revoca el refresh token emitido para un rol sin acceso a cocina.
  useAuthStore.getState().setTokens({ accessToken, refreshToken });
  try {
    await api.auth.logout(refreshToken);
  } catch {
    /* ignorado */
  }
  useAuthStore.getState().clear();
}
