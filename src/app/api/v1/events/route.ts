import { z } from "zod";
import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { createHandler } from "@/server/api/factory";
import { db } from "@/server/db/client";
import { eventsOutbox } from "@/server/db/schema";
import { EVENT_KEYS, type CrmEventKey } from "@/server/events/catalog";
import { emitCustomEvent } from "@/server/events/outbox";
import { publishPending } from "@/server/events/publisher";
import {
  createCustomEvent,
  isKnownEvent,
  listDefinitions,
  webhookSettingsView,
} from "@/server/services/event-definitions.service";

const Query = z.object({
  key: z.string().optional(),
  status: z.enum(["pending", "pushed", "failed"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

/** Application event log (outbox) + the catalog (trigger vocabulary). */
export const GET = createHandler({
  auth: "session",
  query: Query,
  handler: async (ctx) => {
    const conds: SQL[] = [];
    if (ctx.query.key) conds.push(eq(eventsOutbox.eventKey, ctx.query.key));
    if (ctx.query.status === "pending") conds.push(isNull(eventsOutbox.pushedAt), sql`${eventsOutbox.attempts} < 10`);
    if (ctx.query.status === "pushed") conds.push(sql`${eventsOutbox.pushedAt} IS NOT NULL`);
    if (ctx.query.status === "failed") conds.push(isNull(eventsOutbox.pushedAt), sql`${eventsOutbox.attempts} >= 10`);
    const where = conds.length ? and(...conds) : undefined;

    const rows = await db
      .select()
      .from(eventsOutbox)
      .where(where)
      .orderBy(desc(eventsOutbox.id))
      .limit(ctx.query.pageSize)
      .offset((ctx.query.page - 1) * ctx.query.pageSize);
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(eventsOutbox).where(where);

    return {
      rows,
      total: count,
      catalog: await listDefinitions(),
      webhook: await webhookSettingsView(),
    };
  },
});

const EmitBody = z.object({
  eventKey: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

/**
 * Admin/channel-lead MANUAL "Add event": compose entity.action + pick the
 * record. The payload carries only the record reference — the PUBLISHER
 * attaches the full current record + change log at delivery time, so there
 * is nothing for the admin to hand-write. Unknown combinations are
 * AUTO-DEFINED (custom, toggle on). Manual emits skip the catalog schema
 * (that gate is for the real service producers); delivery runs INLINE so
 * the dialog shows the outcome immediately.
 */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: EmitBody,
  audit: "event.emit",
  handler: async (ctx) => {
    const key = ctx.body.eventKey;
    const isCatalog = EVENT_KEYS.includes(key as CrmEventKey);
    if (!isCatalog && !(await isKnownEvent(key))) {
      await createCustomEvent(
        key,
        "",
        ctx.principal.kind === "user" ? ctx.principal.user.id : null,
      );
    }
    await db.transaction(async (tx) => {
      await emitCustomEvent(tx, key, { ...ctx.body.payload, _manual: true });
    });
    const result = await publishPending(); // inline so the UI shows the outcome
    return { emitted: key, delivery: result };
  },
});
