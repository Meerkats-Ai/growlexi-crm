import { getTranslations } from "next-intl/server";
import { otterMetrics } from "@/server/otter/metrics";
import { getServerPrincipal } from "@/server/auth/session";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricsExplorer } from "@/components/metrics-explorer";

export const dynamic = "force-dynamic";

/** Surface 2 — marts & metrics over the project's synced data (Meerkats semantic layer). */
export default async function AnalyticsPage() {
  await getServerPrincipal();
  const t = await getTranslations("analytics");

  let catalog: Record<string, string[]> = {};
  let error: string | null = null;
  try {
    const res = (await otterMetrics.catalog()) as { metrics?: Record<string, string[]> };
    catalog = res.metrics ?? {};
  } catch (err) {
    error = err instanceof Error ? err.message : "Meerkats.ai integration not configured";
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {error ? (
        <Card className="border-warning">
          <CardHeader>
            <CardTitle>{t("notConnected")}</CardTitle>
            <CardDescription>{t("notConnectedDesc", { error })}</CardDescription>
          </CardHeader>
        </Card>
      ) : Object.keys(catalog).length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("emptyTitle")}</CardTitle>
            <CardDescription>{t("emptyDesc")}</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <MetricsExplorer catalog={catalog} />
      )}
    </div>
  );
}
