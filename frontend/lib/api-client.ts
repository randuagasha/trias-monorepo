import { treaty } from "@elysiajs/eden";
import type { App } from "@triase/backend/src/index";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

// Fall back to same-origin when deployed behind Vercel Services rewrites.
export const API_BASE_URL =
  configuredApiUrl || (typeof window !== "undefined" ? window.location.origin : "");

export const api = treaty<App>(API_BASE_URL, {
  keepDomain: !configuredApiUrl,
});
