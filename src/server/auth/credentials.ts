import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

/**
 * Credential auth primitives: scrypt password hashing + the session JWT
 * (httpOnly cookie). Neon Auth (JWKS) remains supported in parallel — this
 * is the self-contained flow so the app has full login/logout/reset today.
 */

// ── password hashing (scrypt, no native deps) ───────────────────────────────
const SCRYPT_N = 16384;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64, { N: SCRYPT_N }).toString("hex");
  return `scrypt$${SCRYPT_N}$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [scheme, nStr, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !nStr || !salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64, { N: Number(nStr) });
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

// ── reset tokens (stored hashed, single-use, 1h) ─────────────────────────────
export function generateResetToken(): { raw: string; hash: string; expires: Date } {
  const raw = randomBytes(32).toString("hex");
  return {
    raw,
    hash: createHash("sha256").update(raw).digest("hex"),
    expires: new Date(Date.now() + 60 * 60 * 1000),
  };
}

export function hashResetToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

// ── session JWT (httpOnly cookie) ────────────────────────────────────────────
export const SESSION_COOKIE = "crm_session";
const SESSION_TTL = "7d";
const ISSUER = "growlexi-crm";

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (s) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set in production");
  }
  return new TextEncoder().encode("dev-insecure-auth-secret-change-me");
}

export async function createSessionJwt(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(secret());
}

export async function verifySessionJwt(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

/** Parse the session cookie out of a raw Cookie header. */
export function sessionTokenFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}
