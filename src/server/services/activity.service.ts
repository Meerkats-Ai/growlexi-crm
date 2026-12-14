import { and, asc, desc, eq, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/server/db/client";
import { activities, contacts, deals, organizations, tasks, users } from "@/server/db/schema";
import { emitEvent } from "@/server/events/outbox";
import { AppError } from "@/server/api/errors";
import { actorId } from "@/server/auth/rbac";
import type { Principal } from "@/server/auth/types";
import type { ActivityCreate, TaskCreate, TaskListQuery, TaskUpdate } from "@/server/api/schemas";

/** Notes / logged calls & emails, and follow-up tasks. */
export const activityService = {
  async log(principal: Principal, input: z.infer<typeof ActivityCreate>, authorId?: string | null) {
    return db.transaction(async (tx) => {
      const [a] = await tx
        .insert(activities)
        .values({
          recordType: input.recordType,
          recordId: input.recordId,
          kind: input.kind,
          body: input.body,
          authorId: authorId ?? actorId(principal),
          occurredAt: input.occurredAt ?? new Date(),
        })
        .returning();
      await emitEvent(tx, "crm.activity.logged", { activityId: a.id, recordType: a.recordType, recordId: a.recordId, kind: a.kind, authorId: a.authorId });
      return a;
    });
  },

  forRecord: (recordType: "organization" | "contact" | "deal", recordId: string) =>
    db
      .select({ a: activities, authorName: users.name })
      .from(activities)
      .leftJoin(users, eq(users.id, activities.authorId))
      .where(and(eq(activities.recordType, recordType), eq(activities.recordId, recordId)))
      .orderBy(desc(activities.occurredAt))
      .limit(200),
};

export const taskService = {
  async list(principal: Principal, q: z.infer<typeof TaskListQuery>) {
    const conds: SQL[] = [];
    const today = new Date().toISOString().slice(0, 10);
    if (q.filter === "open") conds.push(isNull(tasks.doneAt));
    if (q.filter === "overdue") conds.push(isNull(tasks.doneAt), lt(tasks.dueDate, today));
    if (q.filter === "done") conds.push(isNotNull(tasks.doneAt));
    const ownerId = q.mine && principal.kind === "user" ? principal.user.id : q.ownerId;
    if (ownerId) conds.push(eq(tasks.ownerId, ownerId));
    const where = and(...conds);
    const rows = await db
      .select({
        task: tasks,
        ownerName: users.name,
        recordName: sql<string | null>`case ${tasks.recordType}
          when 'organization' then (select o.name from organizations o where o.id = ${tasks.recordId})
          when 'deal' then (select d.name from deals d where d.id = ${tasks.recordId})
          when 'contact' then (select trim(c.first_name || ' ' || c.last_name) from contacts c where c.id = ${tasks.recordId})
        end`,
      })
      .from(tasks)
      .leftJoin(users, eq(users.id, tasks.ownerId))
      .where(where)
      .orderBy(q.filter === "done" ? desc(tasks.doneAt) : asc(sql`coalesce(${tasks.dueDate}, '9999-12-31')`), desc(tasks.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(tasks).where(where);
    return { rows, total: count };
  },

  async create(principal: Principal, input: z.infer<typeof TaskCreate>, source = "manual") {
    if ((input.recordType && !input.recordId) || (!input.recordType && input.recordId)) {
      throw AppError.badRequest("recordType and recordId go together");
    }
    return db.transaction(async (tx) => {
      const [t] = await tx
        .insert(tasks)
        .values({
          title: input.title,
          recordType: input.recordType ?? null,
          recordId: input.recordId ?? null,
          meetingId: input.meetingId ?? null,
          dueDate: input.dueDate ?? null,
          ownerId: input.ownerId ?? actorId(principal),
          source,
        })
        .returning();
      await emitEvent(tx, "crm.task.created", { taskId: t.id, title: t.title, ownerId: t.ownerId, dueDate: t.dueDate, source, meetingId: t.meetingId });
      return t;
    });
  },

  async update(id: string, input: z.infer<typeof TaskUpdate>) {
    const patch: Partial<typeof tasks.$inferInsert> = {};
    if (input.done !== undefined) patch.doneAt = input.done ? new Date() : null;
    if (input.title !== undefined) patch.title = input.title;
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate;
    if (input.ownerId !== undefined) patch.ownerId = input.ownerId;
    const [t] = await db.update(tasks).set(patch).where(eq(tasks.id, id)).returning();
    if (!t) throw AppError.notFound("Task");
    return t;
  },

  forRecord: (recordType: "organization" | "contact" | "deal", recordId: string) =>
    db
      .select({ task: tasks, ownerName: users.name })
      .from(tasks)
      .leftJoin(users, eq(users.id, tasks.ownerId))
      .where(
        recordType === "organization"
          ? // an organization rolls up its deals' and contacts' tasks (same as its timeline)
            sql`(${tasks.recordType} = 'organization' and ${tasks.recordId} = ${recordId})
              or (${tasks.recordType} = 'deal' and ${tasks.recordId} in (select id from deals where organization_id = ${recordId}))
              or (${tasks.recordType} = 'contact' and ${tasks.recordId} in (select id from contacts where organization_id = ${recordId}))`
          : and(eq(tasks.recordType, recordType), eq(tasks.recordId, recordId)),
      )
      .orderBy(asc(sql`${tasks.doneAt} is not null`), asc(sql`coalesce(${tasks.dueDate}, '9999-12-31')`)),
};

/** Dashboard numbers. */
export async function dashboardStats(userId: string | null) {
  const today = new Date().toISOString().slice(0, 10);
  const [[orgs], [people], [openDeals], [myTasks], [overdue], [unmatched]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(organizations),
    db.select({ n: sql<number>`count(*)::int` }).from(contacts),
    db.select({ n: sql<number>`count(*)::int`, amount: sql<number>`coalesce(sum(${deals.amount}),0)::float` }).from(deals).where(sql`${deals.stage} not in ('won','lost')`),
    db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(isNull(tasks.doneAt), userId ? eq(tasks.ownerId, userId) : sql`true`)),
    db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(isNull(tasks.doneAt), lt(tasks.dueDate, today))),
    db.execute<{ n: number }>(sql`select count(distinct a.meeting_id)::int as n from meeting_attendees a where a.is_external and a.contact_id is null`).then((r) => [{ n: Number((r.rows?.[0] as { n: number } | undefined)?.n ?? 0) }]),
  ]);
  return {
    organizations: orgs.n,
    contacts: people.n,
    openDeals: openDeals.n,
    pipeline: openDeals.amount,
    myOpenTasks: myTasks.n,
    overdueTasks: overdue.n,
    meetingsWithUnmatched: unmatched.n,
  };
}
