import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq, isNull, and } from "drizzle-orm";
import { db } from "@/server/db/client";
import { apiKeys } from "@/server/db/schema";
import { AppError } from "@/server/api/errors";
import type { Principal } from "./types";

/**
 * External API-key auth — used ONLY by /api/v1/external/* (Otter's live-pull
 * tool). Raw key format: crm_live_<32 bytes hex>; we store sha256(raw).
 */
const PREFIX = "crm_live_";

export function generateApiKey(): { raw: string; hash: string } {
  const raw = PREFIX + randomBytes(32).toString("hex");
  return { raw, hash: hashKey(raw) };
}

export function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export async function authenticateApiKey(req: Request): Promise<Principal> {
  const header = req.headers.get("authorization");
  const raw = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!raw || !raw.startsWith(PREFIX)) throw AppError.unauthorized("Missing API key");

  const hash = hashKey(raw);
  const [key] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, hash), isNull(apiKeys.revokedAt)))
    .limit(1);

  // timing-safe compare of hashes (defense in depth; eq above already matched)
  if (!key || !timingSafeEqual(Buffer.from(key.keyHash), Buffer.from(hash))) {
    throw AppError.unauthorized("Invalid API key");
  }

  // fire-and-forget usage stamp
  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, key.id))
    .catch(() => {});

  return { kind: "api_key", apiKey: key };
}

export function requireKeyScope(p: Principal, scope: "read" | "write"): void {
  if (p.kind !== "api_key") return;
  if (!p.apiKey.scopes.includes(scope)) {
    throw AppError.forbidden(`API key lacks '${scope}' scope`);
  }
}
