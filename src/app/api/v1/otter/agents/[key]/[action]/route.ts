import { createHandler } from "@/server/api/factory";
import { otterAgents } from "@/server/otter/agents";
import { AppError } from "@/server/api/errors";

const ACTIONS = {
  run: otterAgents.trigger,
  enable: otterAgents.enable,
  disable: otterAgents.disable,
} as const;

/** Operational proxy: run / enable / disable an automation from the CRM UI. */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "automation.op",
  handler: (ctx) => {
    const fn = ACTIONS[ctx.params.action as keyof typeof ACTIONS];
    if (!fn) throw AppError.badRequest(`Unknown action '${ctx.params.action}'`);
    return fn(ctx.params.key);
  },
});
