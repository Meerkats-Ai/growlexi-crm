import { otterFetch } from "./client";

export type FlowTrigger =
  | { mode: "event"; event_slug: string }
  | { mode: "cron"; schedule_cron: string; timezone?: string };

/**
 * White-label automation AUTHORING surface — powers the chat builder:
 * discover triggers/tools → author (NL → flow DSL, preview) → validate →
 * save + bind. The underlying author agent runs on Otter; the CRM only
 * renders the conversation and the resulting flow.
 */
export const otterAutomations = {
  bindableEvents: () => otterFetch("/automations/bindable-events"),
  toolCatalog: () => otterFetch("/automations/tool-catalog"),

  /** NL → DSL. Does NOT save. Returns { success, flow, trace, policy }. */
  author: (request: string) =>
    otterFetch("/automations/author", { method: "POST", body: { request } }),

  validate: (flow: unknown) =>
    otterFetch("/automations/validate-flow", { method: "POST", body: { flow } }),

  /** Save + bind trigger (idempotent upsert on id). 422 policy_blocked passes through. */
  saveFlow: (input: {
    id: string;
    flow?: unknown;
    request?: string;
    description?: string;
    trigger?: FlowTrigger;
    policy_fix?: string;
  }) => otterFetch("/automations/flows", { method: "POST", body: input }),

  config: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/automation-config`),
  logs: (agentKey: string, limit = 10) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}/automation-logs?limit=${limit}`),
  remove: (agentKey: string) =>
    otterFetch(`/agents/${encodeURIComponent(agentKey)}`, { method: "DELETE" }),
};
