"use client";

/**
 * Ported from otter frontend/src/chat-app/agent-chat/components/AskBar.jsx —
 * the shared chat composer: a rounded pill with an ember spark, auto-growing
 * borderless textarea, inline subtle model picker, and a round primary send
 * button (spinner while a run is in flight).
 */
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type ModelOpt = { value: string; label: string; provider?: string };

/** Compact model dropdown that lives INSIDE the ask-bar pill — kept subtle. */
function AskBarModelPicker({
  models,
  selectedModel,
  onModelChange,
  placeholder,
}: {
  models: ModelOpt[];
  selectedModel: string;
  onModelChange: (v: string) => void;
  placeholder: string;
}) {
  // group by provider, like otter's ModelSelect (picker ALWAYS renders —
  // callers pass a curated fallback list when Otter's catalog is unreachable)
  const byProvider = new Map<string, ModelOpt[]>();
  for (const m of models) {
    const p = m.provider ?? m.value.split(":")[0] ?? "other";
    byProvider.set(p, [...(byProvider.get(p) ?? []), m]);
  }
  return (
    <Select value={selectedModel} onValueChange={onModelChange}>
      <SelectTrigger
        size="sm"
        className="h-7 w-auto max-w-44 flex-none border-none bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:bg-muted focus-visible:ring-0"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent align="end">
        {[...byProvider.entries()].map(([provider, list]) => (
          <div key={provider}>
            <p className="px-2 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {provider}
            </p>
            {list.map((m) => (
              <SelectItem key={m.value} value={m.value} className="text-xs">
                {m.label.includes(":") ? m.label.split(":").slice(1).join(":") : m.label}
              </SelectItem>
            ))}
          </div>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AskBar({
  onSend,
  isProcessing = false,
  placeholder = "Ask anything…",
  models = [],
  selectedModel = "",
  onModelChange = () => {},
  modelPlaceholder = "Model",
  autoFocus = false,
}: {
  onSend: (text: string) => void;
  isProcessing?: boolean;
  placeholder?: string;
  models?: ModelOpt[];
  selectedModel?: string;
  onModelChange?: (v: string) => void;
  modelPlaceholder?: string;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);

  // Auto-grow the textarea up to a cap, then let it scroll.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(120, ta.scrollHeight) + "px";
  }, [value]);

  useEffect(() => {
    if (autoFocus) taRef.current?.focus();
  }, [autoFocus]);

  const submit = () => {
    const q = value.trim();
    if (!q || isProcessing) return;
    setValue("");
    onSend(q);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-[14px] border-[1.5px] border-foreground bg-card px-3.5 py-3 shadow-[0_8px_26px_rgba(11,11,12,0.05)]">
      <span className="pb-0.5 text-[15px] text-primary">✦</span>
      <Textarea
        ref={taRef}
        value={value}
        rows={1}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        className="max-h-[120px] min-h-0 flex-1 resize-none border-none bg-transparent px-0 py-0 text-[13.5px] leading-6 text-foreground shadow-none outline-none focus-visible:ring-0 placeholder:text-muted-foreground"
      />
      <div className="flex flex-none items-center gap-1.5">
        <AskBarModelPicker
          models={models}
          selectedModel={selectedModel}
          onModelChange={onModelChange}
          placeholder={modelPlaceholder}
        />
        {isProcessing ? (
          <Button
            variant="ghost"
            size="icon"
            title="Working…"
            className="grid h-[29px] w-[29px] flex-none place-items-center rounded-full bg-muted text-muted-foreground"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            onClick={submit}
            title="Send"
            disabled={!value.trim()}
            className="grid h-[29px] w-[29px] flex-none place-items-center rounded-full bg-primary text-[13px] text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
          >
            ↑
          </Button>
        )}
      </div>
    </div>
  );
}
