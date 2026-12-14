import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { OrganizationListQuery } from "@/server/api/schemas";
import { organizationService } from "@/server/services/organization.service";
import { options } from "@/server/services/options.service";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OrganizationDialog } from "@/components/crm/forms";
import { ORG_STAGES } from "@/lib/stages";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

export default async function OrganizationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await getServerPrincipal();
  const q = OrganizationListQuery.parse(await searchParams);
  const [t, ts, format, { rows, total }, users] = await Promise.all([
    getTranslations("crm.org"),
    getTranslations("crm.stages.org"),
    getFormatter(),
    organizationService.list(q),
    options.users(),
  ]);
  const href = (stage?: string) => `?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(stage ? { stage } : {}) })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
          <p className="text-body-sm text-ink-muted">{t("count", { count: total })}</p>
        </div>
        <OrganizationDialog users={users} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form className="w-full max-w-xs">
          {q.stage && <input type="hidden" name="stage" value={q.stage} />}
          <Input name="q" defaultValue={q.q} placeholder={t("search")} />
        </form>
        <Button asChild size="sm" variant={!q.stage ? "default" : "outline"}>
          <Link href={href()}>{t("all")}</Link>
        </Button>
        {ORG_STAGES.map((s) => (
          <Button key={s} asChild size="sm" variant={q.stage === s ? "default" : "outline"}>
            <Link href={href(s)}>{ts(s)}</Link>
          </Button>
        ))}
      </div>

      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead>{t("stage")}</TableHead>
              <TableHead className="text-right">{t("contacts")}</TableHead>
              <TableHead className="text-right">{t("openDeals")}</TableHead>
              <TableHead className="text-right">{t("pipeline")}</TableHead>
              <TableHead>{t("lastMeeting")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ org, contactCount, openDeals, pipeline, lastMeetingAt }) => (
              <TableRow key={org.id}>
                <TableCell>
                  <Link href={`/organizations/${org.id}`} className="font-medium text-ink hover:underline">
                    {org.name}
                  </Link>
                  {org.domain && <p className="text-caption text-ink-muted">{org.domain}</p>}
                </TableCell>
                <TableCell>
                  <Pill value={org.stage} label={ts(org.stage)} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{contactCount}</TableCell>
                <TableCell className="text-right tabular-nums">{openDeals}</TableCell>
                <TableCell className="text-right tabular-nums">{pipeline ? format.number(pipeline, { maximumFractionDigits: 0 }) : "—"}</TableCell>
                <TableCell className="text-ink-muted">{lastMeetingAt ? format.relativeTime(new Date(lastMeetingAt)) : "—"}</TableCell>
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
    </div>
  );
}
