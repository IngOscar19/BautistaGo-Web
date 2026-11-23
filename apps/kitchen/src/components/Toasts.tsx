"use client";

import { useKitchenStore } from "@/store/kitchen";
import { Icon } from "./Icons";

const STYLE = {
  info: "bg-slate-800 text-white",
  success: "bg-emerald-600 text-white",
  error: "bg-red-700 text-white",
  new: "bg-blue-700 text-white ring-4 ring-blue-300",
} as const;

export function Toasts() {
  const toasts = useKitchenStore((s) => s.toasts);
  const dismiss = useKitchenStore((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-96 max-w-[90vw] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${STYLE[t.kind]}`}
        >
          {t.kind === "new" ? <Icon.Bell /> : t.kind === "error" ? <Icon.Alert /> : <Icon.CheckCircle />}
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Cerrar" className="opacity-70 hover:opacity-100">
            <Icon.X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
