/**
 * Set a user's password (admin op / seeding).
 *   npx tsx scripts/set-password.ts user@email.com NewPassword123
 *   npx tsx scripts/set-password.ts --all-seeded DefaultPass123   ← every *@growlexi.local
 */
import "dotenv/config";
import { Pool } from "pg";
import { hashPassword } from "../src/server/auth/credentials";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  const [target, password] = process.argv.slice(2);
  if (!target || !password) {
    console.error("usage: set-password.ts <email|--all-seeded> <password>");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("password must be at least 8 characters");
    process.exit(1);
  }
  const hash = hashPassword(password);
  const result =
    target === "--all-seeded"
      ? await pool.query(`UPDATE users SET password_hash = $1 WHERE email LIKE '%@growlexi.local' RETURNING email`, [hash])
      : await pool.query(`UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING email`, [hash, target.toLowerCase()]);
  if (result.rowCount === 0) {
    console.error("no matching user");
    process.exit(1);
  }
  for (const row of result.rows) console.log(`password set: ${row.email}`);
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    pool.end();
    process.exit(1);
  });
