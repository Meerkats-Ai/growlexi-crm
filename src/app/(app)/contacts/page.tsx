import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { ContactListQuery } from "@/server/api/schemas";
import { contactService } from "@/server/services/contact.service";
import { options } from "@/server/services/options.service";
import { fullName } from "@/lib/email";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactDialog } from "@/components/crm/forms";
import { CONTACT_STATUSES } from "@/lib/stages";
import { Pill } from "@/components/crm/badges";

export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await getServerPrincipal();
  const q = ContactListQuery.parse(await searchParams);
  const [t, ts, format, { rows, total }, users, orgs] = await Promise.all([
    getTranslations("crm.contact"),
    getTranslations("crm.stages.contact"),
    getFormatter(),
    contactService.list(q),
    options.users(),
    options.orgs(),
  ]);
  const href = (status?: string) => `?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(status ? { status } : {}) })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-h3 font-normal text-ink">{t("titlePlural")}</h1>
          <p className="text-body-sm text-ink-muted">{t("count", { count: total })}</p>
        </div>
        <ContactDialog orgs={orgs} users={users} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form className="w-full max-w-xs">
          {q.status && <input type="hidden" name="status" value={q.status} />}
          <Input name="q" defaultValue={q.q} placeholder={t("search")} />
        </form>
        <Button asChild size="sm" variant={!q.status ? "default" : "outline"}>
          <Link href={href()}>{t("all")}</Link>
        </Button>
        {CONTACT_STATUSES.map((s) => (
          <Button key={s} asChild size="sm" variant={q.status === s ? "default" : "outline"}>
            <Link href={href(s)}>{ts(s)}</Link>
          </Button>
        ))}
      </div>

      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead>{t("organization")}</TableHead>
              <TableHead>{t("status")}</TableHead>
              <TableHead>{t("lastMet")}</TableHead>
              <TableHead>{t("nextMeeting")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ contact: c, orgName }) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/contacts/${c.id}`} className="font-medium text-ink hover:underline">
                    {fullName(c)}
                  </Link>
                  <p className="text-caption text-ink-muted">{[c.title, c.email].filter(Boolean).join(" · ")}</p>
                </TableCell>
                <TableCell>
                  {c.organizationId ? (
                    <Link href={`/organizations/${c.organizationId}`} className="hover:underline">
                      {orgName}
                    </Link>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <Pill value={c.status} label={ts(c.status)} />
                </TableCell>
                <TableCell className="text-ink-muted">{c.lastMetAt ? format.relativeTime(c.lastMetAt) : "—"}</TableCell>
                <TableCell className="text-ink-muted">
                  {c.nextMeetingAt ? format.dateTime(c.nextMeetingAt, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-ink-muted">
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
