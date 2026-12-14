import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { MeetingListQuery } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "past", params: { when: "past" } },
  { key: "upcoming", params: { when: "upcoming" } },
  { key: "unmatched", params: { when: "all", unmatched: "true" } },
] as const;

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await getServerPrincipal();
  const raw = await searchParams;
  const q = MeetingListQuery.parse(raw);
  const [t, format, { rows, total }] = await Promise.all([getTranslations("crm.meeting"), getFormatter(), meetingService.list(q)]);
  const active = q.unmatched ? "unmatched" : q.when;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-h3 font-normal text-ink">{t("titlePlural")}</h1>
        <p className="text-body-sm text-ink-muted">{t("subtitle", { count: total })}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form className="w-full max-w-xs">
          {Object.entries(raw)
            .filter(([k]) => k !== "q" && k !== "page")
            .map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
          <Input name="q" defaultValue={q.q} placeholder={t("search")} />
        </form>
        {TABS.map((tab) => (
          <Button key={tab.key} asChild size="sm" variant={active === tab.key ? "default" : "outline"}>
            <Link href={`?${new URLSearchParams(tab.params)}`}>{t(`tabs.${tab.key}`)}</Link>
          </Button>
        ))}
      </div>

      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("when")}</TableHead>
              <TableHead>{t("title")}</TableHead>
              <TableHead>{t("organization")}</TableHead>
              <TableHead>{t("attendees")}</TableHead>
              <TableHead>{t("source")}</TableHead>
              <TableHead>{t("host")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ meeting: m, orgName, ownerName, externalCount, unmatchedCount }) => {
              const at = m.recordingStart ?? m.scheduledStart;
              return (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap text-ink-muted tabular-nums">
                    {at ? format.dateTime(at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                  </TableCell>
                  <TableCell>
                    <Link href={`/meetings/${m.id}`} className="font-medium text-ink hover:underline">
                      {m.title}
                    </Link>
                    {m.hasSummary && <p className="text-caption text-ink-muted">{t("hasSummary")}</p>}
                  </TableCell>
                  <TableCell>{m.organizationId ? <Link href={`/organizations/${m.organizationId}`} className="hover:underline">{orgName}</Link> : <span className="text-ink-muted">—</span>}</TableCell>
                  <TableCell className="text-body-sm">
                    {t("externalN", { count: externalCount })}
                    {unmatchedCount > 0 && <span className="ml-2 rounded-full bg-warning-tint px-2 py-0.5 text-caption text-warning">{t("unmatchedN", { count: unmatchedCount })}</span>}
                  </TableCell>
                  <TableCell>
                    <Pill value={m.source} label={t(`sources.${m.source}`)} />
                  </TableCell>
                  <TableCell className="text-ink-muted">{ownerName ?? m.hostEmail ?? "—"}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-ink-muted">
                  {t("empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
