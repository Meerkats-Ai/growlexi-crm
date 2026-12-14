import { otterFetch } from "./client";

/**
 * Automation agents surface — list / runs / logs / run-detail / ops.
 * Rendered inside the CRM's /automations pages (white-label).
 */
export const otterAgents = {
  list: () => otterFetch("/agents"),
  health: () => otterFetch("/agents/health"),
  detail: (agentKey: string) => otterFetch(`/agents/${encodeURIComponent(agentKey)}`),
  runHistory: (params?: { limit?: number }) =>
    otterFetch(`/agents/run-history${params?.limit ? `?limit=${params.limit}` : ""}`),
  runs: () => otterFetch("/agents/runs"),
  run: (runId: string) => otterFetch(`/agents/runs/${encodeURIComponent(runId)}`),
  runDetail: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/automation-run-detail`),
  // ops (write scope + full key on the Otter side)
  trigger: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/run`, { method: "POST" }),
  enable: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/enable`, { method: "POST" }),
  disable: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/disable`, { method: "POST" }),
};
