import { defineConfig } from "drizzle-kit";

/**
 * Drizzle is the QUERY/TYPE layer only. SCHEMA changes go through
 * node-pg-migrate (migrations/) — see docs/PLAN.md §2.4.
 * drizzle-kit is used for `db:check` drift detection + studio, never push.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle", // introspection/check artifacts only — NOT applied migrations
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  casing: "snake_case",
});
