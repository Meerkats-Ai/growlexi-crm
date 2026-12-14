import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { getServerPrincipal } from "@/server/auth/session";
import { AppError } from "@/server/api/errors";
import { organizationService } from "@/server/services/organization.service";
import { taskService } from "@/server/services/activity.service";
import { buildRecordFeed } from "@/server/services/record-feed.service";
import { options } from "@/server/services/options.service";
import { usersRepo } from "@/server/repositories/core.repo";
import { fullName } from "@/lib/email";
import { RecordHeader, FieldCard, DetailRow } from "@/components/record/record-parts";
import { ActivityFeed } from "@/components/record/activity-feed";
import { TagEditor } from "@/components/record/tag-editor";
import { ContactDialog, DealDialog, InlineEnumSelect, LogActivityForm, OrganizationDialog } from "@/components/crm/forms";
import { ORG_STAGES } from "@/lib/stages";
import { TaskPanel } from "@/components/crm/task-panel";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  await getServerPrincipal();
  const { id } = await params;
  const org = await organizationService.byId(id).catch((e) => {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  });
  const [t, tsd, format, related, feed, tasks, users, orgs, contacts, owner] = await Promise.all([
    getTranslations("crm.org"),
    getTranslations("crm.stages.deal"),
    getFormatter(),
    organizationService.related(id),
    buildRecordFeed("organization", id),
    taskService.forRecord("organization", id),
    options.users(),
    options.orgs(),
    options.contacts(),
    org.ownerId ? usersRepo.byId(org.ownerId) : null,
  ]);
  const open = related.deals.filter((d) => d.stage !== "won" && d.stage !== "lost");
  const pipeline = open.reduce((s, d) => s + Number(d.amount ?? 0), 0);
  const won = related.deals.filter((d) => d.stage === "won").reduce((s, d) => s + Number(d.amount ?? 0), 0);
  const lastMeeting = feed.find((f) => f.kind === "meeting" && f.meta?.status === "completed");
  const nextMeeting = [...feed].reverse().find((f) => f.kind === "meeting" && f.meta?.status === "scheduled" && f.at > new Date().toISOString());
  const money = (n: number) => format.number(n, { maximumFractionDigits: 0 });

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-surface-warm p-6">
        <RecordHeader
          name={org.name}
          lines={[org.domain, org.industry, org.address?.city]}
          badge={<InlineEnumSelect endpoint={`/api/v1/organizations/${id}`} field="stage" value={org.stage} values={ORG_STAGES} ns="org" />}
          actions={
            <>
              <ContactDialog orgs={orgs} users={users} initial={{ organizationId: id }} />
              <DealDialog orgs={orgs} contacts={contacts} users={users} initial={{ organizationId: id }} />
              <OrganizationDialog
                id={id}
                users={users}
                initial={{
                  name: org.name,
                  domain: org.domain ?? "",
                  website: org.website ?? "",
                  industry: org.industry ?? "",
                  employeeRange: org.employeeRange ?? "",
                  linkedinUrl: org.linkedinUrl ?? "",
                  phone: org.phone ?? "",
                  city: org.address?.city ?? "",
                  country: org.address?.country ?? "",
                  description: org.description ?? "",
                  stage: org.stage,
                  source: org.source ?? "",
                  ownerId: org.ownerId,
                }}
              />
            </>
          }
        />
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <FieldCard label={t("pipeline")} caption={t("openDealsN", { count: open.length })}>
            <span className="font-serif text-h4">{money(pipeline)}</span>
          </FieldCard>
          <FieldCard label={t("wonValue")}>
            <span className="font-serif text-h4">{money(won)}</span>
          </FieldCard>
          <FieldCard label={t("lastMeeting")}>{lastMeeting ? format.relativeTime(new Date(lastMeeting.at)) : "—"}</FieldCard>
          <FieldCard label={t("nextMeeting")}>
            {nextMeeting ? format.dateTime(new Date(nextMeeting.at), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
          </FieldCard>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <LogActivityForm recordType="organization" recordId={id} />
          <TaskPanel tasks={tasks} recordType="organization" recordId={id} users={users} />
          <ActivityFeed items={feed} />
        </div>
        <aside className="space-y-6">
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-2 font-serif text-h4 text-ink">{t("details")}</h2>
            <DetailRow
              label={t("website")}
              value={
                org.website ? (
                  <a href={org.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-link hover:underline">
                    {org.website.replace(/^https?:\/\//, "")} <ExternalLink className="size-3" />
                  </a>
                ) : null
              }
            />
            <DetailRow label={t("size")} value={org.employeeRange} />
            <DetailRow label={t("phone")} value={org.phone} />
            <DetailRow label={t("country")} value={org.address?.country} />
            <DetailRow label={t("source")} value={org.source} />
            <DetailRow label={t("owner")} value={owner?.name} />
            <DetailRow label={t("created")} value={format.dateTime(org.createdAt, { dateStyle: "medium" })} />
            {org.description && <p className="mt-3 text-body-sm whitespace-pre-wrap text-ink-body">{org.description}</p>}
            <div className="mt-3">
              <TagEditor endpoint={`/api/v1/organizations/${id}`} tags={org.tags} />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("contactsN", { count: related.contacts.length })}</h2>
            <ul className="space-y-2.5">
              {related.contacts.map((c) => (
                <li key={c.id} className="min-w-0">
                  <Link href={`/contacts/${c.id}`} className="text-label text-ink hover:underline">
                    {fullName(c)}
                  </Link>
                  <p className="truncate text-caption text-ink-muted">{[c.title, c.email].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
              {related.contacts.length === 0 && <li className="text-body-sm text-ink-muted">{t("noContacts")}</li>}
            </ul>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("dealsN", { count: related.deals.length })}</h2>
            <ul className="space-y-2.5">
              {related.deals.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2">
                  <Link href={`/deals/${d.id}`} className="min-w-0 truncate text-label text-ink hover:underline">
                    {d.name}
                  </Link>
                  <span className="flex shrink-0 items-center gap-2">
                    {d.amount && <span className="text-caption text-ink-muted tabular-nums">{money(Number(d.amount))}</span>}
                    <Pill value={d.stage} label={tsd(d.stage)} />
                  </span>
                </li>
              ))}
              {related.deals.length === 0 && <li className="text-body-sm text-ink-muted">{t("noDeals")}</li>}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
