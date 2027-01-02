import type { NextConfig } from "next";

const development = process.env.NODE_ENV === "development";
const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
const defaultOrigin = development ? "http://localhost:4000" : "";
const apiOrigin = apiUrl ? new URL(apiUrl).origin : defaultOrigin;
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'" + (development ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  ["connect-src 'self'", apiOrigin, development && "ws: wss:"].filter(Boolean).join(" "),
].join("; ");

const nextConfig: NextConfig = {
  headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: policy },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
  experimental: {
    agentFeedback: true,
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
