"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Entities with a real table → record picker; the id lands in the payload
 *  and the publisher attaches the FULL record + change log at delivery. */
const RECORD_ENTITIES = ["organization", "contact", "deal", "meeting", "task"] as const;
const OTHER_ENTITIES = ["shipment", "invoice", "payment", "training"] as const;
const ACTIONS = [
  "created", "updated", "deleted", "stage_changed", "completed", "submitted",
  "delivered", "confirmed", "cancelled", "overdue", "logged",
] as const;
const CUSTOM = "__custom";

/** payload id field per entity. */
const ID_FIELD: Record<string, string> = {
  organization: "organizationId", contact: "contactId", deal: "dealId",
  meeting: "meetingId", task: "taskId",
};

type RecordOpt = { id: string; label: string };

/**
 * "Add event": ENTITY + ACTION + pick the RECORD. No payload editing — the
 * system sends the full record + change log as the data; unknown
 * combinations are auto-defined and delivered in one step.
 */
export function EmitEventDialog(_props: { catalog?: unknown }) {
  const router = useRouter();
  const t = useTranslations("events.emit");
  const [open, setOpen] = useState(false);
  const [entity, setEntity] = useState<string>("");
  const [entityCustom, setEntityCustom] = useState("");
  const [action, setAction] = useState<string>("");
  const [actionCustom, setActionCustom] = useState("");
  const [records, setRecords] = useState<RecordOpt[]>([]);
  const [recordId, setRecordId] = useState("");
  const [search, setSearch] = useState("");
  const [loadingRecords, setLoadingRecords] = useState(false);
  // non-table entities may still LINK an organization/contact/deal record
  const [linkType, setLinkType] = useState<string>("");
  // stage_changed carries the transition — ANY string is allowed (free text)
  const [fromStage, setFromStage] = useState("");
  const [toStage, setToStage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  const entityVal = entity === CUSTOM ? slug(entityCustom) : entity;
  const actionVal = action === CUSTOM ? slug(actionCustom) : action;
  const eventKey = entityVal && actionVal ? `crm.${entityVal}.${actionVal}` : "";

  const hasOwnRecords = (RECORD_ENTITIES as readonly string[]).includes(entity);
  const pickerEntity = hasOwnRecords ? entity : linkType; // what the picker lists

  // load records whenever the picker target or search changes
  useEffect(() => {
    if (!pickerEntity) return; // nothing to list; the render below ignores stale records
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingRecords(true);
      try {
        const res = await fetch(
          `/api/v1/events/records?entity=${encodeURIComponent(pickerEntity)}${search ? `&q=${encodeURIComponent(search)}` : ""}`,
          { signal: ctl.signal },
        );
        const json = await res.json();
        setRecords(json.success ? (json.data as RecordOpt[]) : []);
      } catch {
        /* aborted / failed — keep old list */
      } finally {
        setLoadingRecords(false);
      }
    }, 250);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [pickerEntity, search]);

  async function submit() {
    if (!eventKey || busy) return;
    const payload: Record<string, unknown> = {};
    if (hasOwnRecords && recordId) payload[ID_FIELD[entity]] = recordId;
    else if (!hasOwnRecords && linkType && recordId) {
      payload.recordType = linkType;
      payload.recordId = recordId;
    }
    if (actionVal === "stage_changed") {
      if (fromStage.trim()) payload.from = fromStage.trim();
      if (toStage.trim()) payload.to = toStage.trim();
    }
    setBusy(true);
    setResult(null);
    const res = await fetch("/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventKey, payload }),
    });
    const json = await res.json();
    setBusy(false);
    if (!json.success) {
      setResult(json.error);
      return;
    }
    const d = json.data?.delivery;
    setResult(d && d.sent > 0 ? t("delivered") : t("emittedPending"));
    router.refresh();
  }

  const resetPicker = () => { setRecordId(""); setSearch(""); setRecords([]); };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setResult(null); }}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("entity")}</Label>
              <Select value={entity} onValueChange={(v) => { setEntity(v); setLinkType(""); resetPicker(); setResult(null); }}>
                <SelectTrigger>
                  <SelectValue placeholder={t("pickEntity")} />
                </SelectTrigger>
                <SelectContent>
                  {RECORD_ENTITIES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  {OTHER_ENTITIES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  <SelectItem value={CUSTOM}>{t("customOption")}</SelectItem>
                </SelectContent>
              </Select>
              {entity === CUSTOM && (
                <Input value={entityCustom} onChange={(e) => setEntityCustom(e.target.value)}
                  placeholder="e.g. sample_kit" className="font-mono text-xs" />
              )}
            </div>
            <div className="space-y-2">
              <Label>{t("action")}</Label>
              <Select value={action} onValueChange={(v) => { setAction(v); setResult(null); }}>
                <SelectTrigger>
                  <SelectValue placeholder={t("pickAction")} />
                </SelectTrigger>
                <SelectContent>
                  {ACTIONS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                  <SelectItem value={CUSTOM}>{t("customOption")}</SelectItem>
                </SelectContent>
              </Select>
              {action === CUSTOM && (
                <Input value={actionCustom} onChange={(e) => setActionCustom(e.target.value)}
                  placeholder="e.g. requested" className="font-mono text-xs" />
              )}
            </div>
          </div>

          {eventKey && (
            <div className="rounded-md bg-muted px-3 py-2 text-xs">
              <span className="text-muted-foreground">{t("keyPreview")} </span>
              <code className="font-medium">{eventKey}</code>
            </div>
          )}

          {/* record picker — the data = full record + change log, built by the system */}
          {entity && entity !== CUSTOM && (
            <div className="space-y-2">
              <Label>{hasOwnRecords ? t("record") : t("linkedRecord")}</Label>
              {!hasOwnRecords && (
                <Select value={linkType} onValueChange={(v) => { setLinkType(v); resetPicker(); }}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("pickLinkType")} />
                  </SelectTrigger>
                  <SelectContent>
                    {["organization", "contact", "deal"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              {pickerEntity && (
                <>
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchRecord")} />
                  <Select value={recordId} onValueChange={setRecordId}>
                    <SelectTrigger>
                      <SelectValue placeholder={loadingRecords ? t("loading") : t("pickRecord")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(pickerEntity ? records : []).map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </>
              )}
              <p className="text-xs text-muted-foreground">{t("dataHint")}</p>
            </div>
          )}

          {/* stage transition — free strings, so any stage vocabulary works */}
          {actionVal === "stage_changed" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("fromStage")}</Label>
                <Input value={fromStage} onChange={(e) => setFromStage(e.target.value)}
                  placeholder={t("fromStagePh")} />
              </div>
              <div className="space-y-2">
                <Label>{t("toStage")}</Label>
                <Input value={toStage} onChange={(e) => setToStage(e.target.value)}
                  placeholder={t("toStagePh")} />
              </div>
            </div>
          )}

          {result && <p className="text-sm">{result}</p>}
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy || !eventKey || (hasOwnRecords && !recordId)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("emitBtn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
