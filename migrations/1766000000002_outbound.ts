import type { MigrationBuilder } from "node-pg-migrate";

/**
 * outbound — the agency view across clients and sending platforms
 * (SmartLead, Instantly, EmailBison, HeyReach, Master Inbox, …).
 *
 * Meerkats syncs the platforms; a Meerkats flow per platform pushes a
 * normalised copy here through /api/v1/external/outbound/* (crm_live_ key).
 * The CRM owns what Meerkats has no notion of: which CLIENT (organization)
 * a campaign belongs to, whether a positive reply has been answered, and the
 * Action Centre's exception queue.
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createType("action_kind", ["positive_reply_awaiting", "duplicate_outreach", "performance_decline"]);
  pgm.createType("action_priority", ["high", "medium", "low"]);
  pgm.createType("action_status", ["open", "resolved", "dismissed"]);

  // ── campaigns ──────────────────────────────────────────────────────────────
  pgm.createTable("outbound_campaigns", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    platform: { type: "text", notNull: true }, // smartlead · instantly · emailbison · heyreach · masterinbox
    external_id: { type: "text", notNull: true },
    name: { type: "text", notNull: true },
    status: { type: "text" }, // as the platform reports it (active, paused, completed…)
    client_id: { type: "uuid", references: "organizations", onDelete: "SET NULL" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("outbound_campaigns", ["platform", "external_id"], { unique: true });
  pgm.createIndex("outbound_campaigns", ["client_id"]);

  // ── daily stats (one row per campaign per day; pushes upsert) ──────────────
  pgm.createTable(
    "outbound_campaign_daily",
    {
      campaign_id: { type: "uuid", notNull: true, references: "outbound_campaigns", onDelete: "CASCADE" },
      day: { type: "date", notNull: true },
      sent: { type: "integer", notNull: true, default: 0 },
      delivered: { type: "integer", notNull: true, default: 0 },
      replies: { type: "integer", notNull: true, default: 0 },
      positive_replies: { type: "integer", notNull: true, default: 0 },
    },
    { constraints: { primaryKey: ["campaign_id", "day"] } },
  );
  pgm.createIndex("outbound_campaign_daily", ["day"]);

  // ── replies (row-level, so "awaiting follow-up" can be tracked) ────────────
  pgm.createTable("outbound_replies", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    campaign_id: { type: "uuid", notNull: true, references: "outbound_campaigns", onDelete: "CASCADE" },
    external_id: { type: "text", notNull: true }, // platform message / reply id
    prospect_email: { type: "text", notNull: true }, // lowercased
    prospect_name: { type: "text" },
    prospect_company: { type: "text" },
    received_at: { type: "timestamptz", notNull: true },
    sentiment: { type: "text" }, // positive · neutral · negative · out_of_office · …
    is_positive: { type: "boolean", notNull: true, default: false },
    snippet: { type: "text" },
    responded_at: { type: "timestamptz" }, // null = nobody has answered yet
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("outbound_replies", ["campaign_id", "external_id"], { unique: true });
  pgm.createIndex("outbound_replies", ["received_at"], { where: "is_positive AND responded_at IS NULL", name: "outbound_replies_awaiting_idx" });

  // ── leads (who each campaign contacts — duplicate detection) ───────────────
  pgm.createTable(
    "outbound_leads",
    {
      campaign_id: { type: "uuid", notNull: true, references: "outbound_campaigns", onDelete: "CASCADE" },
      email: { type: "text", notNull: true }, // lowercased
      name: { type: "text" },
      company: { type: "text" },
      first_contacted_at: { type: "timestamptz" },
    },
    { constraints: { primaryKey: ["campaign_id", "email"] } },
  );
  pgm.createIndex("outbound_leads", ["email"]);

  // ── Action Centre ──────────────────────────────────────────────────────────
  pgm.createTable("action_items", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    kind: { type: "action_kind", notNull: true },
    priority: { type: "action_priority", notNull: true },
    status: { type: "action_status", notNull: true, default: "open" },
    // one row per real-world exception: re-detection updates, never duplicates
    dedupe_key: { type: "text", notNull: true, unique: true },
    client_id: { type: "uuid", references: "organizations", onDelete: "SET NULL" },
    campaign_id: { type: "uuid", references: "outbound_campaigns", onDelete: "CASCADE" },
    reply_id: { type: "uuid", references: "outbound_replies", onDelete: "CASCADE" },
    prospect_email: { type: "text" },
    prospect_name: { type: "text" },
    source: { type: "text" }, // platform(s)
    issue: { type: "text", notNull: true },
    recommended_action: { type: "text", notNull: true },
    details: { type: "jsonb", notNull: true, default: "{}" },
    detected_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    resolved_at: { type: "timestamptz" },
    resolved_by: { type: "uuid", references: "users", onDelete: "SET NULL" },
    investigation: { type: "jsonb" }, // last AI investigation { answer, model, at }
  });
  pgm.createIndex("action_items", ["status", "priority", "detected_at"]);
  pgm.createIndex("action_items", ["client_id"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("action_items");
  pgm.dropTable("outbound_leads");
  pgm.dropTable("outbound_replies");
  pgm.dropTable("outbound_campaign_daily");
  pgm.dropTable("outbound_campaigns");
  pgm.dropType("action_status");
  pgm.dropType("action_priority");
  pgm.dropType("action_kind");
}
