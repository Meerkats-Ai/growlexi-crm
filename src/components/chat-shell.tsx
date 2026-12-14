"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { BarChart3, Loader2, MessageSquare, Sparkles, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { AskBar, type ModelOpt } from "@/components/ask-bar";
import { FlowPreview, type BindableEvent, type Flow, type PolicyResult } from "@/components/flow-preview";
import { cn } from "@/lib/utils";

/**
 * THE uniform chat — otter chat-app style (ai-elements + AskBar pill):
 * user turns as secondary bubbles right, assistant turns as plain markdown
 * left, shimmer while thinking, stick-to-bottom thread, model picker inside
 * the composer pill. One conversation for analytics AND automation creation.
 */

type Mode = "auto" | "analytics" | "automation";

type AssistantPayload = {
  kind: "analytics" | "automation";
  answer?: string;
  rows?: Array<Record<string, unknown>>;
  row_count?: number;
  notes?: string;
  needs_confirmation?: boolean;
  flow?: Flow | null;
  policy?: PolicyResult;
  success?: boolean;
  error?: string;
};

type Msg = { role: "user"; content: string } | ({ role: "assistant" } & AssistantPayload);

export function ChatShell({
  models,
  events,
  initialMode = "auto",
}: {
  models: ModelOpt[];
  events: BindableEvent[];
  initialMode?: Mode;
}) {
  const router = useRouter();
  const t = useTranslations("chat");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [model, setModel] = useState<string>("");
  const [eventSlug, setEventSlug] = useState("");
  const [savingFlow, setSavingFlow] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const latestFlow = [...messages]
    .reverse()
    .find(
      (m): m is Extract<Msg, { role: "assistant" }> =>
        m.role === "assistant" && m.kind === "automation" && !!m.flow,
    )?.flow;

  function userTurns(extra?: string) {
    const turns = messages
      .filter((m): m is Extract<Msg, { role: "user" }> => m.role === "user")
      .map((m) => ({ role: "user" as const, content: m.content }));
    if (extra) turns.push({ role: "user", content: extra });
    return turns;
  }

  async function send(content: string | null, runAnyway = false) {
    if (busy) return;
    if (content) setMessages((m) => [...m, { role: "user", content }]);
    setBusy(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: userTurns(content ?? undefined),
          mode,
          model: model || undefined,
          run_anyway: runAnyway,
        }),
      });
      const json = await res.json();
      const payload: AssistantPayload = json.data ?? json;
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          ...payload,
          error:
            json.success === false || payload.success === false
              ? (payload.error ?? json.error ?? "request failed")
              : payload.error,
        },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "assistant", kind: "analytics", error: err instanceof Error ? err.message : "request failed" },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function saveLatestFlow() {
    if (!latestFlow || savingFlow) return;
    setSavingFlow(true);
    setSaveMsg(null);
    const firstUser = messages.find((m): m is Extract<Msg, { role: "user" }> => m.role === "user");
    const res = await fetch("/api/v1/otter/automations/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        flow: latestFlow,
        description: firstUser?.content.slice(0, 300),
        trigger: eventSlug ? { mode: "event", event_slug: eventSlug } : undefined,
      }),
    });
    const json = await res.json();
    setSavingFlow(false);
    const payload = json.data ?? json;
    if (json.success === false || payload?.success === false) {
      setSaveMsg(payload?.error ?? json.error ?? "save failed");
      return;
    }
    setSaveMsg(t("saved"));
    router.refresh();
  }

  const MODES: Array<{ key: Mode; icon: typeof Sparkles }> = [
    { key: "auto", icon: Sparkles },
    { key: "analytics", icon: BarChart3 },
    { key: "automation", icon: Workflow },
  ];

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col">
      {/* ── thread (stick-to-bottom, otter style) ─────────────────────── */}
      <Conversation>
        <ConversationContent className="mx-auto w-full max-w-3xl">
          {messages.length === 0 && (
            <ConversationEmptyState
              icon={<MessageSquare className="size-8" />}
              title={t("title")}
              description={t("emptyHint")}
            >
              <MessageSquare className="size-8 text-muted-foreground" />
              <p className="max-w-md text-sm text-muted-foreground">{t("emptyHint")}</p>
              <div className="flex max-w-xl flex-wrap justify-center gap-2 pt-1">
                {[t("suggestAnalytics1"), t("suggestAnalytics2"), t("suggestAutomation1")].map((s) => (
                  <button
                    key={s}
                    className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition hover:bg-muted"
                    onClick={() => void send(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </ConversationEmptyState>
          )}

          {messages.map((m, i) =>
            m.role === "user" ? (
              <Message key={i} from="user">
                <MessageContent>{m.content}</MessageContent>
              </Message>
            ) : (
              <Message key={i} from="assistant">
                <MessageContent className="w-full">
                  {m.error && (
                    <div className="rounded-xl bg-danger-tint px-4 py-2 text-sm text-danger">
                      {m.error}
                    </div>
                  )}
                  {m.kind === "analytics" && !m.error && (
                    <AnalyticsBlock msg={m} onRunAnyway={() => void send(null, true)} />
                  )}
                  {m.kind === "automation" && m.flow && <FlowPreview flow={m.flow} policy={m.policy} />}
                </MessageContent>
              </Message>
            ),
          )}

          {busy && <Shimmer className="text-sm">{t("thinking")}</Shimmer>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* ── flow save strip ────────────────────────────────────────────── */}
      {latestFlow && (
        <div className="mx-auto mb-2 flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
          <Workflow className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">{t("bindHint")}</span>
          <Select value={eventSlug} onValueChange={setEventSlug}>
            <SelectTrigger className="h-7 w-72 text-xs">
              <SelectValue placeholder={t("pickTrigger")} />
            </SelectTrigger>
            <SelectContent>
              {events.map((e) => (
                <SelectItem key={e.slug} value={e.slug}>
                  {e.label ?? e.slug}
                  {e.observed ? " ●" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" className="h-7" disabled={savingFlow} onClick={saveLatestFlow}>
            {savingFlow ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("saveActivate")}
          </Button>
          {saveMsg && <span className="text-xs text-muted-foreground">{saveMsg}</span>}
        </div>
      )}

      {/* ── composer: mode chips + the AskBar pill ─────────────────────── */}
      <div className="space-y-2 pb-1">
        <div className="mx-auto flex w-full max-w-3xl justify-center gap-1">
          {MODES.map(({ key, icon: Icon }) => (
            <Button
              key={key}
              size="sm"
              variant="ghost"
              className={cn(
                "h-6 gap-1 rounded-full px-2.5 text-[11px] text-muted-foreground",
                mode === key && "bg-muted text-foreground",
              )}
              onClick={() => setMode(key)}
            >
              <Icon className="h-3 w-3" />
              {t(`modes.${key}`)}
            </Button>
          ))}
        </div>
        <AskBar
          onSend={(text) => void send(text)}
          isProcessing={busy}
          placeholder={t("placeholder")}
          models={models}
          selectedModel={model}
          onModelChange={setModel}
          modelPlaceholder={t("modelPlaceholder")}
        />
      </div>
    </div>
  );
}

/** Analytics answer: markdown response + rows table + needs-confirmation. */
function AnalyticsBlock({
  msg,
  onRunAnyway,
}: {
  msg: Extract<Msg, { role: "assistant" }>;
  onRunAnyway: () => void;
}) {
  const t = useTranslations("chat");
  const rows = Array.isArray(msg.rows) ? msg.rows : [];
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const text = msg.answer ?? msg.notes;

  return (
    <div className="w-full space-y-2">
      {text && <MessageResponse>{text}</MessageResponse>}
      {msg.needs_confirmation && (
        <div className="flex items-center gap-2 rounded-xl bg-warning-tint px-3 py-2 text-xs text-warning">
          {t("needsConfirmation")}
          <Button size="sm" variant="outline" className="h-6 text-xs" onClick={onRunAnyway}>
            {t("runAnyway")}
          </Button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                {cols.map((c) => (
                  <TableHead key={c} className="text-xs">
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, 20).map((r, i) => (
                <TableRow key={i}>
                  {cols.map((c) => (
                    <TableCell key={c} className={cn("text-xs", typeof r[c] === "number" && "tabular-nums")}>
                      {r[c] === null || r[c] === undefined ? "—" : String(r[c])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length > 20 && (
            <p className="border-t px-3 py-1 text-[10px] text-muted-foreground">
              {t("moreRows", { count: rows.length - 20 })}
            </p>
          )}
        </div>
      )}
      {!text && rows.length === 0 && !msg.needs_confirmation && (
        <p className="text-sm text-muted-foreground">{t("noData")}</p>
      )}
    </div>
  );
}
