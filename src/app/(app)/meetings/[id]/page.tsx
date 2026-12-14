import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink, Video } from "lucide-react";
import { getServerPrincipal } from "@/server/auth/session";
import { AppError } from "@/server/api/errors";
import { meetingService } from "@/server/services/meeting.service";
import { options } from "@/server/services/options.service";
import { fullName } from "@/lib/email";
import { RecordHeader } from "@/components/record/record-parts";
import { AttendeeLinker, MeetingLinks } from "@/components/crm/forms";
import { TaskPanel } from "@/components/crm/task-panel";
import { Markdown } from "@/components/crm/markdown";
import { Pill } from "@/components/crm/badges";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await getServerPrincipal();
  const { id } = await params;
  const data = await meetingService.byId(id).catch((e) => {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  });
  const { meeting: m, attendees, organization, deal, tasks } = data;
  const [t, format, users, orgs, contacts, deals] = await Promise.all([
    getTranslations("crm.meeting"),
    getFormatter(),
    options.users(),
    options.orgs(),
    options.contacts(),
    options.deals(),
  ]);
  const at = m.recordingStart ?? m.scheduledStart;
  const dur = m.recordingStart && m.recordingEnd ? Math.round((m.recordingEnd.getTime() - m.recordingStart.getTime()) / 60000) : m.scheduledStart && m.scheduledEnd ? Math.round((m.scheduledEnd.getTime() - m.scheduledStart.getTime()) / 60000) : null;
  const external = attendees.filter((a) => a.a.isExternal);
  const internal = attendees.filter((a) => !a.a.isExternal);

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-surface-warm p-6">
        <RecordHeader
          name={m.title}
          lines={[
            at ? format.dateTime(at, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : null,
            dur ? t("minutes", { count: dur }) : null,
            organization?.name,
          ]}
          badge={
            <span className="flex gap-1.5">
              <Pill value={m.source} label={t(`sources.${m.source}`)} />
              <Pill value={m.status} label={t(`status.${m.status}`)} />
            </span>
          }
          actions={
            <>
              {m.joinUrl && m.status === "scheduled" && (
                <Button asChild size="sm">
                  <a href={m.joinUrl} target="_blank" rel="noreferrer">
                    <Video className="h-4 w-4" /> {t("join")}
                  </a>
                </Button>
              )}
              {m.recordingUrl && (
                <Button asChild size="sm" variant="outline">
                  <a href={m.shareUrl ?? m.recordingUrl} target="_blank" rel="noreferrer">
                    {t("openFathom")} <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              )}
            </>
          }
        />
        <div className="mt-6">
          <MeetingLinks meetingId={id} dealId={m.dealId} organizationId={m.organizationId} deals={deals} orgs={orgs} />
          {deal && (
            <p className="mt-2 text-caption text-ink-muted">
              {t("dealLinked")}{" "}
              <Link href={`/deals/${deal.id}`} className="text-link hover:underline">
                {deal.name}
              </Link>
            </p>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-6 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("summary")}</h2>
            {m.summaryMd ? <Markdown>{m.summaryMd}</Markdown> : <p className="text-body-sm text-ink-muted">{m.status === "scheduled" ? t("summaryPending") : t("noSummary")}</p>}
          </section>

          <TaskPanel tasks={tasks.map((task) => ({ task, ownerName: users.find((u) => u.id === task.ownerId)?.label ?? null }))} meetingId={id} users={users} title={t("actionItems")} />

          {m.transcript && m.transcript.length > 0 && (
            <details className="rounded-xl border border-line bg-surface p-6 shadow-card">
              <summary className="cursor-pointer font-serif text-h4 text-ink">{t("transcript", { count: m.transcript.length })}</summary>
              <ol className="mt-4 space-y-3">
                {m.transcript.map((line, i) => (
                  <li key={i} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 text-body-sm">
                    <span className="text-caption text-ink-muted tabular-nums">{line.timestamp}</span>
                    <p>
                      <span className="font-medium text-ink">{line.speaker}: </span>
                      <span className="text-ink-body">{line.text}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("externalAttendees", { count: external.length })}</h2>
            <ul className="space-y-4">
              {external.map(({ a, firstName, lastName }) => (
                <li key={a.email} className="space-y-1.5">
                  {a.contactId ? (
                    <Link href={`/contacts/${a.contactId}`} className="text-label text-ink hover:underline">
                      {fullName({ firstName: firstName ?? "", lastName: lastName ?? "", email: a.email })}
                    </Link>
                  ) : (
                    <p className="text-label text-ink">
                      {a.name ?? a.email} <span className="ml-1 rounded-full bg-warning-tint px-2 py-0.5 text-caption text-warning">{t("unmatched")}</span>
                    </p>
                  )}
                  <p className="text-caption text-ink-muted">{a.email}</p>
                  {!a.contactId && <AttendeeLinker meetingId={id} email={a.email} contacts={contacts} orgs={orgs} />}
                </li>
              ))}
              {external.length === 0 && <li className="text-body-sm text-ink-muted">{t("internalOnly")}</li>}
            </ul>
          </section>
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-serif text-h4 text-ink">{t("team", { count: internal.length })}</h2>
            <ul className="space-y-1.5 text-body-sm">
              {internal.map(({ a, userName }) => (
                <li key={a.email} className="flex justify-between gap-2">
                  <span className="text-ink">{userName ?? a.name ?? a.email}</span>
                  {a.email === m.hostEmail && <span className="text-caption text-ink-muted">{t("hostLabel")}</span>}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
