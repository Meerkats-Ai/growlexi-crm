import { z } from "zod";
import { desc } from "drizzle-orm";
import { createHandler } from "@/server/api/factory";
import { db } from "@/server/db/client";
import { apiKeys } from "@/server/db/schema";
import { generateApiKey } from "@/server/auth/api-key";

/** crm_live_ keys for Meerkats automations (external API). Raw key is returned ONCE. */
export const GET = createHandler({
  auth: "session",
  roles: ["admin"],
  handler: () =>
    db
      .select({ id: apiKeys.id, name: apiKeys.name, scopes: apiKeys.scopes, lastUsedAt: apiKeys.lastUsedAt, revokedAt: apiKeys.revokedAt, createdAt: apiKeys.createdAt })
      .from(apiKeys)
      .orderBy(desc(apiKeys.createdAt)),
});

export const POST = createHandler({
  auth: "session",
  roles: ["admin"],
  body: z.object({ name: z.string().trim().min(2).max(80), scopes: z.array(z.enum(["read", "write"])).min(1).default(["read", "write"]) }),
  audit: "api_key.create",
  handler: async (ctx) => {
    const { raw, hash } = generateApiKey();
    const [row] = await db.insert(apiKeys).values({ name: ctx.body.name, keyHash: hash, scopes: ctx.body.scopes }).returning({ id: apiKeys.id });
    return { id: row.id, key: raw };
  },
});
