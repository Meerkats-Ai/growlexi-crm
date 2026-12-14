import { eq } from "drizzle-orm";
import { createHandler } from "@/server/api/factory";
import { db } from "@/server/db/client";
import { apiKeys } from "@/server/db/schema";

export const DELETE = createHandler({
  auth: "session",
  roles: ["admin"],
  audit: "api_key.revoke",
  handler: async (ctx) => {
    await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, ctx.params.id));
    return { id: ctx.params.id };
  },
});
