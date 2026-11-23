"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthTokens, AuthUser } from "@bautistago/api-client";

interface AuthState {
  user: AuthUser | null;
  tokens: AuthTokens | null;
  setSession: (user: AuthUser, tokens: AuthTokens) => void;
  setTokens: (tokens: AuthTokens) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      tokens: null,
      setSession: (user, tokens) => set({ user, tokens }),
      setTokens: (tokens) => set({ tokens }),
      clear: () => set({ user: null, tokens: null }),
    }),
    { name: "bautistago-kitchen-auth", skipHydration: true },
  ),
);

/** Roles con permiso para operar el KDS según order.routes.ts del backend. */
export const KITCHEN_ROLES = ["KITCHEN_OPERATOR", "ADMIN"] as const;
