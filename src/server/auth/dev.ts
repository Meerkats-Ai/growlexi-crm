import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import type { Principal } from "./types";

/**
 * Two ways to run without a login, both checked before any session:
 *
 * 1. DEV bypass — NODE_ENV === "development" AND DEV_AUTH_EMAIL is set; acts as
 *    that (seeded) user. Impossible in a production build.
 *
 * 2. AUTH_DISABLED=true — an explicit, deliberate switch for a deployed site
 *    (GrowLexi chose this while Neon Auth isn't set up). EVERY visitor acts as
 *    one built-in admin (AUTH_DISABLED_EMAIL, default admin@growlexi.local),
 *    created on first use. Anyone with the URL has full admin access, so only
 *    for sites without sensitive data. Remove the env var to require login
 *    again. External API keys (/api/v1/external/*) are unaffected.
 */
export function devBypassEnabled(): boolean {
  return process.env.NODE_ENV === "development" && !!process.env.DEV_AUTH_EMAIL;
}

export function authDisabled(): boolean {
  return process.env.AUTH_DISABLED === "true";
}

const OPEN_ADMIN_EMAIL = () => (process.env.AUTH_DISABLED_EMAIL || "admin@growlexi.local").trim().toLowerCase();

async function openAccessPrincipal(): Promise<Principal> {
  const email = OPEN_ADMIN_EMAIL();
  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !user.active || user.role !== "admin") {
    [user] = await db
      .insert(users)
      .values({ name: "Admin", email, role: "admin", active: true })
      .onConflictDoUpdate({ target: users.email, set: { role: "admin", active: true, updatedAt: new Date() } })
      .returning();
  }
  return { kind: "user", user };
}

export async function devPrincipal(): Promise<Principal | null> {
  if (authDisabled()) return openAccessPrincipal();
  if (!devBypassEnabled()) return null;
  const email = process.env.DEV_AUTH_EMAIL!;
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) return null;
  return { kind: "user", user };
}
