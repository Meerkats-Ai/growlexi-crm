import { createHandler } from "@/server/api/factory";
import { otterAgents } from "@/server/otter/agents";

/** White-label proxy: automation run history + logs. */
export const GET = createHandler({
  auth: "session",
  handler: () => otterAgents.runs(),
});
