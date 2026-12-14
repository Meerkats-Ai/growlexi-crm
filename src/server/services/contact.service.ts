import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { db, type Db, type Tx } from "@/server/db/client";
import { contacts, organizations, type Contact } from "@/server/db/schema";
import { emitEvent } from "@/server/events/outbox";
import { AppError } from "@/server/api/errors";
import { actorId } from "@/server/auth/rbac";
import type { Principal } from "@/server/auth/types";
import type { ContactCreate, ContactListQuery, ContactUpdate } from "@/server/api/schemas";
import { emailDomain, fullName, isFreeMail, normEmail } from "@/lib/email";
import { organizationService } from "./organization.service";

type CreateInput = z.input<typeof ContactCreate>;

export const contactService = {
  async list(q: z.infer<typeof ContactListQuery>) {
    const conds: SQL[] = [];
    if (q.q) {
      const like = `%${q.q}%`;
      conds.push(or(ilike(contacts.firstName, like), ilike(contacts.lastName, like), ilike(contacts.email, like), ilike(organizations.name, like))!);
    }
    if (q.status) conds.push(eq(contacts.status, q.status));
    if (q.organizationId) conds.push(eq(contacts.organizationId, q.organizationId));
    if (q.ownerId) conds.push(eq(contacts.ownerId, q.ownerId));
    const where = conds.length ? and(...conds) : undefined;
    const rows = await db
      .select({ contact: contacts, orgName: organizations.name })
      .from(contacts)
      .leftJoin(organizations, eq(organizations.id, contacts.organizationId))
      .where(where)
      .orderBy(desc(sql`coalesce(${contacts.lastMetAt}, ${contacts.createdAt})`))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .leftJoin(organizations, eq(organizations.id, contacts.organizationId))
      .where(where);
    return { rows, total: count };
  },

  async byId(id: string): Promise<Contact> {
    const [row] = await db.select().from(contacts).where(eq(contacts.id, id)).limit(1);
    if (!row) throw AppError.notFound("Contact");
    return row;
  },

  /** THE match: primary email or any alias, case-insensitive. */
  async byEmail(tx: Db | Tx, email: string): Promise<Contact | null> {
    const e = normEmail(email);
    if (!e) return null;
    const [row] = await tx
      .select()
      .from(contacts)
      .where(or(eq(contacts.email, e), sql`${e} = any(${contacts.otherEmails})`))
      .limit(1);
    return row ?? null;
  },

  async create(principal: Principal, input: CreateInput, tx?: Db | Tx): Promise<Contact> {
    const email = normEmail(input.email);
    const run = async (t: Db | Tx) => {
      if (email) {
        const existing = await this.byEmail(t, email);
        if (existing) throw AppError.conflict(`A contact with ${email} already exists`, { id: existing.id });
      }
      // Attach to the organization owning the email domain when none is given.
      let organizationId = input.organizationId ?? null;
      if (organizationId === null && input.organizationId === undefined && email) {
        const d = emailDomain(email);
        if (d && !isFreeMail(d)) organizationId = (await organizationService.byDomain(t, d))?.id ?? null;
      }
      const [c] = await t
        .insert(contacts)
        .values({
          firstName: input.firstName ?? "",
          lastName: input.lastName ?? "",
          email,
          otherEmails: (input.otherEmails ?? []).map((x) => x.toLowerCase()).filter((x) => x !== email),
          organizationId,
          title: input.title,
          phone: input.phone,
          linkedinUrl: input.linkedinUrl,
          status: input.status ?? "lead",
          source: input.source,
          tags: input.tags ?? [],
          ownerId: input.ownerId === undefined ? actorId(principal) : input.ownerId,
        })
        .returning();
      await emitEvent(t, "crm.contact.created", {
        contactId: c.id,
        email: c.email,
        name: fullName(c),
        organizationId: c.organizationId,
        source: c.source,
        ownerId: c.ownerId,
      });
      return c;
    };
    return tx ? run(tx) : db.transaction(run);
  },

  async update(id: string, input: z.infer<typeof ContactUpdate>) {
    const before = await this.byId(id);
    const patch: Partial<typeof contacts.$inferInsert> = { updatedAt: new Date() };
    for (const k of ["firstName", "lastName", "organizationId", "title", "phone", "linkedinUrl", "status", "source", "tags", "ownerId"] as const) {
      if (input[k] !== undefined) (patch as Record<string, unknown>)[k] = input[k];
    }
    if (input.email !== undefined) {
      const e = normEmail(input.email);
      if (e && e !== before.email) {
        const clash = await this.byEmail(db, e);
        if (clash && clash.id !== id) throw AppError.conflict(`${e} already belongs to ${fullName(clash)}`);
      }
      patch.email = e;
    }
    if (input.otherEmails !== undefined) patch.otherEmails = input.otherEmails.map((x) => x.toLowerCase());
    const [c] = await db.update(contacts).set(patch).where(eq(contacts.id, id)).returning();
    return c;
  },

  async remove(id: string) {
    await this.byId(id);
    await db.delete(contacts).where(eq(contacts.id, id));
    return { id };
  },

  options: () =>
    db
      .select({ id: contacts.id, firstName: contacts.firstName, lastName: contacts.lastName, email: contacts.email, organizationId: contacts.organizationId })
      .from(contacts)
      .orderBy(asc(contacts.firstName)),
};
