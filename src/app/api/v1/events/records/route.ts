import { z } from "zod";
import { desc, ilike, or, sql } from "drizzle-orm";
import { createHandler } from "@/server/api/factory";
import { db } from "@/server/db/client";
import { contacts, deals, meetings, organizations, tasks } from "@/server/db/schema";

const Query = z.object({
  entity: z.enum(["organization", "contact", "deal", "meeting", "task"]),
  q: z.string().trim().optional(),
});

/** Record picker for the Add-event dialog: id + human label per entity. */
export const GET = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  query: Query,
  handler: async (ctx) => {
    const q = ctx.query.q;
    const like = q ? `%${q}%` : null;
    switch (ctx.query.entity) {
      case "organization": {
        const rows = await db
          .select({ id: organizations.id, name: organizations.name, domain: organizations.domain })
          .from(organizations)
          .where(like ? or(ilike(organizations.name, like), ilike(organizations.domain, like)) : undefined)
          .orderBy(desc(organizations.createdAt))
          .limit(20);
        return rows.map((r) => ({ id: r.id, label: r.domain ? `${r.name} (${r.domain})` : r.name }));
      }
      case "contact": {
        const rows = await db
          .select({ id: contacts.id, first: contacts.firstName, last: contacts.lastName, email: contacts.email })
          .from(contacts)
          .where(like ? or(ilike(contacts.firstName, like), ilike(contacts.lastName, like), ilike(contacts.email, like)) : undefined)
          .orderBy(desc(contacts.createdAt))
          .limit(20);
        return rows.map((r) => ({ id: r.id, label: `${`${r.first} ${r.last}`.trim() || r.email}${r.email ? ` <${r.email}>` : ""}` }));
      }
      case "deal": {
        const rows = await db
          .select({ id: deals.id, name: deals.name, stage: deals.stage })
          .from(deals)
          .where(like ? ilike(deals.name, like) : undefined)
          .orderBy(desc(deals.createdAt))
          .limit(20);
        return rows.map((r) => ({ id: r.id, label: `${r.name} (${r.stage})` }));
      }
      case "meeting": {
        const rows = await db
          .select({ id: meetings.id, title: meetings.title, at: sql<string | null>`coalesce(${meetings.recordingStart}, ${meetings.scheduledStart})::text` })
          .from(meetings)
          .where(like ? ilike(meetings.title, like) : undefined)
          .orderBy(desc(meetings.createdAt))
          .limit(20);
        return rows.map((r) => ({ id: r.id, label: `${r.title}${r.at ? ` · ${r.at.slice(0, 10)}` : ""}` }));
      }
      case "task": {
        const rows = await db
          .select({ id: tasks.id, title: tasks.title })
          .from(tasks)
          .where(like ? ilike(tasks.title, like) : undefined)
          .orderBy(desc(tasks.createdAt))
          .limit(20);
        return rows.map((r) => ({ id: r.id, label: r.title }));
      }
    }
  },
});
