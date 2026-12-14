"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Play, Power, PowerOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Run / enable / disable / delete buttons on an automation card. */
export function AutomationCardActions({ agentKey, enabled }: { agentKey: string; enabled: boolean }) {
  const router = useRouter();
  const t = useTranslations("automations");
  const [busy, setBusy] = useState<string | null>(null);

  async function op(action: "run" | "enable" | "disable" | "delete") {
    setBusy(action);
    const url =
      action === "delete"
        ? `/api/v1/otter/agents/${encodeURIComponent(agentKey)}`
        : `/api/v1/otter/agents/${encodeURIComponent(agentKey)}/${action}`;
    await fetch(url, { method: action === "delete" ? "DELETE" : "POST" }).catch(() => null);
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="flex gap-1">
      <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => op("run")} title={t("ops.run")}>
        <Play className="h-4 w-4" />
      </Button>
      {enabled ? (
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => op("disable")} title={t("ops.disable")}>
          <PowerOff className="h-4 w-4" />
        </Button>
      ) : (
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => op("enable")} title={t("ops.enable")}>
          <Power className="h-4 w-4" />
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        disabled={!!busy}
        onClick={() => {
          if (confirm(t("ops.deleteConfirm"))) void op("delete");
        }}
        title={t("ops.delete")}
      >
        <Trash2 className="h-4 w-4 text-danger" />
      </Button>
    </div>
  );
}
