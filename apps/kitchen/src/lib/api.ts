"use client";

import { createApiClient } from "@bautistago/api-client";
import { useAuthStore } from "@/store/auth";

export const api = createApiClient({
  getTokens: () => useAuthStore.getState().tokens,
  setTokens: (tokens) => useAuthStore.getState().setTokens(tokens),
  onSessionExpired: () => useAuthStore.getState().clear(),
});
