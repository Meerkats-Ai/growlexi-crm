"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, Loader2, Plug, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ConnectorView = {
  platform: string;
  label: string;
  description: string;
  mode: "oauth" | "apikey" | "config";
  category: string;
  connected: boolean;
  oauthReady: boolean;
  fields: Array<{ key: string; label?: string; secret?: boolean; placeholder?: string; required?: boolean }>;
  values: Record<string, string> | null;
  lastSyncAt: string | null;
  syncStatus: string | null;
  needsAccount: boolean;
};

export type OAuthAppView = {
  platform: string;
  configured: boolean;
  source: "own" | "org" | "global" | null;
  clientId: string | null;
  expectedCallbackUrl: string;
  developerToken: string | null;
  appId: string | null;
  redirectUri: string;
};

/** Platforms whose consent URL is shop-specific — Connect asks for the domain first. */
const SHOP_PLATFORMS = new Set(["shopify", "amazon_seller"]);

async function post(path: string, body?: unknown): Promise<{ success: boolean; data?: unknown; error?: string }> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  return res.json();
}

export function ConnectorCard({
  connector: c,
  app,
  isAdmin,
  crmCallbackUrl,
  autoOpenBind,
}: {
  connector: ConnectorView;
  app: OAuthAppView | null;
  isAdmin: boolean;
  crmCallbackUrl: string;
  autoOpenBind: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("connectors");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  async function startOAuth(shop?: string) {
    setBusy(true);
    setErr(null);
    const json = await post(`/api/v1/connectors/${c.platform}/authorize`, shop ? { shop } : {});
    if (!json.success) {
      setBusy(false);
      setErr(json.error ?? "failed");
      return;
    }
    window.location.assign((json.data as { url: string }).url);
  }

  async function disconnect() {
    if (!window.confirm(t("confirmDisconnect", { label: c.label }))) return;
    setBusy(true);
    setErr(null);
    const res = await fetch(`/api/v1/connectors/${c.platform}`, { method: "DELETE" });
    const json = await res.json();
    setBusy(false);
    if (!json.success) {
      setErr(json.error ?? "failed");
      return;
    }
    router.refresh();
  }

  const statusBadge = c.connected ? (
    c.needsAccount ? (
      <Badge variant="outline" className="border-transparent bg-warning-tint text-warning">{t("needsAccount")}</Badge>
    ) : (
      <Badge>{t("connected")}</Badge>
    )
  ) : (
    <Badge variant="outline">{t("notConnected")}</Badge>
  );

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{c.label}</p>
          <p className="truncate text-xs text-muted-foreground">{c.description}</p>
        </div>
        {statusBadge}
      </div>

      <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="uppercase">{c.category}</span>
        {c.lastSyncAt && <span>· {t("lastSync")} {new Date(c.lastSyncAt).toLocaleString()}</span>}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!c.connected && c.mode === "oauth" && (
          SHOP_PLATFORMS.has(c.platform) ? (
            <ShopConnectDialog label={c.label} busy={busy} onConnect={startOAuth} />
          ) : (
            <Button size="sm" onClick={() => startOAuth()} disabled={busy || !c.oauthReady}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
              {t("connect")}
            </Button>
          )
        )}
        {!c.connected && c.mode !== "oauth" && (
          <CredentialsConnectDialog connector={c} />
        )}
        {c.connected && c.needsAccount && (
          <AccountBindDialog platform={c.platform} label={c.label} autoOpen={autoOpenBind} />
        )}
        {c.connected && (
          <Button size="sm" variant="outline" onClick={disconnect} disabled={busy}>
            <Unplug className="h-4 w-4" />
            {t("disconnect")}
          </Button>
        )}
        {isAdmin && c.mode === "oauth" && (
          <Button size="sm" variant="ghost" onClick={() => setShowSettings((s) => !s)}>
            {showSettings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {t("oauthSettings")}
          </Button>
        )}
      </div>

      {!c.connected && c.mode === "oauth" && !c.oauthReady && (
        <p className="mt-2 text-xs text-warning">{t("noApp")}</p>
      )}
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}

      {isAdmin && c.mode === "oauth" && showSettings && (
        <OAuthAppSettings platform={c.platform} app={app} crmCallbackUrl={crmCallbackUrl} />
      )}
    </div>
  );
}

/** Shopify / Amazon Seller: ask for the shop domain, then start OAuth. */
function ShopConnectDialog({
  label, busy, onConnect,
}: { label: string; busy: boolean; onConnect: (shop: string) => void }) {
  const t = useTranslations("connectors");
  const [open, setOpen] = useState(false);
  const [shop, setShop] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plug className="h-4 w-4" />{t("connect")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{t("connectTo", { label })}</DialogTitle></DialogHeader>
        <div className="space-y-1">
          <Label className="text-xs">{t("shopDomain")}</Label>
          <Input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="my-store.myshopify.com" />
        </div>
        <DialogFooter>
          <Button size="sm" disabled={busy || !shop.trim()} onClick={() => onConnect(shop.trim())}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("connect")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** apikey/config platforms: render the catalog's credential fields. */
function CredentialsConnectDialog({ connector: c }: { connector: ConnectorView }) {
  const router = useRouter();
  const t = useTranslations("connectors");
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setErr(null);
    const credentials: Record<string, string> = {};
    for (const f of c.fields) {
      const v = (vals[f.key] ?? c.values?.[f.key] ?? "").trim();
      if (v) credentials[f.key] = v;
    }
    const json = await post(`/api/v1/connectors/${c.platform}/connect`, { credentials });
    setBusy(false);
    if (!json.success) {
      setErr(json.error ?? "failed");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plug className="h-4 w-4" />{t("connect")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t("connectTo", { label: c.label })}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {c.fields.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label className="text-xs">{f.label ?? f.key}</Label>
              <Input
                type={f.secret ? "password" : "text"}
                value={vals[f.key] ?? c.values?.[f.key] ?? ""}
                onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className="font-mono text-xs"
              />
            </div>
          ))}
          {c.fields.length === 0 && <p className="text-xs text-muted-foreground">{t("noFields")}</p>}
        </div>
        {err && <p className="text-xs text-danger">{err}</p>}
        <DialogFooter>
          <Button size="sm" onClick={connect} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("connect")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ad platforms: a Google/Meta login reaches several ad accounts — pick the one to ingest. */
function AccountBindDialog({
  platform, label, autoOpen,
}: { platform: string; label: string; autoOpen: boolean }) {
  const router = useRouter();
  const t = useTranslations("connectors");
  const [open, setOpen] = useState(autoOpen);
  const [accounts, setAccounts] = useState<Array<{ id: string; name?: string; currency?: string }> | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open || accounts !== null) return;
    fetch(`/api/v1/connectors/${platform}/accounts`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error(json.error);
        const d = json.data as { accounts?: Array<{ id: string; name?: string; currency?: string }>; error?: string };
        if (d.error) setErr(d.error);
        setAccounts(d.accounts ?? []);
      })
      .catch((e) => { setErr(String(e?.message ?? e)); setAccounts([]); });
  }, [open, accounts, platform]);

  async function bind() {
    if (!picked) return;
    setBusy(true);
    setErr(null);
    const json = await post(`/api/v1/connectors/${platform}/bind`, { account_ids: [picked] });
    setBusy(false);
    if (!json.success) {
      setErr(json.error ?? "failed");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary">{t("chooseAccount")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t("chooseAccountFor", { label })}</DialogTitle></DialogHeader>
        {accounts === null && <Loader2 className="mx-auto my-4 h-5 w-5 animate-spin" />}
        {accounts !== null && (
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {accounts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setPicked(a.id)}
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${
                  picked === a.id ? "border-primary bg-primary/5" : "hover:bg-muted"
                }`}
              >
                <span className="truncate">{a.name || a.id}</span>
                <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                  {a.id}{a.currency ? ` · ${a.currency}` : ""}
                </span>
              </button>
            ))}
            {accounts.length === 0 && !err && (
              <p className="py-4 text-center text-xs text-muted-foreground">{t("noAccounts")}</p>
            )}
          </div>
        )}
        {err && <p className="text-xs text-danger">{err}</p>}
        <DialogFooter>
          <Button size="sm" onClick={bind} disabled={busy || !picked}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("bindAccount")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Admin: bring-your-own OAuth app for a platform. Redirect mode decides which
 * callback URL the admin must register in the provider's developer console:
 * Meerkats' own callback (managed) or this CRM's /connect/callback.
 */
function OAuthAppSettings({
  platform, app, crmCallbackUrl,
}: { platform: string; app: OAuthAppView | null; crmCallbackUrl: string }) {
  const router = useRouter();
  const t = useTranslations("connectors");
  const own = app?.source === "own";
  const [clientId, setClientId] = useState(own ? app?.clientId ?? "" : "");
  const [clientSecret, setClientSecret] = useState("");
  const [developerToken, setDeveloperToken] = useState(own ? app?.developerToken ?? "" : "");
  const [appId, setAppId] = useState(own ? app?.appId ?? "" : "");
  const [redirectMode, setRedirectMode] = useState<"meerkats" | "crm">(
    own && app?.redirectUri === crmCallbackUrl ? "crm" : "meerkats",
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/v1/connectors/${platform}/oauth-app`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
        ...(clientSecret.trim() ? { clientSecret } : {}),
        ...(developerToken.trim() ? { developerToken } : {}),
        ...(appId.trim() ? { appId } : {}),
        redirectMode,
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (!json.success) {
      setMsg(json.error ?? "failed");
      return;
    }
    setClientSecret("");
    setMsg(t("saved"));
    router.refresh();
  }

  async function remove() {
    if (!window.confirm(t("confirmRemoveApp"))) return;
    setBusy(true);
    const res = await fetch(`/api/v1/connectors/${platform}/oauth-app`, { method: "DELETE" });
    const json = await res.json();
    setBusy(false);
    if (!json.success) {
      setMsg(json.error ?? "failed");
      return;
    }
    router.refresh();
  }

  const registerUrl = redirectMode === "crm" ? crmCallbackUrl : app?.expectedCallbackUrl ?? "";

  return (
    <div className="mt-3 space-y-3 rounded-lg border bg-muted/30 p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">{t("ownApp")}</p>
        <Badge variant="outline">
          {own ? t("source.own") : app?.configured ? t("source.global") : t("source.none")}
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">{t("clientId")}</Label>
          <Input value={clientId} onChange={(e) => setClientId(e.target.value)} className="font-mono text-xs" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("clientSecret")}</Label>
          <Input
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            placeholder={own ? t("secretKept") : ""}
            className="font-mono text-xs"
          />
        </div>
        {platform === "google" && (
          <div className="space-y-1">
            <Label className="text-xs">{t("developerToken")}</Label>
            <Input value={developerToken} onChange={(e) => setDeveloperToken(e.target.value)} className="font-mono text-xs" />
          </div>
        )}
        {platform === "amazon_seller" && (
          <div className="space-y-1">
            <Label className="text-xs">{t("appId")}</Label>
            <Input value={appId} onChange={(e) => setAppId(e.target.value)} className="font-mono text-xs" />
          </div>
        )}
      </div>

      <div className="space-y-1">
        <Label className="text-xs">{t("redirectMode")}</Label>
        <div className="flex gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              checked={redirectMode === "meerkats"}
              onChange={() => setRedirectMode("meerkats")}
            />
            {t("redirectMeerkats")}
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={redirectMode === "crm"} onChange={() => setRedirectMode("crm")} />
            {t("redirectCrm")}
          </label>
        </div>
        {registerUrl && (
          <p className="break-all text-[11px] text-muted-foreground">
            {t("registerUrl")}: <code>{registerUrl}</code>
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" onClick={save} disabled={busy || !clientId.trim()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("save")}
        </Button>
        {own && (
          <Button size="sm" variant="outline" onClick={remove} disabled={busy}>
            {t("removeApp")}
          </Button>
        )}
        {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
      </div>
    </div>
  );
}
