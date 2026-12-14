import { boolean, date, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { activityKind, meetingSource, meetingStatus, recordType } from "./enums";
import { users } from "./users";
import { contacts, deals, organizations } from "./crm";

/** Mirror of migrations/1766000000001_crm-core.ts (meetings, activities, tasks). */

export type TranscriptLine = { speaker: string; email?: string | null; text: string; timestamp: string };
export type ActionItem = {
  description: string;
  assigneeEmail?: string | null;
  assigneeName?: string | null;
  completed?: boolean;
  playbackUrl?: string | null;
};

export const meetings = pgTable("meetings", {
  id: uuid("id").primaryKey().defaultRandom(),
  source: meetingSource("source").notNull(),
  externalId: text("external_id"),
  calendarEventId: text("calendar_event_id"),
  title: text("title").notNull(),
  status: meetingStatus("status").notNull().default("scheduled"),
  scheduledStart: timestamp("scheduled_start", { withTimezone: true }),
  scheduledEnd: timestamp("scheduled_end", { withTimezone: true }),
  recordingStart: timestamp("recording_start", { withTimezone: true }),
  recordingEnd: timestamp("recording_end", { withTimezone: true }),
  joinUrl: text("join_url"),
  recordingUrl: text("recording_url"),
  shareUrl: text("share_url"),
  hostEmail: text("host_email"),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  dealId: uuid("deal_id").references(() => deals.id, { onDelete: "set null" }),
  summaryMd: text("summary_md"),
  transcript: jsonb("transcript").$type<TranscriptLine[]>(),
  actionItems: jsonb("action_items").$type<ActionItem[]>(),
  isExternal: boolean("is_external").notNull().default(true),
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  raw: jsonb("raw").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const meetingAttendees = pgTable(
  "meeting_attendees",
  {
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name"),
    isExternal: boolean("is_external").notNull().default(true),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.meetingId, t.email] })],
);

export const activities = pgTable("activities", {
  id: uuid("id").primaryKey().defaultRandom(),
  recordType: recordType("record_type").notNull(),
  recordId: uuid("record_id").notNull(),
  kind: activityKind("kind").notNull().default("note"),
  body: text("body").notNull(),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  recordType: recordType("record_type"),
  recordId: uuid("record_id"),
  meetingId: uuid("meeting_id").references(() => meetings.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  dueDate: date("due_date"),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  doneAt: timestamp("done_at", { withTimezone: true }),
  source: text("source").notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Meeting = typeof meetings.$inferSelect;
export type MeetingAttendee = typeof meetingAttendees.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Task = typeof tasks.$inferSelect;
