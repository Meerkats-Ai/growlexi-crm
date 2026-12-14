import { otterFetch } from "./client";

/**
 * Approvals inbox — staged automation actions awaiting a human decision
 * (e.g. approve an AI-drafted follow-up email before it is sent).
 * Rendered inside the CRM UI; approve/reject proxied S2S.
 */
export const otterApprovals = {
  list: () => otterFetch("/automations/staged"),
  approve: (id: string) =>
    otterFetch(`/automations/staged/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  reject: (id: string) =>
    otterFetch(`/automations/staged/${encodeURIComponent(id)}/reject`, { method: "POST" }),
};
