export const demoMode = process.env.NEXT_PUBLIC_VERCEL_ENV !== "production" &&
  process.env.NEXT_PUBLIC_TRIASE_DEMO_MODE === "true";
