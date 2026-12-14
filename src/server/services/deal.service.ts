import { and, asc, desc, eq, ilike, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/server/db/client";
import { contacts, deals, organizations, users, type Deal, type DealStage } from "@/server/db/schema";
import { emitEvent } from "@/server/events/outbox";
import { AppError } from "@/server/api/errors";
import { actorId } from "@/server/auth/rbac";
import type { Principal } from "@/server/auth/types";
import type { DealCreate, DealListQuery, DealStageChange, DealUpdate } from "@/server/api/schemas";

/** Default win probability per stage (used when a deal has none set). */
export const STAGE_PROBABILITY: Record<DealStage, number> = {
  discovery: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

const num = (v: string | null) => (v == null ? null : Number(v));

export const dealService = {
  async list(q: z.infer<typeof DealListQuery>) {
    const conds: SQL[] = [];
    if (q.q) conds.push(ilike(deals.name, `%${q.q}%`));
    if (q.stage) conds.push(eq(deals.stage, q.stage));
    if (q.organizationId) conds.push(eq(deals.organizationId, q.organizationId));
    if (q.ownerId) conds.push(eq(deals.ownerId, q.ownerId));
    const where = conds.length ? and(...conds) : undefined;
    const rows = await db
      .select({
        deal: deals,
        orgName: organizations.name,
        ownerName: users.name,
        contactFirst: contacts.firstName,
        contactLast: contacts.lastName,
        lastMeetingAt: sql<string | null>`(select max(coalesce(m.recording_start, m.scheduled_start)) from meetings m where m.deal_id = ${deals.id} and m.status = 'completed')`,
      })
      .from(deals)
      .leftJoin(organizations, eq(organizations.id, deals.organizationId))
      .leftJoin(users, eq(users.id, deals.ownerId))
      .leftJoin(contacts, eq(contacts.id, deals.primaryContactId))
      .where(where)
      .orderBy(desc(deals.updatedAt))
      .limit(q.view === "board" ? 500 : q.pageSize)
      .offset(q.view === "board" ? 0 : (q.page - 1) * q.pageSize);
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(deals).where(where);
    return { rows, total: count };
  },

  async byId(id: string): Promise<Deal> {
    const [row] = await db.select().from(deals).where(eq(deals.id, id)).limit(1);
    if (!row) throw AppError.notFound("Deal");
    return row;
  },

  async create(principal: Principal, input: z.input<typeof DealCreate>) {
    // Default the organization from the primary contact.
    let organizationId = input.organizationId ?? null;
    if (!organizationId && input.primaryContactId) {
      const [c] = await db.select({ org: contacts.organizationId }).from(contacts).where(eq(contacts.id, input.primaryContactId)).limit(1);
      organizationId = c?.org ?? null;
    }
    return db.transaction(async (tx) => {
      const stage = input.stage ?? "discovery";
      const [d] = await tx
        .insert(deals)
        .values({
          name: input.name,
          organizationId,
          primaryContactId: input.primaryContactId ?? null,
          stage,
          amount: input.amount != null ? String(input.amount) : null,
          currency: (input.currency ?? "USD").toUpperCase(),
          probability: input.probability == null ? null : Number(input.probability),
          expectedCloseDate: input.expectedCloseDate,
          description: input.description,
          tags: input.tags ?? [],
          ownerId: input.ownerId === undefined ? actorId(principal) : input.ownerId,
          closedAt: stage === "won" || stage === "lost" ? new Date() : null,
        })
        .returning();
      await emitEvent(tx, "crm.deal.created", {
        dealId: d.id,
        name: d.name,
        stage: d.stage,
        amount: num(d.amount),
        currency: d.currency,
        organizationId: d.organizationId,
        ownerId: d.ownerId,
      });
      return d;
    });
  },

  async update(id: string, input: z.infer<typeof DealUpdate>) {
    const before = await this.byId(id);
    const patch: Partial<typeof deals.$inferInsert> = { updatedAt: new Date() };
    for (const k of ["name", "organizationId", "primaryContactId", "probability", "expectedCloseDate", "description", "tags", "ownerId", "lostReason"] as const) {
      if (input[k] !== undefined) (patch as Record<string, unknown>)[k] = input[k];
    }
    if (input.amount !== undefined) patch.amount = String(input.amount);
    if (input.currency) patch.currency = input.currency.toUpperCase();
    if (input.stage && input.stage !== before.stage) return this.changeStage(id, { stage: input.stage, lostReason: input.lostReason }, patch);
    const [d] = await db.update(deals).set(patch).where(eq(deals.id, id)).returning();
    return d;
  },

  async changeStage(id: string, input: z.infer<typeof DealStageChange>, extra: Partial<typeof deals.$inferInsert> = {}) {
    const before = await this.byId(id);
    if (before.stage === input.stage && !Object.keys(extra).length) return before;
    if (input.stage === "lost" && !input.lostReason && !before.lostReason) {
      throw AppError.badRequest("A lost reason is required when marking a deal lost");
    }
    const closing = input.stage === "won" || input.stage === "lost";
    return db.transaction(async (tx) => {
      const [d] = await tx
        .update(deals)
        .set({
          ...extra,
          stage: input.stage,
          lostReason: input.stage === "lost" ? (input.lostReason ?? before.lostReason) : null,
          closedAt: closing ? (before.closedAt ?? new Date()) : null,
          updatedAt: new Date(),
        })
        .where(eq(deals.id, id))
        .returning();
      if (before.stage !== input.stage) {
        await emitEvent(tx, "crm.deal.stage_changed", {
          dealId: id,
          from: before.stage,
          to: input.stage,
          amount: num(d.amount),
          lostReason: d.lostReason,
          ownerId: d.ownerId,
        });
      }
      return d;
    });
  },

  async remove(id: string) {
    await this.byId(id);
    await db.delete(deals).where(eq(deals.id, id));
    return { id };
  },

  options: () => db.select({ id: deals.id, name: deals.name, organizationId: deals.organizationId, stage: deals.stage }).from(deals).orderBy(asc(deals.name)),

  /** Pipeline totals for the dashboard. */
  async pipelineSummary() {
    return db
      .select({
        stage: deals.stage,
        count: sql<number>`count(*)::int`,
        amount: sql<number>`coalesce(sum(${deals.amount}),0)::float`,
        weighted: sql<number>`coalesce(sum(${deals.amount} * coalesce(${deals.probability}, case ${deals.stage}
          when 'discovery' then 10 when 'qualified' then 25 when 'proposal' then 50 when 'negotiation' then 75 when 'won' then 100 else 0 end) / 100.0),0)::float`,
      })
      .from(deals)
      .groupBy(deals.stage);
  },
};
