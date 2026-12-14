import { createHmac } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { activities, auditLog, contacts, deals, eventsOutbox, meetings, organizations, tasks } from "@/server/db/schema";
import { isEventEnabled, webhookConfig } from "@/server/services/event-definitions.service";

/**
 * Outbox publisher (seam S2): pending rows → Otter's dlt webhook
 * (…/webhooks/dlt/<platform>/<projectId>).
 *
 * CONFIG comes from admin settings in the DB (env fallback) — rotating the
 * secret is a dashboard save, no redeploy.
 *
 * Auth matches Otter's generic_shared_secret scheme exactly:
 *   X-Webhook-Signature: hex HMAC-SHA256(secret, body)   (no prefix)
 *   X-Webhook-Key:       the secret itself
 *
 * Body { event_id, event_type, occurred_at, data } — event_type is the key
 * minus the URL's platform slug (webhook slug `crm` ⇒ observed event_key
 * crm.contact.created, matching the catalog 1:1). `data` carries the emit
 * payload PLUS the full current record and its recent change log (audit),
 * so an automation gets everything without a pull-back.
 *
 * Per-event delivery TOGGLE: disabled events are marked skipped (pushed with
 * last_error='skipped: disabled') rather than sent.
 */

const MAX_ATTEMPTS = 10;
const BATCH = 50;

function platformFromUrl(url: string): string | null {
  const m = url.match(/\/webhooks\/dlt\/([^/]+)\//);
  return m ? m[1] : null;
}

/** Resolve the primary entity referenced by an event payload. */
function entityRef(payload: Record<string, unknown>): { table: string; id: string } | null {
  const p = payload as Record<string, string | undefined>;
  if (p.meetingId) return { table: "meeting", id: p.meetingId };
  if (p.dealId) return { table: "deal", id: p.dealId };
  if (p.contactId) return { table: "contact", id: p.contactId };
  if (p.organizationId && !p.recordType) return { table: "organization", id: p.organizationId };
  if (p.taskId) return { table: "task", id: p.taskId };
  if (p.activityId) return { table: "activity", id: p.activityId };
  if (p.recordType && p.recordId) return { table: p.recordType, id: p.recordId };
  return null;
}

/** Full current record + its recent change log (audit diff rows). */
async function enrich(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ref = entityRef(payload);
  if (!ref) return payload;
  try {
    let record: unknown = null;
    switch (ref.table) {
      case "organization":
        record = (await db.select().from(organizations).where(eq(organizations.id, ref.id)).limit(1))[0] ?? null;
        break;
      case "contact":
        record = (await db.select().from(contacts).where(eq(contacts.id, ref.id)).limit(1))[0] ?? null;
        break;
      case "deal":
        record = (await db.select().from(deals).where(eq(deals.id, ref.id)).limit(1))[0] ?? null;
        break;
      case "meeting": {
        // Transcript/raw are large — automations fetch them via the external API when needed.
        const [m] = await db.select().from(meetings).where(eq(meetings.id, ref.id)).limit(1);
        if (m) {
          const { transcript: _t, raw: _r, ...rest } = m;
          void _t;
          void _r;
          record = rest;
        }
        break;
      }
      case "task":
        record = (await db.select().from(tasks).where(eq(tasks.id, ref.id)).limit(1))[0] ?? null;
        break;
      case "activity":
        record = (await db.select().from(activities).where(eq(activities.id, ref.id)).limit(1))[0] ?? null;
        break;
    }
    const changes = await db
      .select({ action: auditLog.action, diff: auditLog.diff, at: auditLog.at, userId: auditLog.userId })
      .from(auditLog)
      .where(and(inArray(auditLog.entity, [ref.table]), eq(auditLog.entityId, ref.id)))
      .orderBy(desc(auditLog.at))
      .limit(10);
    return { ...payload, record, change_log: changes };
  } catch {
    return payload; // enrichment is best-effort — never blocks delivery
  }
}

let publishing = false;

export async function publishPending(): Promise<{ sent: number; failed: number; skipped: number }> {
  const { url, secret } = await webhookConfig();
  if (!url || !secret) return { sent: 0, failed: 0, skipped: 0 };
  if (publishing) return { sent: 0, failed: 0, skipped: 0 }; // single-flight
  publishing = true;
  try {
    const platform = platformFromUrl(url);

    const rows = await db
      .select()
      .from(eventsOutbox)
      .where(and(isNull(eventsOutbox.pushedAt), lt(eventsOutbox.attempts, MAX_ATTEMPTS)))
      .orderBy(asc(eventsOutbox.id))
      .limit(BATCH);

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const row of rows) {
      // per-event toggle: disabled → mark skipped, never send
      if (!(await isEventEnabled(row.eventKey))) {
        await db
          .update(eventsOutbox)
          .set({ pushedAt: new Date(), lastError: "skipped: event disabled" })
          .where(eq(eventsOutbox.id, row.id));
        skipped++;
        continue;
      }

      const eventType =
        platform && row.eventKey.startsWith(`${platform}.`)
          ? row.eventKey.slice(platform.length + 1)
          : row.eventKey;
      const data = await enrich(row.payload as Record<string, unknown>);
      const body = JSON.stringify({
        event_id: `crm-${row.id}`,
        event_type: eventType,
        occurred_at: row.createdAt.toISOString(),
        data,
      });
      const signature = createHmac("sha256", secret).update(body).digest("hex");

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Webhook-Signature": signature,
            "X-Webhook-Key": secret,
          },
          body,
        });
        if (!res.ok) throw new Error(`webhook responded ${res.status}`);

        await db
          .update(eventsOutbox)
          .set({ pushedAt: new Date(), lastError: null })
          .where(eq(eventsOutbox.id, row.id));
        sent++;
      } catch (err) {
        await db
          .update(eventsOutbox)
          .set({
            attempts: sql`${eventsOutbox.attempts} + 1`,
            lastError: err instanceof Error ? err.message : String(err),
          })
          .where(eq(eventsOutbox.id, row.id));
        failed++;
      }
    }

    return { sent, failed, skipped };
  } finally {
    publishing = false;
  }
}

// ── debounced kick — called right after an emit; coalesces bursts ────────────
let kickTimer: NodeJS.Timeout | null = null;

export function scheduleOutboxKick(delayMs = 1500): void {
  if (kickTimer) return;
  kickTimer = setTimeout(() => {
    kickTimer = null;
    void publishPending().catch((e) => console.warn("[outbox] kick failed:", e?.message ?? e));
  }, delayMs);
  kickTimer.unref?.();
}
