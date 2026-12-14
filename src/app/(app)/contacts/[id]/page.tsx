import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { AppError } from "@/server/api/errors";
import { db } from "@/server/db/client";
import { deals, organizations } from "@/server/db/schema";
import { contactService } from "@/server/services/contact.service";
import { taskService } from "@/server/services/activity.service";
import { buildRecordFeed } from "@/server/services/record-feed.service";
import { options } from "@/server/services/options.service";
import { usersRepo } from "@/server/repositories/core.repo";
import { fullName } from "@/lib/email";
import { RecordHeader, FieldCard, DetailRow } from "@/components/record/record-parts";
import { ActivityFeed } from "@/components/record/activity-feed";
import { TagEditor } from "@/components/record/tag-editor";
import { ContactDialog, DealDialog, InlineEnumSelect, LogActivityForm } from "@/components/crm/forms";
import { CONTACT_STATUSES } from "@/lib/stages";
import { TaskPanel } from "@/components/crm/task-panel";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  await getServerPrincipal();
  const { id } = await params;
  const c = await contactService.byId(id).catch((e) => {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  });
  const [t, tsd, format, feed, tasks, users, orgs, contacts, owner, org, contactDeals] = await Promise.all([
    getTranslations("crm.contact"),
    getTranslations("crm.stages.deal"),
    getFormatter(),
    buildRecordFeed("contact", id),
    taskService.forRecord("contact", id),
    options.users(),
    options.orgs(),
    options.contacts(),
    c.ownerId ? usersRepo.byId(c.ownerId) : null,
    c.organizationId ? db.select().from(organizations).where(eq(organizations.id, c.organizationId)).then((r) => r[0] ?? null) : null,
    db.select().from(deals).where(eq(deals.primaryContactId, id)),
  ]);
  const meetingsCount = feed.filter((f) => f.kind === "meeting" && f.meta?.status === "completed").length;
  const name = fullName(c);
  const dt = (d: Date) => format.dateTime(d, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-surface-warm p-6">
        <RecordHeader
          name={name}
          lines={[c.title, org?.name, c.email]}
          badge={<InlineEnumSelect endpoint={`/api/v1/contacts/${id}`} field="status" value={c.status} values={CONTACT_STATUSES} ns="contact" />}
          actions={
            <>
              <DealDialog orgs={orgs} contacts={contacts} users={users} initial={{ primaryContactId: id, organizationId: c.organizationId }} />
              <ContactDialog
                id={id}
                orgs={orgs}
                users={users}
                initial={{
                  firstName: c.firstName,
                  lastName: c.lastName,
                  email: c.email ?? "",
                  otherEmails: c.otherEmails.join(", "),
                  title: c.title ?? "",
                  phone: c.phone ?? "",
                  linkedinUrl: c.linkedinUrl ?? "",
                  organizationId: c.organizationId,
                  status: c.status,
                  source: c.source ?? "",
                  ownerId: c.ownerId,
                }}
              />
            </>
          }
        />
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <FieldCard label={t("meetings")}>
            <span className="font-serif text-h4">{meetingsCount}</span>
          </FieldCard>
          <FieldCard label={t("lastMet")}>{c.lastMetAt ? format.relativeTime(c.lastMetAt) : "—"}</FieldCard>
          <FieldCard label={t("nextMeeting")}>{c.nextMeetingAt ? dt(c.nextMeetingAt) : "—"}</FieldCard>
          <FieldCard label={t("organization")}>
            {org ? (
              <Link href={`/organizations/${org.id}`} className="hover:underline">
                {org.name}
              </Link>
            ) : (
              "—"
            )}
          </FieldCard>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <LogActivityForm recordType="contact" recordId={id} />
          <TaskPanel tasks={tasks} recordType="contact" recordId={id} users={users} />
          <ActivityFeed items={feed} />
        </div>
        <aside className="space-y-6">
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-2 font-serif text-h4 text-ink">{t("details")}</h2>
            <DetailRow label={t("email")} value={c.email ? <a className="text-link hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : null} />
            {c.otherEmails.length > 0 && <DetailRow label={t("otherEmails")} value={c.otherEmails.join(", ")} />}
            <DetailRow label={t("phone")} value={c.phone ? <a className="text-link hover:underline" href={`tel:${c.phone}`}>{c.phone}</a> : null} />
            <DetailRow label={t("linkedin")} value={c.linkedinUrl ? <a className="text-link hover:underline" href={c.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a> : null} />
            <DetailRow label={t("source")} value={c.source} />
            <DetailRow label={t("owner")} value={owner?.name} />
            <DetailRow label={t("created")} value={format.dateTime(c.createdAt, { dateStyle: "medium" })} />
            <div className="mt-3">
              <TagEditor endpoint={`/api/v1/contacts/${id}`} tags={c.tags} />
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("deals")}</h2>
            <ul className="space-y-2.5">
              {contactDeals.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2">
                  <Link href={`/deals/${d.id}`} className="min-w-0 truncate text-label text-ink hover:underline">
                    {d.name}
                  </Link>
                  <Pill value={d.stage} label={tsd(d.stage)} />
                </li>
              ))}
              {contactDeals.length === 0 && <li className="text-body-sm text-ink-muted">{t("noDeals")}</li>}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
