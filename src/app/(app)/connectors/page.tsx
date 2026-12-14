import { getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { otterConnectors, crmCallbackUrl, type OtterConnector, type OtterOAuthApp } from "@/server/otter/connectors";
import { ConnectorCard, type ConnectorView, type OAuthAppView } from "@/components/connector-controls";

export const dynamic = "force-dynamic";

export default async function ConnectorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const principal = await getServerPrincipal();
  const isAdmin = principal.kind === "user" && principal.user.role === "admin";
  const [t, sp] = await Promise.all([getTranslations("connectors"), searchParams]);

  let connectors: OtterConnector[] = [];
  let apps: OtterOAuthApp[] = [];
  let loadError: string | null = null;
  try {
    const [list, appList] = await Promise.all([
      otterConnectors.list(),
      isAdmin ? otterConnectors.oauthApps().catch(() => ({ apps: [] as OtterOAuthApp[] })) : Promise.resolve({ apps: [] as OtterOAuthApp[] }),
    ]);
    connectors = list.connectors ?? [];
    apps = appList.apps ?? [];
  } catch (e) {
    loadError = e instanceof Error ? e.message : "failed";
  }

  const appByPlatform = new Map(apps.map((a) => [a.platform, a]));
  // Connected platforms first, then alphabetical — the whole catalog stays reachable.
  const sorted = [...connectors].sort(
    (a, b) => Number(b.connected) - Number(a.connected) || a.label.localeCompare(b.label),
  );

  const toView = (c: OtterConnector): ConnectorView => ({
    platform: c.platform,
    label: c.label,
    description: c.description,
    mode: c.mode,
    category: c.category,
    connected: c.connected,
    oauthReady: c.oauthReady,
    fields: c.fields ?? [],
    values: c.values ?? null,
    lastSyncAt: c.lastSyncAt,
    syncStatus: c.syncStatus,
    needsAccount: c.needsAccount,
  });
  const toAppView = (a: OtterOAuthApp | undefined): OAuthAppView | null =>
    a
      ? {
          platform: a.platform,
          configured: a.configured,
          source: a.source,
          clientId: a.clientId,
          expectedCallbackUrl: a.expectedCallbackUrl,
          developerToken: a.developerToken,
          appId: a.appId,
          redirectUri: a.redirectUri,
        }
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-h3 font-normal text-ink">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {sp.connected && (
        <div className="rounded-xl bg-success-tint text-success px-4 py-2 text-sm">
          {t("connectedBanner", { platform: sp.connected })}
        </div>
      )}
      {sp.error && (
        <div className="rounded-xl bg-danger-tint text-danger px-4 py-2 text-sm">
          {t("errorBanner", { error: sp.error })}
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border bg-card p-8 text-center">
          <p className="text-sm font-medium">{t("notConfigured")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{loadError}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {sorted.map((c) => (
          <ConnectorCard
            key={c.platform}
            connector={toView(c)}
            app={toAppView(appByPlatform.get(c.platform))}
            isAdmin={isAdmin}
            crmCallbackUrl={crmCallbackUrl()}
            autoOpenBind={sp.connected === c.platform && (sp.bind === "1" || c.needsAccount)}
          />
        ))}
      </div>
    </div>
  );
}
