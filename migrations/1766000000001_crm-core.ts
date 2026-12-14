import type { MigrationBuilder } from "node-pg-migrate";

/**
 * crm-core — organizations, contacts, deals, meetings (Fathom / Google
 * Calendar via Meerkats), activities and tasks.
 *
 * Matching model: a meeting's attendees are matched to contacts by email
 * (contacts.email + contacts.other_emails, case-insensitive); contacts
 * belong to an organization, whose `domain` lets unknown attendees be
 * attached to the right company.
 */

const ts = (pgm: MigrationBuilder) => ({
  created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
});

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createType("record_type", ["organization", "contact", "deal"]);
  pgm.createType("org_stage", ["prospect", "engaged", "customer", "churned", "partner"]);
  pgm.createType("contact_status", ["lead", "active", "customer", "inactive"]);
  pgm.createType("deal_stage", ["discovery", "qualified", "proposal", "negotiation", "won", "lost"]);
  pgm.createType("meeting_source", ["fathom", "google_calendar", "manual"]);
  pgm.createType("meeting_status", ["scheduled", "completed", "cancelled"]);
  pgm.createType("activity_kind", ["note", "call", "email"]);

  // ── organizations ──────────────────────────────────────────────────────────
  pgm.createTable("organizations", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    name: { type: "text", notNull: true },
    domain: { type: "text" }, // lowercased, no www — attendee email matching
    website: { type: "text" },
    industry: { type: "text" },
    employee_range: { type: "text" }, // 1-10 · 11-50 · 51-200 · 201-1000 · 1000+
    annual_revenue: { type: "numeric(14,2)" },
    linkedin_url: { type: "text" },
    phone: { type: "text" },
    address: { type: "jsonb" }, // { street, city, region, postal, country }
    description: { type: "text" },
    stage: { type: "org_stage", notNull: true, default: "prospect" },
    source: { type: "text" }, // inbound · outbound · referral · event · fathom · import
    tags: { type: "text[]", notNull: true, default: "{}" },
    owner_id: { type: "uuid", references: "users", onDelete: "SET NULL" },
    ...ts(pgm),
  });
  pgm.createIndex("organizations", ["domain"], { unique: true, where: "domain IS NOT NULL" });
  pgm.createIndex("organizations", ["owner_id"]);
  pgm.createIndex("organizations", "lower(name)", { name: "organizations_lower_name_idx" });

  // ── contacts ───────────────────────────────────────────────────────────────
  pgm.createTable("contacts", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    organization_id: { type: "uuid", references: "organizations", onDelete: "SET NULL" },
    first_name: { type: "text", notNull: true, default: "" },
    last_name: { type: "text", notNull: true, default: "" },
    email: { type: "text" }, // primary, lowercased — THE meeting match key
    other_emails: { type: "text[]", notNull: true, default: "{}" }, // lowercased aliases
    title: { type: "text" },
    phone: { type: "text" },
    linkedin_url: { type: "text" },
    status: { type: "contact_status", notNull: true, default: "lead" },
    source: { type: "text" },
    tags: { type: "text[]", notNull: true, default: "{}" },
    owner_id: { type: "uuid", references: "users", onDelete: "SET NULL" },
    last_met_at: { type: "timestamptz" }, // denormalised from meetings
    next_meeting_at: { type: "timestamptz" },
    ...ts(pgm),
  });
  pgm.createIndex("contacts", ["email"], { unique: true, where: "email IS NOT NULL" });
  pgm.createIndex("contacts", ["other_emails"], { method: "gin" });
  pgm.createIndex("contacts", ["organization_id"]);
  pgm.createIndex("contacts", ["owner_id"]);

  // ── deals ──────────────────────────────────────────────────────────────────
  pgm.createTable("deals", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    name: { type: "text", notNull: true },
    organization_id: { type: "uuid", references: "organizations", onDelete: "SET NULL" },
    primary_contact_id: { type: "uuid", references: "contacts", onDelete: "SET NULL" },
    stage: { type: "deal_stage", notNull: true, default: "discovery" },
    amount: { type: "numeric(14,2)" },
    currency: { type: "text", notNull: true, default: "USD" },
    probability: { type: "integer" }, // 0–100; null ⇒ stage default
    expected_close_date: { type: "date" },
    closed_at: { type: "timestamptz" },
    lost_reason: { type: "text" },
    description: { type: "text" },
    tags: { type: "text[]", notNull: true, default: "{}" },
    owner_id: { type: "uuid", references: "users", onDelete: "SET NULL" },
    ...ts(pgm),
  });
  pgm.createIndex("deals", ["organization_id"]);
  pgm.createIndex("deals", ["stage"]);
  pgm.createIndex("deals", ["owner_id"]);

  // ── meetings ───────────────────────────────────────────────────────────────
  pgm.createTable("meetings", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    source: { type: "meeting_source", notNull: true },
    external_id: { type: "text" }, // fathom recording_id · gcal event id
    calendar_event_id: { type: "text" }, // links a Fathom recording to its gcal event
    title: { type: "text", notNull: true },
    status: { type: "meeting_status", notNull: true, default: "scheduled" },
    scheduled_start: { type: "timestamptz" },
    scheduled_end: { type: "timestamptz" },
    recording_start: { type: "timestamptz" },
    recording_end: { type: "timestamptz" },
    join_url: { type: "text" }, // Zoom/Meet/Teams
    recording_url: { type: "text" }, // fathom.video link
    share_url: { type: "text" },
    host_email: { type: "text" }, // Fathom recorded_by / gcal organizer
    owner_id: { type: "uuid", references: "users", onDelete: "SET NULL" }, // host matched to a CRM user
    organization_id: { type: "uuid", references: "organizations", onDelete: "SET NULL" },
    deal_id: { type: "uuid", references: "deals", onDelete: "SET NULL" },
    summary_md: { type: "text" },
    transcript: { type: "jsonb" }, // [{ speaker, email, text, timestamp }]
    action_items: { type: "jsonb" }, // [{ description, assignee_email, completed, playback_url }]
    is_external: { type: "boolean", notNull: true, default: true }, // ≥1 external attendee
    reminder_sent_at: { type: "timestamptz" },
    raw: { type: "jsonb" }, // last provider payload, for re-processing
    ...ts(pgm),
  });
  pgm.createIndex("meetings", ["source", "external_id"], { unique: true, where: "external_id IS NOT NULL" });
  pgm.createIndex("meetings", ["calendar_event_id"], { where: "calendar_event_id IS NOT NULL" });
  pgm.createIndex("meetings", ["scheduled_start"]);
  pgm.createIndex("meetings", ["organization_id"]);
  pgm.createIndex("meetings", ["deal_id"]);

  pgm.createTable("meeting_attendees", {
    meeting_id: { type: "uuid", notNull: true, references: "meetings", onDelete: "CASCADE" },
    email: { type: "text", notNull: true }, // lowercased
    name: { type: "text" },
    is_external: { type: "boolean", notNull: true, default: true },
    contact_id: { type: "uuid", references: "contacts", onDelete: "SET NULL" },
    user_id: { type: "uuid", references: "users", onDelete: "SET NULL" }, // internal teammate
  });
  pgm.addConstraint("meeting_attendees", "meeting_attendees_pk", { primaryKey: ["meeting_id", "email"] });
  pgm.createIndex("meeting_attendees", ["contact_id"]);
  pgm.createIndex("meeting_attendees", ["email"]);

  // ── activities (notes, logged calls/emails) ────────────────────────────────
  pgm.createTable("activities", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    record_type: { type: "record_type", notNull: true },
    record_id: { type: "uuid", notNull: true },
    kind: { type: "activity_kind", notNull: true, default: "note" },
    body: { type: "text", notNull: true },
    author_id: { type: "uuid", references: "users", onDelete: "SET NULL" },
    occurred_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("activities", ["record_type", "record_id", "occurred_at"]);

  // ── tasks (follow-ups; Fathom action items land here) ──────────────────────
  pgm.createTable("tasks", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    record_type: { type: "record_type" },
    record_id: { type: "uuid" },
    meeting_id: { type: "uuid", references: "meetings", onDelete: "SET NULL" },
    title: { type: "text", notNull: true },
    due_date: { type: "date" },
    owner_id: { type: "uuid", references: "users", onDelete: "SET NULL" },
    done_at: { type: "timestamptz" },
    source: { type: "text", notNull: true, default: "manual" }, // manual · fathom · automation
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("tasks", ["owner_id", "due_date"], { where: "done_at IS NULL" });
  pgm.createIndex("tasks", ["record_type", "record_id"]);
  pgm.createIndex("tasks", ["meeting_id"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("tasks");
  pgm.dropTable("activities");
  pgm.dropTable("meeting_attendees");
  pgm.dropTable("meetings");
  pgm.dropTable("deals");
  pgm.dropTable("contacts");
  pgm.dropTable("organizations");
  pgm.dropType("activity_kind");
  pgm.dropType("meeting_status");
  pgm.dropType("meeting_source");
  pgm.dropType("deal_stage");
  pgm.dropType("contact_status");
  pgm.dropType("org_stage");
  pgm.dropType("record_type");
}
