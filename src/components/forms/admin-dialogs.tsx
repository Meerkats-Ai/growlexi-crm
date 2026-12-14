"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json().catch(() => ({ success: false, error: "Network error" }));
}

export function NewUserDialog() {
  const t = useTranslations("forms.newUser");
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "rep" });

  async function submit() {
    setSaving(true);
    const json = await send("/api/v1/users", "POST", form);
    setSaving(false);
    if (!json.success) return setError(json.error);
    setOpen(false);
    setForm({ name: "", email: "", role: "rep" });
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4" /> {t("trigger")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("title")}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("name")}</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>{t("email")}</Label>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>{t("role")}</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="rep">{t("roleRep")}</SelectItem>
                <SelectItem value="manager">{t("roleManager")}</SelectItem>
                <SelectItem value="admin">{t("roleAdmin")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={saving || !form.name || !form.email}>{saving ? tc("saving") : tc("create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Create a crm_live_ key for Meerkats automations (shown once). */
export function NewApiKeyDialog() {
  const t = useTranslations("admin.apiKeys");
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Meerkats automations");
  const [write, setWrite] = useState(true);
  const [raw, setRaw] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const json = await send("/api/v1/admin/api-keys", "POST", { name, scopes: write ? ["read", "write"] : ["read"] });
    if (!json.success) return setError(json.error);
    setRaw(json.data.key);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setRaw(null); setError(null); } }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><KeyRound className="h-4 w-4" /> {t("create")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("create")}</DialogTitle>
          <DialogDescription>{t("createDesc")}</DialogDescription>
        </DialogHeader>
        {raw ? (
          <div className="space-y-3">
            <p className="text-body-sm text-warning">{t("shownOnce")}</p>
            <div className="flex gap-2">
              <Input readOnly value={raw} className="font-mono text-xs" />
              <Button size="icon" variant="outline" onClick={() => { void navigator.clipboard.writeText(raw); toast.success(t("copied")); }} aria-label={t("copy")}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("name")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-body-sm">
              <Checkbox checked={write} onCheckedChange={(v) => setWrite(v === true)} /> {t("write")}
            </label>
            {error && <p className="text-sm text-danger">{error}</p>}
          </div>
        )}
        <DialogFooter>
          {raw ? <Button onClick={() => setOpen(false)}>{tc("done")}</Button> : <Button onClick={submit} disabled={!name}>{tc("create")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RevokeApiKeyButton({ id }: { id: string }) {
  const t = useTranslations("admin.apiKeys");
  const router = useRouter();
  return (
    <Button
      size="xs"
      variant="ghost"
      onClick={async () => {
        if (!confirm(t("revokeConfirm"))) return;
        const json = await send(`/api/v1/admin/api-keys/${id}`, "DELETE");
        if (!json.success) toast.error(json.error);
        router.refresh();
      }}
    >
      {t("revoke")}
    </Button>
  );
}

/** CRM matching behaviour (auto-create contacts/orgs from meeting attendees, internal domains). */
export function CrmSettingsForm({ initial }: { initial: { autoCreateContacts: boolean; autoCreateOrgs: boolean; internalDomains: string[]; fathomActionItemsToTasks: boolean } }) {
  const t = useTranslations("admin.crmSettings");
  const tc = useTranslations("common");
  const [form, setForm] = useState({ ...initial, domains: initial.internalDomains.join(", ") });
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    const json = await send("/api/v1/settings/crm", "PUT", {
      autoCreateContacts: form.autoCreateContacts,
      autoCreateOrgs: form.autoCreateOrgs,
      fathomActionItemsToTasks: form.fathomActionItemsToTasks,
      internalDomains: form.domains.split(",").map((d) => d.trim()).filter(Boolean),
    });
    setSaving(false);
    if (json.success) toast.success(t("saved"));
    else toast.error(json.error);
  }
  const toggle = (k: "autoCreateContacts" | "autoCreateOrgs" | "fathomActionItemsToTasks") => (
    <label className="flex items-start gap-2 text-body-sm">
      <Checkbox className="mt-0.5" checked={form[k]} onCheckedChange={(v) => setForm({ ...form, [k]: v === true })} />
      <span>
        <span className="text-ink">{t(`${k}.label`)}</span>
        <span className="block text-caption text-ink-muted">{t(`${k}.help`)}</span>
      </span>
    </label>
  );
  return (
    <div className="space-y-4">
      {toggle("autoCreateContacts")}
      {toggle("autoCreateOrgs")}
      {toggle("fathomActionItemsToTasks")}
      <div className="space-y-1.5">
        <Label>{t("internalDomains")}</Label>
        <Input value={form.domains} placeholder="growlexi.com" onChange={(e) => setForm({ ...form, domains: e.target.value })} />
        <p className="text-caption text-ink-muted">{t("internalDomainsHelp")}</p>
      </div>
      <Button size="sm" onClick={save} disabled={saving}>{saving ? tc("saving") : tc("save")}</Button>
    </div>
  );
}
