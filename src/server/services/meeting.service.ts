import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { db, type Db, type Tx } from "@/server/db/client";
import {
  contacts,
  deals,
  meetingAttendees,
  meetings,
  organizations,
  tasks,
  users,
  type ActionItem,
  type Meeting,
  type TranscriptLine,
  type User,
} from "@/server/db/schema";
import { emitEvent } from "@/server/events/outbox";
import { AppError } from "@/server/api/errors";
import type { Principal } from "@/server/auth/types";
import type { AttendeeLink, MeetingIngestInput, MeetingListQuery, MeetingUpdate } from "@/server/api/schemas";
import { emailDomain, fullName, isFreeMail, normEmail, splitName } from "@/lib/email";
import { contactService } from "./contact.service";
import { organizationService } from "./organization.service";
import { crmSettings } from "./crm-settings.service";

/**
 * MEETINGS — Fathom recordings and Google Calendar events, pushed in by
 * Meerkats automations (POST /api/v1/external/meetings), matched to CRM
 * contacts by attendee email.
 *
 * One row per real-world meeting. Lookup order on ingest:
 *   1. (source, external_id)               — same provider object again
 *   2. calendar_event_id                   — Fathom recording ⇄ its calendar event
 *   3. same start (±10 min) + shared external attendee — Fathom arriving
 *      after the calendar sync without an event id
 * A Fathom recording that lands on a calendar row upgrades it in place
 * (source → fathom, keeps calendar_event_id).
 */

type IngestResult = {
  meetingId: string;
  created: boolean;
  matchedContactIds: string[];
  createdContactIds: string[];
  unmatchedEmails: string[];
  organizationId: string | null;
  dealId: string | null;
  tasksCreated: number;
};

const iso = (s: string | null | undefined) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

function orgNameFromDomain(domain: string): string {
  const label = domain.split(".")[0] ?? domain;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

async function internalContext(tx: Db | Tx) {
  const s = await crmSettings();
  const team = await tx.select().from(users).where(eq(users.active, true));
  const byEmail = new Map<string, User>(team.map((u) => [u.email.toLowerCase(), u]));
  const domains = new Set<string>(s.internalDomains);
  for (const u of team) {
    const d = emailDomain(u.email);
    if (d && !isFreeMail(d)) domains.add(d);
  }
  return { settings: s, usersByEmail: byEmail, internalDomains: domains };
}

async function findExisting(tx: Db | Tx, source: Meeting["source"], externalId: string | null, calendarEventId: string | null, start: Date | null, externalEmails: string[]) {
  if (externalId) {
    const [m] = await tx.select().from(meetings).where(and(eq(meetings.source, source), eq(meetings.externalId, externalId))).limit(1);
    if (m) return m;
  }
  if (calendarEventId) {
    const [m] = await tx.select().from(meetings).where(eq(meetings.calendarEventId, calendarEventId)).limit(1);
    if (m) return m;
  }
  if (start && externalEmails.length) {
    const lo = new Date(start.getTime() - 10 * 60_000);
    const hi = new Date(start.getTime() + 10 * 60_000);
    const [m] = await tx
      .select({ m: meetings })
      .from(meetings)
      .innerJoin(meetingAttendees, eq(meetingAttendees.meetingId, meetings.id))
      .where(and(gte(meetings.scheduledStart, lo), lte(meetings.scheduledStart, hi), inArray(meetingAttendees.email, externalEmails), ne(meetings.source, source)))
      .limit(1);
    if (m) return m.m;
  }
  return null;
}

/** Recompute contacts.last_met_at / next_meeting_at for the given contacts. */
async function refreshContactMeetingDates(tx: Db | Tx, contactIds: string[]) {
  if (!contactIds.length) return;
  await tx.execute(sql`
    update contacts c set
      last_met_at = (
        select max(coalesce(m.recording_start, m.scheduled_start)) from meetings m
        join meeting_attendees a on a.meeting_id = m.id
        where a.contact_id = c.id and m.status = 'completed'),
      next_meeting_at = (
        select min(m.scheduled_start) from meetings m
        join meeting_attendees a on a.meeting_id = m.id
        where a.contact_id = c.id and m.status = 'scheduled' and m.scheduled_start > now())
    where c.id in (${sql.join(contactIds.map((id) => sql`${id}::uuid`), sql`, `)})`);
}

export const meetingService = {
  async ingest(principal: Principal, input: MeetingIngestInput): Promise<IngestResult> {
    const source = input.provider;
    const externalId =
      source === "fathom"
        ? input.recording_id != null
          ? String(input.recording_id)
          : null
        : source === "google_calendar"
          ? (input.calendar_event_id ?? null)
          : null;
    if (source !== "manual" && !externalId) {
      throw AppError.badRequest(source === "fathom" ? "recording_id is required for Fathom meetings" : "calendar_event_id is required for calendar events");
    }

    return db.transaction(async (tx) => {
      const ctx = await internalContext(tx);
      const hostEmail = normEmail(input.recorded_by?.email ?? input.organizer_email);

      // ── attendees ─────────────────────────────────────────────────────────
      const seen = new Map<string, { email: string; name: string | null; isExternal: boolean; userId: string | null }>();
      const addAttendee = (emailRaw: string | null | undefined, name: string | null | undefined, flaggedExternal?: boolean | null) => {
        const email = normEmail(emailRaw);
        if (!email || seen.has(email)) return;
        const user = ctx.usersByEmail.get(email) ?? null;
        const d = emailDomain(email);
        const internal = !!user || (d ? ctx.internalDomains.has(d) : false) || flaggedExternal === false;
        seen.set(email, { email, name: name ?? null, isExternal: !internal, userId: user?.id ?? null });
      };
      for (const inv of input.calendar_invitees ?? []) addAttendee(inv.email, inv.name, inv.is_external);
      if (hostEmail) addAttendee(hostEmail, input.recorded_by?.name ?? null, false);
      const attendees = [...seen.values()];
      const externalEmails = attendees.filter((a) => a.isExternal).map((a) => a.email);

      // ── contact matching (+ optional auto-create) ─────────────────────────
      const contactByEmail = new Map<string, string>();
      const createdContactIds: string[] = [];
      for (const a of attendees.filter((x) => x.isExternal)) {
        const c = await contactService.byEmail(tx, a.email);
        if (c) {
          contactByEmail.set(a.email, c.id);
          continue;
        }
        if (!ctx.settings.autoCreateContacts) continue;
        const domain = emailDomain(a.email);
        // Personal addresses (gmail, outlook…) are usually an existing contact's
        // alias: flag them for a human to link instead of creating a duplicate.
        if (!domain || isFreeMail(domain)) continue;
        let organizationId: string | null = null;
        {
          const org = await organizationService.byDomain(tx, domain);
          if (org) organizationId = org.id;
          else if (ctx.settings.autoCreateOrgs) {
            organizationId = (
              await organizationService.create(principal, { name: orgNameFromDomain(domain), domain, source: source === "manual" ? "meeting" : source, ownerId: null }, tx)
            ).id;
          }
        }
        const created = await contactService.create(
          principal,
          { ...splitName(a.name, a.email), email: a.email, organizationId, source: source === "manual" ? "meeting" : source, ownerId: null },
          tx,
        );
        contactByEmail.set(a.email, created.id);
        createdContactIds.push(created.id);
      }
      const matchedContactIds = [...new Set(contactByEmail.values())];
      const unmatchedEmails = externalEmails.filter((e) => !contactByEmail.has(e));

      // ── organization = most common org among matched contacts ─────────────
      let organizationId: string | null = null;
      if (matchedContactIds.length) {
        const orgRows = await tx
          .select({ org: contacts.organizationId, n: sql<number>`count(*)::int` })
          .from(contacts)
          .where(and(inArray(contacts.id, matchedContactIds), sql`${contacts.organizationId} is not null`))
          .groupBy(contacts.organizationId)
          .orderBy(desc(sql`count(*)`));
        organizationId = orgRows[0]?.org ?? null;
      }

      // ── upsert the meeting row ────────────────────────────────────────────
      const start = iso(input.scheduled_start_time) ?? iso(input.recording_start_time);
      const end = iso(input.scheduled_end_time) ?? iso(input.recording_end_time);
      const existing = await findExisting(tx, source, externalId, input.calendar_event_id ?? null, start, externalEmails);

      const transcript: TranscriptLine[] | undefined = input.transcript?.map((t) => ({
        speaker: t.speaker?.display_name ?? "Speaker",
        email: normEmail(t.speaker?.matched_calendar_invitee_email),
        text: t.text,
        timestamp: t.timestamp ?? "",
      }));
      const actionItems: ActionItem[] | undefined = input.action_items?.map((a) => ({
        description: a.description,
        assigneeEmail: normEmail(a.assignee?.email),
        assigneeName: a.assignee?.name ?? null,
        completed: a.completed ?? false,
        playbackUrl: a.recording_playback_url ?? null,
      }));
      const recorded = source === "fathom";
      const status: Meeting["status"] =
        input.status ?? (recorded ? "completed" : end && end.getTime() < Date.now() ? "completed" : "scheduled");
      const title = input.meeting_title || input.title || existing?.title || "Untitled meeting";

      const values = {
        title,
        status,
        scheduledStart: start ?? existing?.scheduledStart ?? null,
        scheduledEnd: end ?? existing?.scheduledEnd ?? null,
        joinUrl: input.meeting_url ?? existing?.joinUrl ?? null,
        hostEmail: hostEmail ?? existing?.hostEmail ?? null,
        ownerId: (hostEmail ? ctx.usersByEmail.get(hostEmail)?.id : undefined) ?? existing?.ownerId ?? null,
        isExternal: externalEmails.length > 0,
        organizationId: existing?.organizationId ?? organizationId,
        updatedAt: new Date(),
        ...(recorded
          ? {
              source: "fathom" as const,
              externalId,
              recordingStart: iso(input.recording_start_time),
              recordingEnd: iso(input.recording_end_time),
              recordingUrl: input.url ?? null,
              shareUrl: input.share_url ?? null,
              summaryMd: input.default_summary?.markdown_formatted ?? existing?.summaryMd ?? null,
              transcript: transcript ?? existing?.transcript ?? null,
              actionItems: actionItems ?? existing?.actionItems ?? null,
              raw: input as Record<string, unknown>,
            }
          : {}),
        calendarEventId: input.calendar_event_id ?? existing?.calendarEventId ?? null,
      };

      let meeting: Meeting;
      // A calendar re-sync must never downgrade a recorded meeting.
      if (existing && existing.source === "fathom" && !recorded) {
        [meeting] = await tx
          .update(meetings)
          .set({ title: existing.title, scheduledStart: values.scheduledStart, scheduledEnd: values.scheduledEnd, joinUrl: values.joinUrl, calendarEventId: values.calendarEventId, updatedAt: new Date() })
          .where(eq(meetings.id, existing.id))
          .returning();
      } else if (existing) {
        [meeting] = await tx.update(meetings).set(values).where(eq(meetings.id, existing.id)).returning();
      } else {
        [meeting] = await tx
          .insert(meetings)
          .values({ ...values, source, externalId, raw: input as Record<string, unknown> })
          .returning();
      }

      // ── deal: auto-link when the org has exactly one open deal ────────────
      let dealId = meeting.dealId;
      if (!dealId && meeting.organizationId) {
        const open = await tx
          .select({ id: deals.id })
          .from(deals)
          .where(and(eq(deals.organizationId, meeting.organizationId), sql`${deals.stage} not in ('won','lost')`))
          .limit(2);
        if (open.length === 1) {
          dealId = open[0].id;
          await tx.update(meetings).set({ dealId }).where(eq(meetings.id, meeting.id));
        }
      }

      // ── attendees: replace (keep manual contact links) ────────────────────
      const prior = await tx.select().from(meetingAttendees).where(eq(meetingAttendees.meetingId, meeting.id));
      const priorLinks = new Map(prior.filter((p) => p.contactId).map((p) => [p.email, p.contactId!]));
      const mergedAttendees = new Map(prior.map((p) => [p.email, { email: p.email, name: p.name, isExternal: p.isExternal, userId: p.userId }]));
      for (const a of attendees) mergedAttendees.set(a.email, a);
      await tx.delete(meetingAttendees).where(eq(meetingAttendees.meetingId, meeting.id));
      if (mergedAttendees.size) {
        await tx.insert(meetingAttendees).values(
          [...mergedAttendees.values()].map((a) => ({
            meetingId: meeting.id,
            email: a.email,
            name: a.name,
            isExternal: a.isExternal,
            userId: a.userId,
            contactId: contactByEmail.get(a.email) ?? priorLinks.get(a.email) ?? null,
          })),
        );
      }
      const allContactIds = [...new Set([...matchedContactIds, ...priorLinks.values()])];
      await refreshContactMeetingDates(tx, allContactIds);

      // ── Fathom action items → tasks (deduped per meeting by title) ────────
      let tasksCreated = 0;
      if (recorded && ctx.settings.fathomActionItemsToTasks && actionItems?.length) {
        const existingTitles = new Set(
          (await tx.select({ title: tasks.title }).from(tasks).where(eq(tasks.meetingId, meeting.id))).map((t) => t.title),
        );
        const record = dealId
          ? { recordType: "deal" as const, recordId: dealId }
          : meeting.organizationId
            ? { recordType: "organization" as const, recordId: meeting.organizationId }
            : allContactIds[0]
              ? { recordType: "contact" as const, recordId: allContactIds[0] }
              : { recordType: null, recordId: null };
        for (const item of actionItems) {
          if (existingTitles.has(item.description)) continue;
          const ownerId = (item.assigneeEmail ? ctx.usersByEmail.get(item.assigneeEmail)?.id : undefined) ?? meeting.ownerId ?? null;
          const [t] = await tx
            .insert(tasks)
            .values({
              title: item.description,
              meetingId: meeting.id,
              ownerId,
              source: "fathom",
              doneAt: item.completed ? new Date() : null,
              ...record,
            })
            .returning();
          tasksCreated++;
          await emitEvent(tx, "crm.task.created", { taskId: t.id, title: t.title, ownerId: t.ownerId, dueDate: t.dueDate, source: "fathom", meetingId: meeting.id });
        }
      }

      // ── events ────────────────────────────────────────────────────────────
      if (recorded) {
        await emitEvent(tx, "crm.meeting.ingested", {
          meetingId: meeting.id,
          source: "fathom",
          title: meeting.title,
          hostEmail: meeting.hostEmail,
          organizationId: meeting.organizationId,
          dealId,
          contactIds: allContactIds,
          unmatchedEmails,
          hasSummary: !!meeting.summaryMd,
          actionItemCount: actionItems?.length ?? 0,
        });
      } else if (!existing && meeting.status === "scheduled" && meeting.isExternal) {
        await emitEvent(tx, "crm.meeting.scheduled", {
          meetingId: meeting.id,
          title: meeting.title,
          scheduledStart: meeting.scheduledStart?.toISOString() ?? null,
          hostEmail: meeting.hostEmail,
          organizationId: meeting.organizationId,
          contactIds: allContactIds,
          externalEmails,
        });
      }
      if (unmatchedEmails.length) {
        await emitEvent(tx, "crm.meeting.unmatched_attendees", { meetingId: meeting.id, emails: unmatchedEmails });
      }

      return {
        meetingId: meeting.id,
        created: !existing,
        matchedContactIds: allContactIds,
        createdContactIds,
        unmatchedEmails,
        organizationId: meeting.organizationId,
        dealId,
        tasksCreated,
      };
    });
  },

  async list(q: z.infer<typeof MeetingListQuery>) {
    const conds: SQL[] = [];
    const now = new Date();
    if (q.when === "upcoming") conds.push(gte(meetings.scheduledStart, now), ne(meetings.status, "cancelled"));
    if (q.when === "past") conds.push(or(eq(meetings.status, "completed"), lte(meetings.scheduledStart, now))!);
    if (q.source) conds.push(eq(meetings.source, q.source));
    if (q.ownerId) conds.push(eq(meetings.ownerId, q.ownerId));
    if (q.q) conds.push(or(ilike(meetings.title, `%${q.q}%`), ilike(organizations.name, `%${q.q}%`))!);
    if (q.unmatched)
      conds.push(
        sql`exists (select 1 from meeting_attendees a where a.meeting_id = ${meetings.id} and a.is_external and a.contact_id is null)`,
      );
    const where = conds.length ? and(...conds) : undefined;
    const rows = await db
      .select({
        meeting: {
          id: meetings.id,
          title: meetings.title,
          source: meetings.source,
          status: meetings.status,
          scheduledStart: meetings.scheduledStart,
          recordingStart: meetings.recordingStart,
          hostEmail: meetings.hostEmail,
          organizationId: meetings.organizationId,
          dealId: meetings.dealId,
          hasSummary: sql<boolean>`${meetings.summaryMd} is not null`,
          recordingUrl: meetings.recordingUrl,
          joinUrl: meetings.joinUrl,
        },
        orgName: organizations.name,
        ownerName: users.name,
        externalCount: sql<number>`(select count(*)::int from meeting_attendees a where a.meeting_id = ${meetings.id} and a.is_external)`,
        unmatchedCount: sql<number>`(select count(*)::int from meeting_attendees a where a.meeting_id = ${meetings.id} and a.is_external and a.contact_id is null)`,
      })
      .from(meetings)
      .leftJoin(organizations, eq(organizations.id, meetings.organizationId))
      .leftJoin(users, eq(users.id, meetings.ownerId))
      .where(where)
      .orderBy(q.when === "upcoming" ? asc(meetings.scheduledStart) : desc(sql`coalesce(${meetings.recordingStart}, ${meetings.scheduledStart})`))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(meetings)
      .leftJoin(organizations, eq(organizations.id, meetings.organizationId))
      .where(where);
    return { rows, total: count };
  },

  async byId(id: string) {
    const [m] = await db.select().from(meetings).where(eq(meetings.id, id)).limit(1);
    if (!m) throw AppError.notFound("Meeting");
    const attendees = await db
      .select({ a: meetingAttendees, firstName: contacts.firstName, lastName: contacts.lastName, userName: users.name })
      .from(meetingAttendees)
      .leftJoin(contacts, eq(contacts.id, meetingAttendees.contactId))
      .leftJoin(users, eq(users.id, meetingAttendees.userId))
      .where(eq(meetingAttendees.meetingId, id))
      .orderBy(desc(meetingAttendees.isExternal), asc(meetingAttendees.email));
    const org = m.organizationId ? (await db.select().from(organizations).where(eq(organizations.id, m.organizationId)).limit(1))[0] ?? null : null;
    const deal = m.dealId ? (await db.select().from(deals).where(eq(deals.id, m.dealId)).limit(1))[0] ?? null : null;
    const meetingTasks = await db.select().from(tasks).where(eq(tasks.meetingId, id)).orderBy(asc(tasks.createdAt));
    return { meeting: m, attendees, organization: org, deal, tasks: meetingTasks };
  },

  async update(id: string, input: z.infer<typeof MeetingUpdate>) {
    const patch: Partial<typeof meetings.$inferInsert> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.organizationId !== undefined) patch.organizationId = input.organizationId;
    if (input.dealId !== undefined) {
      patch.dealId = input.dealId;
      if (input.dealId && input.organizationId === undefined) {
        const [d] = await db.select({ org: deals.organizationId }).from(deals).where(eq(deals.id, input.dealId)).limit(1);
        if (d?.org) patch.organizationId = d.org;
      }
    }
    const [m] = await db.update(meetings).set(patch).where(eq(meetings.id, id)).returning();
    if (!m) throw AppError.notFound("Meeting");
    return m;
  },

  /** Link an attendee to an existing contact, or create a contact from them. */
  async linkAttendee(principal: Principal, meetingId: string, input: z.infer<typeof AttendeeLink>) {
    const email = normEmail(input.email)!;
    return db.transaction(async (tx) => {
      const [a] = await tx
        .select()
        .from(meetingAttendees)
        .where(and(eq(meetingAttendees.meetingId, meetingId), eq(meetingAttendees.email, email)))
        .limit(1);
      if (!a) throw AppError.notFound("Attendee");
      let contactId = input.contactId ?? null;
      if (contactId) {
        // Remember the alias so future meetings match automatically.
        const [c] = await tx.select().from(contacts).where(eq(contacts.id, contactId)).limit(1);
        if (!c) throw AppError.notFound("Contact");
        if (c.email !== email && !c.otherEmails.includes(email)) {
          await tx.update(contacts).set({ otherEmails: [...c.otherEmails, email], updatedAt: new Date() }).where(eq(contacts.id, c.id));
        }
      } else {
        const name = splitName(a.name, email);
        const created = await contactService.create(
          principal,
          { firstName: input.create?.firstName || name.firstName, lastName: input.create?.lastName || name.lastName, email, organizationId: input.create?.organizationId, source: "meeting" },
          tx,
        );
        contactId = created.id;
      }
      // Link this attendee email on every meeting it appears in.
      await tx.update(meetingAttendees).set({ contactId }).where(and(eq(meetingAttendees.email, email), isNull(meetingAttendees.contactId)));
      await refreshContactMeetingDates(tx, [contactId]);
      // Fill the meeting's org if still empty.
      const [m] = await tx.select().from(meetings).where(eq(meetings.id, meetingId)).limit(1);
      if (m && !m.organizationId) {
        const [c] = await tx.select({ org: contacts.organizationId }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
        if (c?.org) await tx.update(meetings).set({ organizationId: c.org }).where(eq(meetings.id, meetingId));
      }
      return { contactId };
    });
  },

  /** Meetings for a record's timeline (org → its meetings; contact → attended; deal → linked). */
  async forRecord(recordType: "organization" | "contact" | "deal", recordId: string) {
    const base = db
      .select({
        id: meetings.id,
        title: meetings.title,
        source: meetings.source,
        status: meetings.status,
        scheduledStart: meetings.scheduledStart,
        recordingStart: meetings.recordingStart,
        summaryMd: meetings.summaryMd,
        recordingUrl: meetings.recordingUrl,
        hostEmail: meetings.hostEmail,
      })
      .from(meetings);
    const where =
      recordType === "organization"
        ? eq(meetings.organizationId, recordId)
        : recordType === "deal"
          ? eq(meetings.dealId, recordId)
          : sql`exists (select 1 from meeting_attendees a where a.meeting_id = ${meetings.id} and a.contact_id = ${recordId})`;
    return base.where(where).orderBy(desc(sql`coalesce(${meetings.recordingStart}, ${meetings.scheduledStart})`)).limit(100);
  },

  /** Upcoming external meetings inside a window — Meerkats reminder automation pulls this. */
  async upcoming(withinMinutes: number, unreminded: boolean) {
    const now = new Date();
    const until = new Date(now.getTime() + withinMinutes * 60_000);
    const conds: SQL[] = [gte(meetings.scheduledStart, now), lte(meetings.scheduledStart, until), eq(meetings.status, "scheduled"), eq(meetings.isExternal, true)];
    if (unreminded) conds.push(isNull(meetings.reminderSentAt));
    const rows = await db
      .select({ m: meetings, orgName: organizations.name, ownerEmail: users.email, ownerName: users.name })
      .from(meetings)
      .leftJoin(organizations, eq(organizations.id, meetings.organizationId))
      .leftJoin(users, eq(users.id, meetings.ownerId))
      .where(and(...conds))
      .orderBy(asc(meetings.scheduledStart));
    return Promise.all(rows.map(async (r) => ({ ...(await this.context(r.m.id)), ownerEmail: r.ownerEmail, ownerName: r.ownerName })));
  },

  async markReminded(id: string) {
    const [m] = await db.update(meetings).set({ reminderSentAt: new Date() }).where(eq(meetings.id, id)).returning({ id: meetings.id });
    if (!m) throw AppError.notFound("Meeting");
    return m;
  },

  /**
   * Prep context for a meeting — attendees with their CRM records, the org,
   * open deals, and the last 3 recorded meetings' summaries + open tasks.
   * This is what a Meerkats automation feeds the LLM for a pre-meeting brief.
   */
  async context(id: string) {
    const { meeting, attendees, organization, deal } = await this.byId(id);
    const contactIds = attendees.map((a) => a.a.contactId).filter((x): x is string => !!x);
    const people = contactIds.length ? await db.select().from(contacts).where(inArray(contacts.id, contactIds)) : [];
    const openDeals = meeting.organizationId
      ? await db.select().from(deals).where(and(eq(deals.organizationId, meeting.organizationId), sql`${deals.stage} not in ('won','lost')`))
      : [];
    const history = meeting.organizationId
      ? await db
          .select({ id: meetings.id, title: meetings.title, at: meetings.recordingStart, summaryMd: meetings.summaryMd })
          .from(meetings)
          .where(and(eq(meetings.organizationId, meeting.organizationId), eq(meetings.status, "completed"), ne(meetings.id, id)))
          .orderBy(desc(meetings.recordingStart))
          .limit(3)
      : [];
    const openTasks = meeting.organizationId
      ? await db
          .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
          .from(tasks)
          .where(and(isNull(tasks.doneAt), or(eq(tasks.recordId, meeting.organizationId), deal ? eq(tasks.recordId, deal.id) : sql`false`)!))
          .limit(20)
      : [];
    const { transcript: _t, raw: _r, ...meetingLite } = meeting;
    void _t;
    void _r;
    return {
      meeting: meetingLite,
      organization,
      deal,
      openDeals,
      attendees: attendees.map((a) => ({
        email: a.a.email,
        name: a.a.name ?? (a.firstName ? fullName({ firstName: a.firstName, lastName: a.lastName ?? "" }) : null),
        isExternal: a.a.isExternal,
        contact: people.find((p) => p.id === a.a.contactId) ?? null,
      })),
      recentMeetings: history,
      openTasks,
    };
  },
};
