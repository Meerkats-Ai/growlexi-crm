import { bigserial, boolean, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

/**
 * Transactional outbox (S2): event rows written in the SAME transaction as the
 * entity change; publisher ships them to the Otter webhook with retries.
 */
export const eventsOutbox = pgTable("events_outbox", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  /** crm.contact.created · crm.meeting.ingested · crm.deal.stage_changed · … */
  eventKey: text("event_key").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  pushedAt: timestamp("pushed_at", { withTimezone: true }),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
});

/** External API keys — Meerkats automations call back with these. */
export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** sha256 of the raw crm_live_… secret (shown once at creation). */
  keyHash: text("key_hash").notNull().unique(),
  scopes: text("scopes").array().notNull().default(["read"]),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Per-event webhook control + admin-defined custom events. */
export const eventDefinitions = pgTable("event_definitions", {
  key: text("key").primaryKey(),
  description: text("description").notNull().default(""),
  /** Webhook delivery on/off for this event. */
  enabled: boolean("enabled").notNull().default(true),
  /** Admin-created event (free-form payload, no code schema). */
  custom: boolean("custom").notNull().default(false),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Admin-editable runtime settings (webhook url/secret) — DB wins over env. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Audit trail (GDPR) — every mutation, human or API-key. */
export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: uuid("user_id").references(() => users.id),
  apiKeyId: uuid("api_key_id").references(() => apiKeys.id),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  diff: jsonb("diff").$type<{ before?: unknown; after?: unknown }>(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export type ApiKey = typeof apiKeys.$inferSelect;
