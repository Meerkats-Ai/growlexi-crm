import { otterFetch } from "./client";

/**
 * White-label conversational surface:
 *  - models: the selector list (healthcare → pick strong, cost is secondary)
 *  - ask: NL analytics through the agent's QueryRouter pipeline; `model`
 *    forces BOTH router stages onto the chosen "provider:model".
 */
export const otterChat = {
  models: () => otterFetch("/models"),
  ask: (input: { query: string; model?: string; run_anyway?: boolean }) =>
    otterFetch("/chat/ask", { method: "POST", body: input }),
};
