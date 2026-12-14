import { createRemoteJWKSet, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { env } from "@/config";
import { db } from "@/server/db/client";
import { users, type User } from "@/server/db/schema";
import { AppError } from "@/server/api/errors";
import { sessionTokenFromCookieHeader, verifySessionJwt } from "./credentials";
import type { Principal } from "./types";

/**
 * Session authentication, in precedence order:
 *  1. dev bypass (development + DEV_AUTH_EMAIL only — fail-closed)
 *  2. crm_session cookie (credential login — the full auth flow)
 *  3. Bearer JWT against Neon Auth JWKS (when provisioned)
 * Roles always come from OUR users table, never the token.
 */
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  const url = env().NEON_AUTH_JWKS_URL;
  if (!url) return null;
  if (!jwks) jwks = createRemoteJWKSet(new URL(url));
  return jwks;
}

export async function principalForUserId(userId: string): Promise<Principal | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.active) return null;
  return principalForUser(user);
}

async function principalForUser(user: User): Promise<Principal> {
  return { kind: "user", user };
}

export async function authenticateSession(req: Request): Promise<Principal> {
  // 1 — dev-only bypass (fail-closed — see dev.ts)
  const { devPrincipal } = await import("./dev");
  const dev = await devPrincipal();
  if (dev) return dev;

  // 2 — credential session cookie
  const cookieToken = sessionTokenFromCookieHeader(req.headers.get("cookie"));
  if (cookieToken) {
    const userId = await verifySessionJwt(cookieToken);
    if (userId) {
      const principal = await principalForUserId(userId);
      if (principal) return principal;
    }
  }

  // 3 — Neon Auth bearer JWT (when provisioned)
  const header = req.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (bearer) {
    const set = getJwks();
    if (set) {
      try {
        const { payload } = await jwtVerify(bearer, set);
        if (payload.sub) {
          const [user] = await db.select().from(users).where(eq(users.neonAuthId, payload.sub)).limit(1);
          if (user && user.active) return principalForUser(user);
        }
      } catch {
        /* fall through to the uniform 401 */
      }
    }
  }

  throw AppError.unauthorized("Not signed in");
}
