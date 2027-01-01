import { treaty } from "@elysiajs/eden";
import type { App } from "@triase/backend/src/index";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

const backendUrl = configuredApiUrl ||
  (process.env.NODE_ENV === "development" ? "http://localhost:4000" : undefined);

// Vercel Services rewrites serve the API on the same origin.
export const API_BASE_URL =
  backendUrl || (typeof window !== "undefined" ? window.location.origin : "");

export const api = treaty<App>(API_BASE_URL, {
  keepDomain: !backendUrl,
});
