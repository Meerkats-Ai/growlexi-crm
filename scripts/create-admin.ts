/**
 * Create (or promote) an admin and give them a Neon Auth login. Idempotent.
 *
 * Reads everything from the environment, never argv, so the password stays out
 * of shell history and `ps`:
 *   DATABASE_URL, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD
 *
 * Steps: upsert the CRM user (role admin) → sign up in Neon Auth (or reuse the
 * existing account) → mark the email verified → stamp users.neon_auth_id.
 */
import "dotenv/config";
import { Pool } from "pg";
import { neonAuth, neonAuthConfigured } from "../src/server/auth/neon-auth-client";

const { DATABASE_URL, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

function fail(msg: string): never {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

async function main() {
  if (!DATABASE_URL) fail("DATABASE_URL is not set");
  if (!ADMIN_NAME?.trim()) fail("ADMIN_NAME is empty");
  const email = ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("ADMIN_EMAIL is not a valid email");
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) fail("password must be at least 8 characters");
  if (!neonAuthConfigured()) fail("Neon Auth URL can't be derived from DATABASE_URL");

  const pool = new Pool({ connectionString: DATABASE_URL });
  try {
    const { rows: authTable } = await pool.query(`SELECT to_regclass('neon_auth."user"') AS t`);
    if (!authTable[0]?.t) {
      fail("Neon Auth isn't enabled on this database. Neon console → project → Auth → Enable, then run again.");
    }

    const { rows } = await pool.query(
      `INSERT INTO users (name, email, role, active)
       VALUES ($1, $2, 'admin', true)
       ON CONFLICT (email) DO UPDATE SET role = 'admin', active = true, updated_at = now()
       RETURNING id, (xmax = 0) AS inserted`,
      [ADMIN_NAME.trim(), email],
    );
    const userId = rows[0].id as string;
    console.log(rows[0].inserted ? `OK: CRM admin created (${email})` : `OK: existing CRM user set to admin (${email})`);

    const { rows: existing } = await pool.query(
      `SELECT id FROM neon_auth."user" WHERE lower(email) = $1 LIMIT 1`,
      [email],
    );
    let neonId = existing[0]?.id as string | undefined;
    if (neonId) {
      console.log("OK: Neon Auth account already exists. Its current password is kept; use 'Forgot password' to change it.");
    } else {
      const res = await neonAuth.signUp(email, ADMIN_PASSWORD, ADMIN_NAME.trim());
      if (!res.user) fail(`Neon Auth sign-up failed: ${res.error}`);
      neonId = res.user.id;
      console.log("OK: Neon Auth account created");
    }

    await pool.query(`UPDATE neon_auth."user" SET "emailVerified" = true, "updatedAt" = now() WHERE id = $1`, [neonId]);
    await pool.query(`UPDATE users SET neon_auth_id = $1, updated_at = now() WHERE id = $2`, [neonId, userId]);

    const check = await neonAuth.signIn(email, ADMIN_PASSWORD);
    console.log(check ? "OK: test sign-in with that password works" : "WARN: test sign-in failed (account existed with a different password?)");
    console.log("DONE");
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  fail(msg.replace(/postgres(ql)?:\/\/\S+/g, "<db-url>"));
});
