import { drizzle } from "drizzle-orm/neon-serverless";
import { Pool } from "@neondatabase/serverless";
import type { Pool as PgPool } from "pg";
import { env } from "@/config";
import * as schema from "./schema";

/**
 * SINGLE DB connection for the whole app.
 *
 * - One lazily-created Neon pool, reused across requests (survives HMR via
 *   globalThis stash in dev).
 * - Everything imports { db } from here — no per-route clients, ever.
 * - neon-serverless (WebSocket) driver: supports transactions, which the
 *   events outbox + migrations rely on. This is what runs on Render.
 * - LOCAL DEV ONLY: a localhost DATABASE_URL in development uses node-postgres
 *   instead, since the Neon WebSocket driver can't reach a plain Postgres.
 *   `pg` is required lazily inside that branch, so production never loads it.
 */
const globalForDb = globalThis as unknown as {
  __mkCrmPool?: Pool;
  __mkCrmPgPool?: PgPool;
};

function isLocalDev(url: string): boolean {
  if (env().NODE_ENV !== "development") return false;
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  } catch {
    return false;
  }
}

function createNeonDb() {
  if (!globalForDb.__mkCrmPool) {
    globalForDb.__mkCrmPool = new Pool({ connectionString: env().DATABASE_URL });
  }
  return drizzle({ client: globalForDb.__mkCrmPool, schema, casing: "snake_case" });
}

type NeonDb = ReturnType<typeof createNeonDb>;

function createLocalDb(): NeonDb {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const pg = require("pg") as typeof import("pg");
  const { drizzle: drizzlePg } = require("drizzle-orm/node-postgres") as typeof import("drizzle-orm/node-postgres");
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (!globalForDb.__mkCrmPgPool) {
    globalForDb.__mkCrmPgPool = new pg.Pool({ connectionString: env().DATABASE_URL });
  }
  // Same query API at runtime; typed as the Neon db so callers see one type.
  return drizzlePg({ client: globalForDb.__mkCrmPgPool, schema, casing: "snake_case" }) as unknown as NeonDb;
}

export const db: NeonDb = isLocalDev(env().DATABASE_URL) ? createLocalDb() : createNeonDb();

export type Db = typeof db;
/** Transaction handle type — services accept Db | Tx so they compose. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
