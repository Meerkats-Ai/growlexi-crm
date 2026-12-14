import { env } from "@/config";

/**
 * Neon Auth (Better Auth) REST client — mirrors otter backend/src/config/auth.ts:
 *  - every write call carries an Origin header (CSRF protection; 400 without it)
 *  - redirectTo/callbackURL must agree with Origin (trustedOrigins) — on
 *    INVALID_REDIRECTURL we retry WITHOUT the redirect so the email still sends
 *  - sign-in verifies the password server-side; we then mint OUR session cookie
 *    (Neon's own token is ~15min / its session ~1d — we own the session TTL)
 */

export type NeonAuthUser = {
  id: string;
  email: string;
  name?: string | null;
  emailVerified?: boolean;
};

function base(): string | null {
  const explicit = env().NEON_AUTH_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  // Derive from DATABASE_URL:
  //   ep-xxx[-pooler].<region>.aws.neon.tech/<db>  →
  //   https://ep-xxx.neonauth.<region>.aws.neon.tech/<db>/auth
  try {
    const u = new URL(env().DATABASE_URL);
    const host = u.hostname.replace("-pooler", "");
    const [endpoint, ...rest] = host.split(".");
    const db = u.pathname.replace(/^\//, "").split("?")[0] || "neondb";
    return `https://${endpoint}.neonauth.${rest.join(".")}/${db}/auth`;
  } catch {
    return null;
  }
}

export function neonAuthConfigured(): boolean {
  return base() !== null;
}

export function neonJwksUrl(): string | null {
  const b = base();
  return b ? `${b}/.well-known/jwks.json` : null;
}

function origin(): string {
  return new URL(base()!).origin;
}

async function post(
  path: string,
  body: Record<string, unknown>,
  originOverride?: string,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base()}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: originOverride ?? origin() },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, body: json };
}

export const neonAuth = {
  /** Verify credentials. Returns the Neon user on success, null on bad creds. */
  async signIn(email: string, password: string): Promise<NeonAuthUser | null> {
    const { ok, body } = await post("/sign-in/email", { email, password });
    if (!ok) return null;
    const u = body.user as NeonAuthUser | undefined;
    return u?.id ? u : null;
  },

  /** Create an account (provisioning). Returns the user or an error message. */
  async signUp(
    email: string,
    password: string,
    name: string,
  ): Promise<{ user?: NeonAuthUser; error?: string }> {
    const { ok, body } = await post("/sign-up/email", { email, password, name });
    if (!ok) return { error: (body.message as string) ?? "sign-up failed" };
    const u = body.user as NeonAuthUser | undefined;
    return u?.id ? { user: u } : { error: "sign-up returned no user" };
  },

  /**
   * Send the password-reset email (Neon sends it). redirectTo must be a
   * trusted origin — Origin is derived FROM it; on INVALID_REDIRECTURL we
   * retry without it so the email still goes out.
   */
  async requestPasswordReset(email: string, redirectTo?: string): Promise<void> {
    let redirectOrigin = origin();
    if (redirectTo) {
      try {
        redirectOrigin = new URL(redirectTo).origin;
      } catch {
        /* keep neon origin */
      }
    }
    const first = await post(
      "/request-password-reset",
      redirectTo ? { email, redirectTo } : { email },
      redirectTo ? redirectOrigin : undefined,
    );
    if (!first.ok && first.body.code === "INVALID_REDIRECTURL" && redirectTo) {
      await post("/request-password-reset", { email });
    }
  },

  /** Complete the reset with the token from the emailed link. */
  async resetPassword(token: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
    const { ok, body } = await post("/reset-password", { token, newPassword });
    return ok ? { ok: true } : { ok: false, error: (body.message as string) ?? "reset failed" };
  },
};
