"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CONTACT_STATUSES, DEAL_STAGES, ORG_STAGES } from "@/lib/stages";

/*
 * CRM create/edit dialogs. Pattern (same as pharma): client component →
 * fetch /api/v1/... → check the { success, data | error } envelope →
 * toast + router.refresh().
 */

export type Opt = { id: string; label: string };
const NONE = "__none";

export function useApi() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  async function call<T = unknown>(url: string, method: string, body?: unknown): Promise<T | null> {
    setSaving(true);
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setSaving(false);
    if (!json?.success) {
      toast.error(json?.error ?? "Request failed");
      return null;
    }
    startTransition(() => router.refresh());
    return json.data as T;
  }
  return { call, busy: saving || pending, router };
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className ?? "space-y-1.5"}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function OptSelect({ value, onChange, options, placeholder }: { value: string | null | undefined; onChange: (v: string | null) => void; options: Opt[]; placeholder: string }) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function EnumSelect({ value, onChange, values, label }: { value: string; onChange: (v: string) => void; values: readonly string[]; label: (v: string) => string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {values.map((v) => (
          <SelectItem key={v} value={v}>
            {label(v)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Trigger({ edit, label }: { edit: boolean; label: string }) {
  return edit ? (
    <Button size="sm" variant="outline">
      <Pencil className="h-4 w-4" /> {label}
    </Button>
  ) : (
    <Button size="sm">
      <Plus className="h-4 w-4" /> {label}
    </Button>
  );
}

const blank = (v: unknown) => (v === "" || v === undefined ? undefined : v);

// ── organizations ────────────────────────────────────────────────────────────
type OrgForm = {
  name: string;
  domain: string;
  website: string;
  industry: string;
  employeeRange: string;
  linkedinUrl: string;
  phone: string;
  city: string;
  country: string;
  description: string;
  stage: string;
  source: string;
  ownerId: string | null;
};

export function OrganizationDialog({ id, initial, users }: { id?: string; initial?: Partial<OrgForm>; users: Opt[] }) {
  const t = useTranslations("crm.org");
  const ts = useTranslations("crm.stages.org");
  const tc = useTranslations("common");
  const { call, busy } = useApi();
  const [open, setOpen] = useState(false);
  const empty: OrgForm = { name: "", domain: "", website: "", industry: "", employeeRange: "", linkedinUrl: "", phone: "", city: "", country: "", description: "", stage: "prospect", source: "", ownerId: null };
  const [f, setF] = useState<OrgForm>({ ...empty, ...initial });
  const set = (k: keyof OrgForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit() {
    const body = {
      name: f.name,
      domain: blank(f.domain),
      website: blank(f.website),
      industry: blank(f.industry),
      employeeRange: blank(f.employeeRange),
      linkedinUrl: blank(f.linkedinUrl),
      phone: blank(f.phone),
      address: f.city || f.country ? { city: blank(f.city), country: blank(f.country) } : undefined,
      description: blank(f.description),
      stage: f.stage,
      source: blank(f.source),
      ownerId: f.ownerId,
    };
    const out = await call<{ id: string }>(id ? `/api/v1/organizations/${id}` : "/api/v1/organizations", id ? "PATCH" : "POST", body);
    if (out) {
      setOpen(false);
      if (!id) setF(empty);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <span>
          <Trigger edit={!!id} label={id ? tc("edit") : t("new")} />
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{id ? t("edit") : t("new")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("name")} className="space-y-1.5 sm:col-span-2">
            <Input value={f.name} onChange={set("name")} autoFocus />
          </Field>
          <Field label={t("domain")}>
            <Input value={f.domain} onChange={set("domain")} placeholder="acme.com" />
          </Field>
          <Field label={t("website")}>
            <Input value={f.website} onChange={set("website")} placeholder="https://" />
          </Field>
          <Field label={t("industry")}>
            <Input value={f.industry} onChange={set("industry")} />
          </Field>
          <Field label={t("size")}>
            <EnumSelect value={f.employeeRange || "unknown"} onChange={(v) => setF({ ...f, employeeRange: v === "unknown" ? "" : v })} values={["unknown", "1-10", "11-50", "51-200", "201-1000", "1000+"]} label={(v) => (v === "unknown" ? "—" : v)} />
          </Field>
          <Field label={t("stage")}>
            <EnumSelect value={f.stage} onChange={(v) => setF({ ...f, stage: v })} values={ORG_STAGES} label={(v) => ts(v)} />
          </Field>
          <Field label={t("owner")}>
            <OptSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={users} placeholder={tc("unassigned")} />
          </Field>
          <Field label={t("city")}>
            <Input value={f.city} onChange={set("city")} />
          </Field>
          <Field label={t("country")}>
            <Input value={f.country} onChange={set("country")} />
          </Field>
          <Field label={t("phone")}>
            <Input value={f.phone} onChange={set("phone")} />
          </Field>
          <Field label={t("linkedin")}>
            <Input value={f.linkedinUrl} onChange={set("linkedinUrl")} />
          </Field>
          <Field label={t("source")}>
            <Input value={f.source} onChange={set("source")} placeholder="inbound, referral…" />
          </Field>
          <Field label={t("description")} className="space-y-1.5 sm:col-span-2">
            <Textarea value={f.description} onChange={set("description")} rows={3} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy || !f.name.trim()}>
            {busy ? tc("saving") : id ? tc("save") : tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── contacts ─────────────────────────────────────────────────────────────────
type ContactForm = {
  firstName: string;
  lastName: string;
  email: string;
  otherEmails: string;
  title: string;
  phone: string;
  linkedinUrl: string;
  organizationId: string | null;
  status: string;
  source: string;
  ownerId: string | null;
};

export function ContactDialog({ id, initial, orgs, users }: { id?: string; initial?: Partial<ContactForm>; orgs: Opt[]; users: Opt[] }) {
  const t = useTranslations("crm.contact");
  const ts = useTranslations("crm.stages.contact");
  const tc = useTranslations("common");
  const { call, busy } = useApi();
  const [open, setOpen] = useState(false);
  const empty: ContactForm = { firstName: "", lastName: "", email: "", otherEmails: "", title: "", phone: "", linkedinUrl: "", organizationId: null, status: "lead", source: "", ownerId: null };
  const [f, setF] = useState<ContactForm>({ ...empty, ...initial });
  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit() {
    const body = {
      firstName: f.firstName,
      lastName: f.lastName,
      email: f.email,
      otherEmails: f.otherEmails.split(",").map((x) => x.trim()).filter(Boolean),
      title: blank(f.title),
      phone: blank(f.phone),
      linkedinUrl: blank(f.linkedinUrl),
      // undefined lets the server attach the org from the email domain on create
      organizationId: id ? f.organizationId : (f.organizationId ?? undefined),
      status: f.status,
      source: blank(f.source),
      ownerId: f.ownerId,
    };
    const out = await call(id ? `/api/v1/contacts/${id}` : "/api/v1/contacts", id ? "PATCH" : "POST", body);
    if (out) {
      setOpen(false);
      if (!id) setF({ ...empty, organizationId: initial?.organizationId ?? null });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <span>
          <Trigger edit={!!id} label={id ? tc("edit") : t("new")} />
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{id ? t("edit") : t("new")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("firstName")}>
            <Input value={f.firstName} onChange={set("firstName")} autoFocus />
          </Field>
          <Field label={t("lastName")}>
            <Input value={f.lastName} onChange={set("lastName")} />
          </Field>
          <Field label={t("email")} className="space-y-1.5 sm:col-span-2">
            <Input type="email" value={f.email} onChange={set("email")} />
            <p className="text-caption text-ink-muted">{t("emailHelp")}</p>
          </Field>
          <Field label={t("otherEmails")} className="space-y-1.5 sm:col-span-2">
            <Input value={f.otherEmails} onChange={set("otherEmails")} placeholder="jane@personal.com, j.doe@acme.io" />
          </Field>
          <Field label={t("organization")}>
            <OptSelect value={f.organizationId} onChange={(v) => setF({ ...f, organizationId: v })} options={orgs} placeholder={id ? t("noOrg") : t("orgFromDomain")} />
          </Field>
          <Field label={t("title")}>
            <Input value={f.title} onChange={set("title")} />
          </Field>
          <Field label={t("phone")}>
            <Input value={f.phone} onChange={set("phone")} />
          </Field>
          <Field label={t("linkedin")}>
            <Input value={f.linkedinUrl} onChange={set("linkedinUrl")} />
          </Field>
          <Field label={t("status")}>
            <EnumSelect value={f.status} onChange={(v) => setF({ ...f, status: v })} values={CONTACT_STATUSES} label={(v) => ts(v)} />
          </Field>
          <Field label={t("owner")}>
            <OptSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={users} placeholder={tc("unassigned")} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy || !(f.firstName.trim() || f.email.trim())}>
            {busy ? tc("saving") : id ? tc("save") : tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── deals ────────────────────────────────────────────────────────────────────
type DealForm = {
  name: string;
  organizationId: string | null;
  primaryContactId: string | null;
  stage: string;
  amount: string;
  currency: string;
  probability: string;
  expectedCloseDate: string;
  description: string;
  ownerId: string | null;
};

export function DealDialog({ id, initial, orgs, contacts, users }: { id?: string; initial?: Partial<DealForm>; orgs: Opt[]; contacts: Opt[]; users: Opt[] }) {
  const t = useTranslations("crm.deal");
  const ts = useTranslations("crm.stages.deal");
  const tc = useTranslations("common");
  const { call, busy } = useApi();
  const [open, setOpen] = useState(false);
  const empty: DealForm = { name: "", organizationId: null, primaryContactId: null, stage: "discovery", amount: "", currency: "USD", probability: "", expectedCloseDate: "", description: "", ownerId: null };
  const [f, setF] = useState<DealForm>({ ...empty, ...initial });
  const set = (k: keyof DealForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit() {
    const body = {
      name: f.name,
      organizationId: f.organizationId,
      primaryContactId: f.primaryContactId,
      ...(id ? {} : { stage: f.stage }),
      amount: f.amount === "" ? undefined : Number(f.amount),
      currency: f.currency || "USD",
      probability: f.probability === "" ? undefined : Number(f.probability),
      expectedCloseDate: f.expectedCloseDate || undefined,
      description: blank(f.description),
      ownerId: f.ownerId,
    };
    const out = await call(id ? `/api/v1/deals/${id}` : "/api/v1/deals", id ? "PATCH" : "POST", body);
    if (out) {
      setOpen(false);
      if (!id) setF({ ...empty, organizationId: initial?.organizationId ?? null, primaryContactId: initial?.primaryContactId ?? null });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <span>
          <Trigger edit={!!id} label={id ? tc("edit") : t("new")} />
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{id ? t("edit") : t("new")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("name")} className="space-y-1.5 sm:col-span-2">
            <Input value={f.name} onChange={set("name")} autoFocus placeholder="Acme — annual plan" />
          </Field>
          <Field label={t("organization")}>
            <OptSelect value={f.organizationId} onChange={(v) => setF({ ...f, organizationId: v })} options={orgs} placeholder={t("noOrg")} />
          </Field>
          <Field label={t("contact")}>
            <OptSelect value={f.primaryContactId} onChange={(v) => setF({ ...f, primaryContactId: v })} options={contacts} placeholder={t("noContact")} />
          </Field>
          {!id && (
            <Field label={t("stage")}>
              <EnumSelect value={f.stage} onChange={(v) => setF({ ...f, stage: v })} values={DEAL_STAGES.filter((s) => s !== "lost")} label={(v) => ts(v)} />
            </Field>
          )}
          <Field label={t("owner")}>
            <OptSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={users} placeholder={tc("unassigned")} />
          </Field>
          <div className="grid grid-cols-[1fr_88px] gap-2">
            <Field label={t("amount")}>
              <Input type="number" min={0} value={f.amount} onChange={set("amount")} />
            </Field>
            <Field label={t("currency")}>
              <Input value={f.currency} maxLength={3} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} />
            </Field>
          </div>
          <Field label={t("probability")}>
            <Input type="number" min={0} max={100} value={f.probability} onChange={set("probability")} placeholder={t("probabilityHint")} />
          </Field>
          <Field label={t("closeDate")}>
            <Input type="date" value={f.expectedCloseDate} onChange={set("expectedCloseDate")} />
          </Field>
          <Field label={t("description")} className="space-y-1.5 sm:col-span-2">
            <Textarea value={f.description} onChange={set("description")} rows={3} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy || !f.name.trim()}>
            {busy ? tc("saving") : id ? tc("save") : tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Stage picker on a deal; marking lost asks for the reason. */
export function DealStageSelect({ dealId, stage, compact }: { dealId: string; stage: string; compact?: boolean }) {
  const t = useTranslations("crm.deal");
  const ts = useTranslations("crm.stages.deal");
  const { call, busy } = useApi();
  async function change(next: string) {
    if (next === stage) return;
    let lostReason: string | undefined;
    if (next === "lost") {
      lostReason = prompt(t("lostReasonPrompt")) ?? undefined;
      if (!lostReason) return;
    }
    const out = await call(`/api/v1/deals/${dealId}/stage`, "POST", { stage: next, lostReason });
    if (out) toast.success(t("movedTo", { stage: ts(next) }));
  }
  return (
    <Select value={stage} onValueChange={change} disabled={busy}>
      <SelectTrigger className={compact ? "h-7 w-auto gap-1 rounded-full px-2.5 text-caption" : "w-44"} aria-label={t("stage")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DEAL_STAGES.map((s) => (
          <SelectItem key={s} value={s}>
            {ts(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Generic enum field (org stage, contact status) PATCHed in place. */
export function InlineEnumSelect({ endpoint, field, value, values, ns }: { endpoint: string; field: string; value: string; values: readonly string[]; ns: "org" | "contact" }) {
  const ts = useTranslations(`crm.stages.${ns}`);
  const { call, busy } = useApi();
  return (
    <Select value={value} onValueChange={(v) => v !== value && void call(endpoint, "PATCH", { [field]: v })} disabled={busy}>
      <SelectTrigger className="h-7 w-auto gap-1 rounded-full px-2.5 text-caption">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {values.map((v) => (
          <SelectItem key={v} value={v}>
            {ts(v)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ── activity + tasks ─────────────────────────────────────────────────────────
export function LogActivityForm({ recordType, recordId }: { recordType: "organization" | "contact" | "deal"; recordId: string }) {
  const t = useTranslations("crm.activity");
  const { call, busy } = useApi();
  const [kind, setKind] = useState<"note" | "call" | "email">("note");
  const [body, setBody] = useState("");
  async function submit() {
    const out = await call("/api/v1/activities", "POST", { recordType, recordId, kind, body });
    if (out) setBody("");
  }
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-4 shadow-card">
      <div className="flex gap-1">
        {(["note", "call", "email"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`h-7 rounded-full px-3 text-caption font-medium ${kind === k ? "bg-action text-on-action" : "text-ink hover:bg-line"}`}
          >
            {t(`kinds.${k}`)}
          </button>
        ))}
      </div>
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t(`placeholder.${kind}`)} rows={3} />
      <div className="flex justify-end">
        <Button size="sm" onClick={submit} disabled={busy || !body.trim()}>
          {t("log")}
        </Button>
      </div>
    </div>
  );
}

export function TaskToggle({ id, done, title }: { id: string; done: boolean; title: string }) {
  const { call, busy } = useApi();
  return (
    <input
      type="checkbox"
      aria-label={title}
      className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[var(--action)]"
      checked={done}
      disabled={busy}
      onChange={(e) => void call(`/api/v1/tasks/${id}`, "PATCH", { done: e.target.checked })}
    />
  );
}

export function NewTaskForm({ recordType, recordId, meetingId, users, defaultOwnerId }: { recordType?: "organization" | "contact" | "deal"; recordId?: string; meetingId?: string; users: Opt[]; defaultOwnerId?: string | null }) {
  const t = useTranslations("crm.task");
  const tc = useTranslations("common");
  const { call, busy } = useApi();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [ownerId, setOwnerId] = useState<string | null>(defaultOwnerId ?? null);
  async function submit() {
    const out = await call("/api/v1/tasks", "POST", { title, recordType, recordId, meetingId, dueDate: dueDate || undefined, ownerId: ownerId ?? undefined });
    if (out) {
      setTitle("");
      setDueDate("");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input className="h-8 min-w-48 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("placeholder")} onKeyDown={(e) => e.key === "Enter" && title.trim() && void submit()} />
      <Input className="h-8 w-36" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label={t("due")} />
      <div className="w-36">
        <OptSelect value={ownerId} onChange={setOwnerId} options={users} placeholder={tc("me")} />
      </div>
      <Button size="sm" variant="outline" onClick={submit} disabled={busy || !title.trim()}>
        <Plus className="h-4 w-4" /> {t("add")}
      </Button>
    </div>
  );
}

// ── meetings ─────────────────────────────────────────────────────────────────
/** Unmatched attendee → link to an existing contact (alias remembered) or create one. */
export function AttendeeLinker({ meetingId, email, contacts, orgs }: { meetingId: string; email: string; contacts: Opt[]; orgs: Opt[] }) {
  const t = useTranslations("crm.meeting");
  const { call, busy } = useApi();
  const [contactId, setContactId] = useState<string | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-56">
        <OptSelect value={contactId} onChange={setContactId} options={contacts} placeholder={t("pickContact")} />
      </div>
      {contactId ? (
        <Button size="xs" onClick={() => void call(`/api/v1/meetings/${meetingId}/attendees`, "POST", { email, contactId })} disabled={busy}>
          {t("link")}
        </Button>
      ) : (
        <>
          <div className="w-48">
            <OptSelect value={orgId} onChange={setOrgId} options={orgs} placeholder={t("orgFromDomain")} />
          </div>
          <Button size="xs" variant="outline" onClick={() => void call(`/api/v1/meetings/${meetingId}/attendees`, "POST", { email, create: { organizationId: orgId ?? undefined } })} disabled={busy}>
            {t("createContact")}
          </Button>
        </>
      )}
    </div>
  );
}

export function MeetingLinks({ meetingId, dealId, organizationId, deals, orgs }: { meetingId: string; dealId: string | null; organizationId: string | null; deals: Opt[]; orgs: Opt[] }) {
  const t = useTranslations("crm.meeting");
  const { call } = useApi();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("organization")}>
        <OptSelect value={organizationId} onChange={(v) => void call(`/api/v1/meetings/${meetingId}`, "PATCH", { organizationId: v })} options={orgs} placeholder={t("noOrg")} />
      </Field>
      <Field label={t("deal")}>
        <OptSelect value={dealId} onChange={(v) => void call(`/api/v1/meetings/${meetingId}`, "PATCH", { dealId: v })} options={deals} placeholder={t("noDeal")} />
      </Field>
    </div>
  );
}
