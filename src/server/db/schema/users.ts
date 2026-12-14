import { boolean, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { userRole } from "./enums";

/** Mirror of migrations/1766000000000_init-platform.ts. */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  neonAuthId: text("neon_auth_id").unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: userRole("role").notNull().default("rep"),
  active: boolean("active").notNull().default(true),
  /** scrypt "scrypt$N$salt$hash"; NULL = cannot log in with credentials. */
  passwordHash: text("password_hash"),
  /** sha256 of the raw reset token; single-use, 1h expiry. */
  resetTokenHash: text("reset_token_hash"),
  resetTokenExpires: timestamp("reset_token_expires", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
