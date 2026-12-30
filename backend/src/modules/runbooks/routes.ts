import { Elysia, t } from "elysia";
import { requireSession } from "../auth/guard";
import { listRunbooks } from "./service";

export const runbooksRoutes = new Elysia({ name: "runbooks", prefix: "/runbooks" }).get(
  "/",
  async ({ query, request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    const items = await listRunbooks(auth.user.projectId, query.q);
    return { items };
  },
  {
    query: t.Object({
      q: t.Optional(t.String()),
    }),
  },
);
