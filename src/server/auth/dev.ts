import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import type { Principal } from "./types";

/**
 * DEV-ONLY auth bypass — lets the app run before Neon Auth is provisioned.
 *
 * FAIL-CLOSED: active ONLY when BOTH are true —
 *   NODE_ENV === "development"  AND  DEV_AUTH_EMAIL is set.
 * Impossible to enable in a production build; production always requires a
 * verified Neon Auth JWT. (House rule: enforcement default-on, env = kill-switch.)
 */
export function devBypassEnabled(): boolean {
  return process.env.NODE_ENV === "development" && !!process.env.DEV_AUTH_EMAIL;
}

export async function devPrincipal(): Promise<Principal | null> {
  if (!devBypassEnabled()) return null;
  const email = process.env.DEV_AUTH_EMAIL!;
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) return null;
  return { kind: "user", user };
}
