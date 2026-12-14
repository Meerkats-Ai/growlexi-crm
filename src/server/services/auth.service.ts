import { and, eq, gt, isNotNull } from "drizzle-orm";
import { env } from "@/config";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { AppError } from "@/server/api/errors";
import {
  createSessionJwt,
  generateResetToken,
  hashPassword,
  hashResetToken,
  verifyPassword,
} from "@/server/auth/credentials";
import { neonAuth, neonAuthConfigured } from "@/server/auth/neon-auth-client";
import { writeAudit } from "@/server/audit/log";

/**
 * Auth flow — NEON AUTH is the identity provider (same hybrid as Otter):
 * Neon verifies the password / sends reset emails; WE mint the session
 * cookie and keep roles in our users table. The legacy
 * scrypt path only runs when Neon Auth is unreachable from config
 * (no DATABASE_URL-derivable endpoint) — dev resilience, not a product path.
 */
export const authService = {
  async login(email: string, password: string) {
    const normalized = email.toLowerCase().trim();
    const [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
    // identical error for unknown email / wrong password / deactivated / unprovisioned
    const deny = () => AppError.unauthorized("Invalid email or password");
    if (!user || !user.active) throw deny();

    if (neonAuthConfigured()) {
      const neonUser = await neonAuth.signIn(normalized, password);
      if (!neonUser) throw deny();
      // first successful login stamps the mapping
      if (user.neonAuthId !== neonUser.id) {
        await db.update(users).set({ neonAuthId: neonUser.id, updatedAt: new Date() }).where(eq(users.id, user.id));
      }
    } else if (!verifyPassword(password, user.passwordHash)) {
      throw deny();
    }

    const token = await createSessionJwt(user.id);
    void writeAudit({ kind: "user", user }, "auth.login", user.id, null);
    return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  },

  /** Always resolves — never reveals whether the email exists. */
  async forgotPassword(email: string): Promise<{ resetUrl?: string }> {
    const normalized = email.toLowerCase().trim();
    const [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
    if (!user || !user.active) return {};

    if (neonAuthConfigured()) {
      // Neon sends the email; the link lands on our /reset-password with ?token=
      await neonAuth.requestPasswordReset(normalized, `${env().APP_URL}/reset-password`);
      return {};
    }

    // legacy local flow (Neon Auth not configured)
    const { raw, hash, expires } = generateResetToken();
    await db.update(users).set({ resetTokenHash: hash, resetTokenExpires: expires }).where(eq(users.id, user.id));
    const resetUrl = `/reset-password?token=${raw}`;
    console.log(`[auth] password reset for ${user.email}: ${resetUrl}`);
    return process.env.NODE_ENV === "development" ? { resetUrl } : {};
  },

  async resetPassword(rawToken: string, newPassword: string) {
    if (newPassword.length < 8) throw AppError.badRequest("Password must be at least 8 characters");

    if (neonAuthConfigured()) {
      const res = await neonAuth.resetPassword(rawToken, newPassword);
      if (!res.ok) throw AppError.badRequest(res.error ?? "Invalid or expired reset link");
      return { ok: true };
    }

    // legacy local flow
    const hash = hashResetToken(rawToken);
    const [user] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.resetTokenHash, hash),
          isNotNull(users.resetTokenExpires),
          gt(users.resetTokenExpires, new Date()),
        ),
      )
      .limit(1);
    if (!user) throw AppError.badRequest("Invalid or expired reset link");
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(newPassword),
        resetTokenHash: null,
        resetTokenExpires: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    void writeAudit({ kind: "user", user }, "auth.password_reset", user.id, null);
    return { ok: true };
  },
};
