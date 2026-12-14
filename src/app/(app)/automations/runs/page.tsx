import { getLocale, getTranslations } from "next-intl/server";
import { otterAgents } from "@/server/otter/agents";
import { getServerPrincipal } from "@/server/auth/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

type RunRow = {
  id?: string;
  run_id?: string;
  agent_key?: string;
  agent_name?: string;
  name?: string;
  status?: string;
  started_at?: string;
  created_at?: string;
  finished_at?: string;
  error?: string;
  summary?: string;
};

/** Run history + logs across all automations (white-label run feed). */
export default async function AutomationRunsPage() {
  await getServerPrincipal();
  const [t, locale] = await Promise.all([getTranslations("automations.runs"), getLocale()]);

  let runs: RunRow[] = [];
  let error: string | null = null;
  try {
    const res = (await otterAgents.runHistory({ limit: 50 })) as {
      data?: RunRow[];
      runs?: RunRow[];
      history?: RunRow[];
    };
    runs = res.data ?? res.runs ?? res.history ?? [];
  } catch (err) {
    error = err instanceof Error ? err.message : "not connected";
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {error && (
        <Card className="border-warning">
          <CardHeader>
            <CardTitle>{t("unavailable")}</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("automation")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead>{t("started")}</TableHead>
                <TableHead>{t("detail")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.length === 0 && !error && (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                    {t("empty")}
                  </TableCell>
                </TableRow>
              )}
              {runs.map((r, i) => {
                const status = (r.status ?? "unknown").toLowerCase();
                const started = r.started_at ?? r.created_at;
                return (
                  <TableRow key={r.id ?? r.run_id ?? i}>
                    <TableCell className="font-medium">{r.agent_name ?? r.name ?? r.agent_key ?? "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          status.includes("fail") || status.includes("error")
                            ? "destructive"
                            : status.includes("success") || status.includes("complete") || status === "ok"
                              ? "default"
                              : "outline"
                        }
                      >
                        {status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {started ? new Date(started).toLocaleString(locale) : "—"}
                    </TableCell>
                    <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                      {r.error ?? r.summary ?? "—"}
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
