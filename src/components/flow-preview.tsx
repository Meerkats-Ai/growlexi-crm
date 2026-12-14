"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Flow = {
  name?: string;
  description?: string;
  steps?: Array<Record<string, unknown>>;
  [k: string]: unknown;
};

export type PolicyResult = {
  compatible?: boolean;
  violations?: Array<{ rule?: string; detail?: string; suggestion?: string }>;
};

export type BindableEvent = { slug: string; label?: string; observed?: boolean };

/** Generic, defensive render of an authored flow DSL (chat preview card). */
export function FlowPreview({ flow, policy }: { flow: Flow; policy?: PolicyResult }) {
  const t = useTranslations("automations.builder");
  const steps = Array.isArray(flow.steps) ? flow.steps : [];
  const violations = policy?.violations ?? [];

  return (
    <div className="rounded-lg border bg-card">
      <div className="border-b px-3 py-2">
        <p className="text-sm font-medium">{String(flow.name ?? t("untitledFlow"))}</p>
        {typeof flow.description === "string" && flow.description && (
          <p className="text-xs text-muted-foreground">{flow.description}</p>
        )}
      </div>
      <div className="space-y-1 px-3 py-2">
        {steps.length === 0 && <p className="text-xs text-muted-foreground">{t("noSteps")}</p>}
        {steps.map((s, i) => {
          const type = String(s.type ?? s.kind ?? s.tool ?? "step");
          const label = String(s.name ?? s.id ?? s.tool ?? s.description ?? "").slice(0, 80);
          return (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-5 text-right text-muted-foreground">{i + 1}.</span>
              <Badge variant="outline" className="shrink-0">
                {type}
              </Badge>
              <span className={cn("truncate", !label && "text-muted-foreground")}>{label || "—"}</span>
            </div>
          );
        })}
      </div>
      {violations.length > 0 && (
        <div className="border-t bg-warning-tint px-3 py-2 text-xs text-warning">
          <p className="font-medium">{t("policyWarnings")}</p>
          {violations.map((v, i) => (
            <p key={i}>
              • {v.detail ?? v.rule ?? ""} {v.suggestion ? `→ ${v.suggestion}` : ""}
            </p>
          ))}
        </div>
      )}
      <details className="border-t px-3 py-2">
        <summary className="cursor-pointer text-xs text-muted-foreground">{t("showJson")}</summary>
        <pre className="mt-2 max-h-64 overflow-auto rounded bg-muted p-2 text-[10px]">
          {JSON.stringify(flow, null, 2)}
        </pre>
      </details>
    </div>
  );
}
