import { and, desc, isNull, sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { eventsOutbox } from "@/server/db/schema";
import { listDefinitions, webhookSettingsView } from "@/server/services/event-definitions.service";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmitEventDialog } from "@/components/emit-event-dialog";
import { EventDefinitionCard, WebhookSettingsCard } from "@/components/event-controls";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const principal = await getServerPrincipal();
  const canEmit =
    principal.kind === "user" && (principal.user.role === "admin" || principal.user.role === "manager");
  const isAdmin = principal.kind === "user" && principal.user.role === "admin";
  const [t, locale] = await Promise.all([getTranslations("events"), getLocale()]);

  const [rows, [pending], definitions, webhookView] = await Promise.all([
    db.select().from(eventsOutbox).orderBy(desc(eventsOutbox.id)).limit(100),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(eventsOutbox)
      .where(and(isNull(eventsOutbox.pushedAt), sql`${eventsOutbox.attempts} < 10`)),
    listDefinitions(),
    webhookSettingsView(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle", { pending: pending.n })}</p>
        </div>
        {canEmit && <EmitEventDialog />}
      </div>

      {/* webhook target — admin-rotatable, no redeploy */}
      <WebhookSettingsCard view={webhookView} canEdit={isAdmin} />

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{t("catalogTitle")}</CardTitle>
              <CardDescription>{t("catalogDesc")}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {definitions.map((d) => (
            <EventDefinitionCard key={d.key} def={d} canEdit={canEmit} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("logTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t("event")}</TableHead>
                <TableHead>{t("payload")}</TableHead>
                <TableHead>{t("created")}</TableHead>
                <TableHead>{t("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    {t("empty")}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((e) => {
                const skipped = !!e.pushedAt && e.lastError?.startsWith("skipped");
                const status = skipped ? "skipped" : e.pushedAt ? "pushed" : e.attempts >= 10 ? "failed" : "pending";
                return (
                  <TableRow key={e.id}>
                    <TableCell className="text-muted-foreground">{e.id}</TableCell>
                    <TableCell>
                      <code className="text-xs">{e.eventKey}</code>
                    </TableCell>
                    <TableCell className="max-w-56 truncate text-xs text-muted-foreground xl:max-w-md">
                      {JSON.stringify(e.payload)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(e.createdAt).toLocaleString(locale)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={status === "failed" ? "destructive" : status === "pushed" ? "default" : "outline"}
                        title={e.lastError ?? undefined}
                      >
                        {t(`statuses.${status}`)}
                        {status === "pending" && e.attempts > 0 ? ` (${e.attempts})` : ""}
                      </Badge>
                      {(status === "failed" || (status === "pending" && e.lastError)) && (
                        <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-danger" title={e.lastError ?? ""}>
                          {e.lastError}
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
