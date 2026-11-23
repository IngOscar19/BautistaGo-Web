"use client";

import { useKitchenStore } from "@/store/kitchen";
import { Icon } from "./Icons";

/** Pausa / reanuda productos del catálogo (PATCH /products/:id/availability). */
export function DesabastoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const products = useKitchenStore((s) => s.products);
  const setAvailability = useKitchenStore((s) => s.setAvailability);
  if (!open) return null;

  const list = Object.values(products).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-red-100 text-red-700">
            <Icon.Alert />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-extrabold text-slate-900">Reportar desabasto</h2>
            <p className="text-xs text-slate-500">
              Los productos pausados dejan de mostrarse en la app de clientes.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <Icon.X />
          </button>
        </div>

        {list.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Cargando catálogo…</p>}

        <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="flex-1">
                <p className={`font-semibold ${p.isAvailable ? "text-slate-900" : "text-slate-400 line-through"}`}>
                  {p.name}
                </p>
                <p className="text-xs text-slate-500">{p.category || p.description}</p>
              </div>
              <button
                onClick={() => setAvailability(p.id, !p.isAvailable)}
                className={`min-w-28 rounded-lg px-3 py-2 text-xs font-bold ${
                  p.isAvailable ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                {p.isAvailable ? "Pausar" : "Reactivar"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
