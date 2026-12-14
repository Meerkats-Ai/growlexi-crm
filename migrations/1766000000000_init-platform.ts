import type { MigrationBuilder } from "node-pg-migrate";

/**
 * init-platform — users, auth credentials, and the Meerkats seams
 * (events outbox, external API keys, event definitions, app settings, audit).
 *
 * RULES (docs/PLAN.md §2.4):
 *  - every up() ships a tested down()
 *  - never edit this file after it has been applied anywhere — new file instead
 *  - round-trip test before commit: db:up → db:down → db:up
 */

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createType("user_role", ["rep", "manager", "admin"]);

  pgm.createTable("users", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    neon_auth_id: { type: "text", unique: true }, // Neon Auth subject (sub claim)
    name: { type: "text", notNull: true },
    email: { type: "text", notNull: true, unique: true },
    role: { type: "user_role", notNull: true, default: "rep" },
    active: { type: "boolean", notNull: true, default: true },
    password_hash: { type: "text" }, // scrypt "scrypt$N$salt$hash"
    reset_token_hash: { type: "text" }, // sha256, single-use, 1h
    reset_token_expires: { type: "timestamptz" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("users", ["reset_token_hash"], { name: "users_reset_token_idx", where: "reset_token_hash IS NOT NULL" });

  // ── transactional outbox (S2) ──────────────────────────────────────────────
  pgm.createTable("events_outbox", {
    id: { type: "bigserial", primaryKey: true },
    event_key: { type: "text", notNull: true }, // crm.contact.created, crm.meeting.ingested, …
    payload: { type: "jsonb", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    pushed_at: { type: "timestamptz" },
    attempts: { type: "integer", notNull: true, default: 0 },
    last_error: { type: "text" },
  });
  pgm.createIndex("events_outbox", ["created_at"], { where: "pushed_at IS NULL", name: "events_outbox_pending_idx" });

  // ── external API keys (Meerkats automations call back with these) ──────────
  pgm.createTable("api_keys", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    name: { type: "text", notNull: true },
    key_hash: { type: "text", notNull: true, unique: true }, // sha256 of crm_live_…
    scopes: { type: "text[]", notNull: true, default: "{read}" },
    last_used_at: { type: "timestamptz" },
    revoked_at: { type: "timestamptz" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("event_definitions", {
    key: { type: "text", primaryKey: true },
    description: { type: "text", notNull: true, default: "" },
    enabled: { type: "boolean", notNull: true, default: true },
    custom: { type: "boolean", notNull: true, default: false },
    created_by: { type: "uuid", references: "users" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  // Admin-editable runtime settings — DB wins over env.
  pgm.createTable("app_settings", {
    key: { type: "text", primaryKey: true },
    value: { type: "text", notNull: true },
    updated_by: { type: "uuid", references: "users" },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("audit_log", {
    id: { type: "bigserial", primaryKey: true },
    user_id: { type: "uuid", references: "users" },
    api_key_id: { type: "uuid", references: "api_keys" },
    action: { type: "text", notNull: true },
    entity: { type: "text", notNull: true },
    entity_id: { type: "text" },
    diff: { type: "jsonb" },
    at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("audit_log", ["entity", "entity_id"]);
  pgm.createIndex("audit_log", ["at"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("audit_log");
  pgm.dropTable("app_settings");
  pgm.dropTable("event_definitions");
  pgm.dropTable("api_keys");
  pgm.dropTable("events_outbox");
  pgm.dropTable("users");
  pgm.dropType("user_role");
}
