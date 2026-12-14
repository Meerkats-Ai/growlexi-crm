import { createHandler } from "@/server/api/factory";
import { otterAgents } from "@/server/otter/agents";

/** White-label proxy: automation agents list (rendered in CRM /automations). */
export const GET = createHandler({
  auth: "session",
  handler: () => otterAgents.list(),
});
