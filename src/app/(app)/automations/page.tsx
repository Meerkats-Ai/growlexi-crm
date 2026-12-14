import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { otterAgents } from "@/server/otter/agents";
import { getServerPrincipal } from "@/server/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutomationCardActions } from "@/components/automation-card-actions";

export const dynamic = "force-dynamic";

type AgentRow = {
  agent_key?: string;
  key?: string;
  id?: string;
  name?: string;
  description?: string;
  enabled?: boolean;
  active?: boolean;
  status?: string;
  trigger_event_slug?: string;
  schedule_cron?: string;
};

/** White-label view over Otter's automations: list + ops + link to runs/builder. */
export default async function AutomationsPage() {
  await getServerPrincipal();
  const t = await getTranslations("automations");

  let agents: AgentRow[] = [];
  let error: string | null = null;
  try {
    const res = (await otterAgents.list()) as { data?: AgentRow[]; agents?: AgentRow[] };
    agents = res.data ?? res.agents ?? [];
  } catch (err) {
    error = err instanceof Error ? err.message : "Otter integration not configured";
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/automations/runs">{t("viewRuns")}</Link>
          </Button>
          {/* Creation happens in the ONE generic chat (automation mode). */}
          <Button asChild>
            <Link href="/chat?mode=automation">{t("newAutomation")}</Link>
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-warning">
          <CardHeader>
            <CardTitle>{t("notConnected")}</CardTitle>
            <CardDescription>{t("notConnectedDesc", { error })}</CardDescription>
          </CardHeader>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {agents.map((a) => {
          const key = a.agent_key ?? a.key ?? a.id ?? "";
          const enabled = a.enabled === true || a.active === true || a.status === "active";
          return (
            <Card key={key}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle>{a.name ?? key}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant={enabled ? "default" : "outline"}>
                      {enabled ? t("enabled") : t("disabled")}
                    </Badge>
                    <AutomationCardActions agentKey={key} enabled={enabled} />
                  </div>
                </div>
                {a.description && <CardDescription>{a.description}</CardDescription>}
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {a.trigger_event_slug
                  ? t("triggerEvent", { slug: a.trigger_event_slug })
                  : a.schedule_cron
                    ? t("triggerCron", { cron: a.schedule_cron })
                    : t("runsHint")}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
