import { Elysia } from "elysia";
import { getPublicStatusSummary } from "./service";

export const statusRoutes = new Elysia({ name: "status", prefix: "/status" }).get("/", async () => {
  return getPublicStatusSummary();
});
