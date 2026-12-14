"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type EventDef = { key: string; description: string; enabled: boolean; custom: boolean };

/** One catalog/custom event card: webhook toggle (+ delete for custom). */
export function EventDefinitionCard({ def, canEdit }: { def: EventDef; canEdit: boolean }) {
  const router = useRouter();
  const t = useTranslations("events.defs");
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(def.enabled);

  async function toggle(next: boolean) {
    setBusy(true);
    setEnabled(next); // optimistic
    const res = await fetch(`/api/v1/events/definitions/${encodeURIComponent(def.key)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    if (!res?.ok) setEnabled(!next); // revert on failure
    setBusy(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm(t("deleteConfirm", { key: def.key }))) return;
    setBusy(true);
    await fetch(`/api/v1/events/definitions/${encodeURIComponent(def.key)}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className={`rounded-md border p-2 ${enabled ? "" : "opacity-60"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <code className="text-xs font-medium">{def.key}</code>
            {def.custom && <Badge variant="outline" className="h-4 px-1 text-[9px]">{t("customTag")}</Badge>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{def.description || t("noDescription")}</p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-1">
            {def.custom && (
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0" disabled={busy} onClick={remove}>
                <Trash2 className="h-3 w-3 text-danger" />
              </Button>
            )}
            <Switch checked={enabled} disabled={busy} onCheckedChange={toggle} title={t("toggleTitle")} />
          </div>
        )}
      </div>
      {!enabled && <p className="mt-1 text-[10px] text-warning">{t("disabledHint")}</p>}
    </div>
  );
}

/** Admin: webhook URL + secret from the dashboard (DB wins over env — no redeploy). */
export function WebhookSettingsCard({
  view,
  canEdit,
}: {
  view: { url: string | null; secretSet: boolean; source: "db" | "env" | "none" };
  canEdit: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("events.webhook");
  const [url, setUrl] = useState(view.url ?? "");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/v1/events/webhook-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, ...(secret.trim() ? { secret } : {}) }),
    });
    const json = await res.json();
    setBusy(false);
    if (!json.success) {
      setMsg(json.error);
      return;
    }
    setSecret("");
    setMsg(t("saved"));
    router.refresh();
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">{t("title")}</p>
          <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Badge variant={view.source === "none" ? "destructive" : "outline"}>
          {t(`source.${view.source}`)}
        </Badge>
      </div>
      {canEdit && (
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_280px_auto]">
          <div className="space-y-1">
            <Label className="text-xs">{t("url")}</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)}
              placeholder="https://o-api.meerkats.ai/webhooks/dlt/crm/<projectId>" className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("secret")}</Label>
            <Input type="password" value={secret} onChange={(e) => setSecret(e.target.value)}
              placeholder={view.secretSet ? t("secretSet") : t("secretUnset")} className="font-mono text-xs" />
          </div>
          <div className="flex items-end">
            <Button size="sm" onClick={save} disabled={busy || !url.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("save")}
            </Button>
          </div>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
