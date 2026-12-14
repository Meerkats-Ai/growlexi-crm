/**
 * Provision Neon Auth accounts for every CRM user (idempotent):
 *   - sign-up via Better Auth /sign-up/email (default password)
 *   - mark emailVerified directly in neon_auth."user" (otter's markEmailVerified
 *     pattern — the project may require verification before sign-in)
 *   - stamp users.neon_auth_id
 * Run: npx tsx scripts/provision-neon-auth-users.ts [password]
 */
import "dotenv/config";
import { Pool } from "pg";
import { neonAuth, neonAuthConfigured } from "../src/server/auth/neon-auth-client";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const PASSWORD = process.argv[2] || "Madequa123!";

async function main() {
  if (!neonAuthConfigured()) {
    console.error("Neon Auth URL not configured/derivable");
    process.exit(1);
  }
  const { rows: crmUsers } = await pool.query(
    `SELECT id, name, email, neon_auth_id FROM users WHERE active ORDER BY email`,
  );

  for (const u of crmUsers) {
    // already in neon_auth?
    const { rows: existing } = await pool.query(
      `SELECT id FROM neon_auth."user" WHERE lower(email) = lower($1) LIMIT 1`,
      [u.email],
    );
    let neonId = existing[0]?.id as string | undefined;

    if (!neonId) {
      const res = await neonAuth.signUp(u.email, PASSWORD, u.name);
      if (res.user) {
        neonId = res.user.id;
        console.log(`created  ${u.email}`);
      } else {
        console.error(`FAILED   ${u.email}: ${res.error}`);
        continue;
      }
    } else {
      console.log(`exists   ${u.email}`);
    }

    await pool.query(
      `UPDATE neon_auth."user" SET "emailVerified" = true, "updatedAt" = now() WHERE id = $1`,
      [neonId],
    );
    await pool.query(`UPDATE users SET neon_auth_id = $1 WHERE id = $2`, [neonId, u.id]);
  }
  console.log("done.");
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    pool.end();
    process.exit(1);
  });
