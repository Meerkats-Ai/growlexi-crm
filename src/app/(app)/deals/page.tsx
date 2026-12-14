import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { DealListQuery } from "@/server/api/schemas";
import { dealService, STAGE_PROBABILITY } from "@/server/services/deal.service";
import { options } from "@/server/services/options.service";
import type { DealStage } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DealDialog, DealStageSelect } from "@/components/crm/forms";
import { DEAL_STAGES } from "@/lib/stages";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

export default async function DealsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await getServerPrincipal();
  const q = DealListQuery.parse(await searchParams);
  const [t, ts, format, { rows, total }, users, orgs, contacts] = await Promise.all([
    getTranslations("crm.deal"),
    getTranslations("crm.stages.deal"),
    getFormatter(),
    dealService.list(q),
    options.users(),
    options.orgs(),
    options.contacts(),
  ]);
  const money = (n: number, cur = "USD") => format.number(n, { style: "currency", currency: cur, maximumFractionDigits: 0 });
  const href = (view: string) => `?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), view })}`;
  const byStage = (s: DealStage) => rows.filter((r) => r.deal.stage === s);
  const openRows = rows.filter((r) => r.deal.stage !== "won" && r.deal.stage !== "lost");
  const weighted = openRows.reduce((sum, r) => sum + Number(r.deal.amount ?? 0) * ((r.deal.probability ?? STAGE_PROBABILITY[r.deal.stage]) / 100), 0);
  const pipeline = openRows.reduce((sum, r) => sum + Number(r.deal.amount ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-h3 font-normal text-ink">{t("titlePlural")}</h1>
          <p className="text-body-sm text-ink-muted">
            {t("summary", { count: total, pipeline: money(pipeline), weighted: money(weighted) })}
          </p>
        </div>
        <DealDialog orgs={orgs} contacts={contacts} users={users} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form className="w-full max-w-xs">
          <input type="hidden" name="view" value={q.view} />
          <Input name="q" defaultValue={q.q} placeholder={t("search")} />
        </form>
        <Button asChild size="sm" variant={q.view === "board" ? "default" : "outline"}>
          <Link href={href("board")}>{t("board")}</Link>
        </Button>
        <Button asChild size="sm" variant={q.view === "table" ? "default" : "outline"}>
          <Link href={href("table")}>{t("table")}</Link>
        </Button>
      </div>

      {q.view === "board" ? (
        <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
          {DEAL_STAGES.map((s) => {
            const items = byStage(s);
            const sum = items.reduce((acc, r) => acc + Number(r.deal.amount ?? 0), 0);
            return (
              <section key={s} className="flex min-h-40 flex-col rounded-xl bg-surface-warm p-3">
                <header className="mb-3 flex items-baseline justify-between px-1">
                  <h2 className="text-label text-ink">
                    {ts(s)} <span className="text-ink-muted tabular-nums">{items.length}</span>
                  </h2>
                  <span className="text-caption text-ink-muted tabular-nums">{money(sum)}</span>
                </header>
                <ul className="space-y-2">
                  {items.map(({ deal: d, orgName, ownerName, lastMeetingAt }) => (
                    <li key={d.id} className="rounded-lg border border-line bg-surface p-3 shadow-card">
                      <Link href={`/deals/${d.id}`} className="block text-label text-ink hover:underline">
                        {d.name}
                      </Link>
                      <p className="truncate text-caption text-ink-muted">{[orgName, ownerName].filter(Boolean).join(" · ")}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-serif text-body tabular-nums">{d.amount ? money(Number(d.amount), d.currency) : "—"}</span>
                        <DealStageSelect dealId={d.id} stage={d.stage} compact />
                      </div>
                      {lastMeetingAt && <p className="mt-1 text-caption text-ink-muted">{t("lastMet", { when: format.relativeTime(new Date(lastMeetingAt)) })}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <Card className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("organization")}</TableHead>
                <TableHead>{t("stage")}</TableHead>
                <TableHead className="text-right">{t("amount")}</TableHead>
                <TableHead>{t("closeDate")}</TableHead>
                <TableHead>{t("owner")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ deal: d, orgName, ownerName }) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <Link href={`/deals/${d.id}`} className="font-medium text-ink hover:underline">
                      {d.name}
                    </Link>
                  </TableCell>
                  <TableCell>{d.organizationId ? <Link href={`/organizations/${d.organizationId}`} className="hover:underline">{orgName}</Link> : "—"}</TableCell>
                  <TableCell>
                    <Pill value={d.stage} label={ts(d.stage)} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{d.amount ? money(Number(d.amount), d.currency) : "—"}</TableCell>
                  <TableCell className="text-ink-muted">{d.expectedCloseDate ? format.dateTime(new Date(`${d.expectedCloseDate}T00:00:00`), { dateStyle: "medium" }) : "—"}</TableCell>
                  <TableCell className="text-ink-muted">{ownerName ?? "—"}</TableCell>
                </TableRow>
              ))}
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
      )}
    </div>
  );
}
