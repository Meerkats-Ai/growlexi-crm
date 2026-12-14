import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { auditLog, contacts, deals } from "@/server/db/schema";
import type { RecordType } from "@/server/db/schema/enums";
import { activityService } from "./activity.service";
import { meetingService } from "./meeting.service";

export type FeedKind = "meeting" | "note" | "call" | "email" | "stage" | "created";

export type FeedItem = {
  id: string;
  kind: FeedKind;
  at: string;
  title: string;
  body?: string | null;
  who?: string | null;
  href?: string;
  meta?: { source?: string; status?: string; recordingUrl?: string | null };
};

/**
 * One timeline per record: meetings (Fathom summaries / scheduled calls),
 * notes, logged calls/emails, and stage changes from the audit log.
 * An organization's feed also rolls up its contacts' and deals' activities.
 */
export async function buildRecordFeed(recordType: RecordType, recordId: string): Promise<FeedItem[]> {
  const targets: { type: RecordType; id: string }[] = [{ type: recordType, id: recordId }];
  if (recordType === "organization") {
    const [cs, ds] = await Promise.all([
      db.select({ id: contacts.id }).from(contacts).where(eq(contacts.organizationId, recordId)),
      db.select({ id: deals.id }).from(deals).where(eq(deals.organizationId, recordId)),
    ]);
    targets.push(...cs.map((c) => ({ type: "contact" as const, id: c.id })), ...ds.map((d) => ({ type: "deal" as const, id: d.id })));
  }

  const [meetingsRows, activityRows, stageRows] = await Promise.all([
    meetingService.forRecord(recordType, recordId),
    Promise.all(targets.map((t) => activityService.forRecord(t.type, t.id))).then((x) => x.flat()),
    db
      .select()
      .from(auditLog)
      .where(and(inArray(auditLog.entityId, targets.map((t) => t.id)), sql`${auditLog.action} like '%.stage' or ${auditLog.action} like '%.create'`))
      .orderBy(desc(auditLog.at))
      .limit(50),
  ]);

  const feed: FeedItem[] = [];
  for (const m of meetingsRows) {
    const at = m.recordingStart ?? m.scheduledStart;
    feed.push({
      id: `m-${m.id}`,
      kind: "meeting",
      at: (at ?? new Date(0)).toISOString(),
      title: m.title,
      body: m.summaryMd,
      who: m.hostEmail,
      href: `/meetings/${m.id}`,
      meta: { source: m.source, status: m.status, recordingUrl: m.recordingUrl },
    });
  }
  for (const { a, authorName } of activityRows) {
    feed.push({ id: `a-${a.id}`, kind: a.kind, at: a.occurredAt.toISOString(), title: a.kind, body: a.body, who: authorName });
  }
  for (const s of stageRows) {
    const after = (s.diff?.after ?? {}) as { stage?: string; name?: string };
    const created = s.action.endsWith(".create");
    feed.push({
      id: `s-${s.id}`,
      kind: created ? "created" : "stage",
      at: s.at.toISOString(),
      title: created ? s.action.replace(".create", "") : `${s.action.replace(".stage", "")} → ${after.stage ?? ""}`,
      body: null,
    });
  }
  return feed.sort((x, y) => y.at.localeCompare(x.at));
}
