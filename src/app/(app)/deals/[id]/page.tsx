import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { AppError } from "@/server/api/errors";
import { db } from "@/server/db/client";
import { contacts as contactsT, organizations } from "@/server/db/schema";
import { dealService, STAGE_PROBABILITY } from "@/server/services/deal.service";
import { taskService } from "@/server/services/activity.service";
import { buildRecordFeed } from "@/server/services/record-feed.service";
import { options } from "@/server/services/options.service";
import { usersRepo } from "@/server/repositories/core.repo";
import { fullName } from "@/lib/email";
import { RecordHeader, FieldCard, DetailRow } from "@/components/record/record-parts";
import { ActivityFeed } from "@/components/record/activity-feed";
import { TagEditor } from "@/components/record/tag-editor";
import { DealDialog, DealStageSelect, LogActivityForm } from "@/components/crm/forms";
import { TaskPanel } from "@/components/crm/task-panel";

export const dynamic = "force-dynamic";

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  await getServerPrincipal();
  const { id } = await params;
  const d = await dealService.byId(id).catch((e) => {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  });
  const [t, format, feed, tasks, users, orgs, contacts, owner, org, contact] = await Promise.all([
    getTranslations("crm.deal"),
    getFormatter(),
    buildRecordFeed("deal", id),
    taskService.forRecord("deal", id),
    options.users(),
    options.orgs(),
    options.contacts(),
    d.ownerId ? usersRepo.byId(d.ownerId) : null,
    d.organizationId ? db.select().from(organizations).where(eq(organizations.id, d.organizationId)).then((r) => r[0] ?? null) : null,
    d.primaryContactId ? db.select().from(contactsT).where(eq(contactsT.id, d.primaryContactId)).then((r) => r[0] ?? null) : null,
  ]);
  const money = (n: number) => format.number(n, { style: "currency", currency: d.currency, maximumFractionDigits: 0 });
  const prob = d.probability ?? STAGE_PROBABILITY[d.stage];

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-surface-warm p-6">
        <RecordHeader
          name={d.name}
          lines={[org?.name, contact ? fullName(contact) : null]}
          badge={<DealStageSelect dealId={id} stage={d.stage} compact />}
          actions={
            <DealDialog
              id={id}
              orgs={orgs}
              contacts={contacts}
              users={users}
              initial={{
                name: d.name,
                organizationId: d.organizationId,
                primaryContactId: d.primaryContactId,
                stage: d.stage,
                amount: d.amount ?? "",
                currency: d.currency,
                probability: d.probability != null ? String(d.probability) : "",
                expectedCloseDate: d.expectedCloseDate ?? "",
                description: d.description ?? "",
                ownerId: d.ownerId,
              }}
            />
          }
        />
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <FieldCard label={t("amount")}>
            <span className="font-serif text-h4">{d.amount ? money(Number(d.amount)) : "—"}</span>
          </FieldCard>
          <FieldCard label={t("probability")} caption={d.probability == null ? t("stageDefault") : undefined}>
            <span className="font-serif text-h4">{prob}%</span>
          </FieldCard>
          <FieldCard label={t("weighted")}>
            <span className="font-serif text-h4">{d.amount ? money((Number(d.amount) * prob) / 100) : "—"}</span>
          </FieldCard>
          <FieldCard label={t("closeDate")}>
            {d.closedAt
              ? t("closedOn", { date: format.dateTime(d.closedAt, { dateStyle: "medium" }) })
              : d.expectedCloseDate
                ? format.dateTime(new Date(`${d.expectedCloseDate}T00:00:00`), { dateStyle: "medium" })
                : "—"}
          </FieldCard>
        </div>
        {d.stage === "lost" && d.lostReason && <p className="mt-4 rounded-xl bg-danger-tint p-4 text-body-sm text-danger">{t("lostBecause", { reason: d.lostReason })}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <LogActivityForm recordType="deal" recordId={id} />
          <TaskPanel tasks={tasks} recordType="deal" recordId={id} users={users} />
          <ActivityFeed items={feed} />
        </div>
        <aside className="space-y-6">
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-2 font-serif text-h4 text-ink">{t("details")}</h2>
            <DetailRow label={t("organization")} value={org ? <Link className="text-link hover:underline" href={`/organizations/${org.id}`}>{org.name}</Link> : null} />
            <DetailRow label={t("contact")} value={contact ? <Link className="text-link hover:underline" href={`/contacts/${contact.id}`}>{fullName(contact)}</Link> : null} />
            <DetailRow label={t("owner")} value={owner?.name} />
            <DetailRow label={t("created")} value={format.dateTime(d.createdAt, { dateStyle: "medium" })} />
            {d.description && <p className="mt-3 text-body-sm whitespace-pre-wrap text-ink-body">{d.description}</p>}
            <div className="mt-3">
              <TagEditor endpoint={`/api/v1/deals/${id}`} tags={d.tags} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
