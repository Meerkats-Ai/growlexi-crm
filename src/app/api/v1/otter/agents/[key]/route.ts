import { createHandler } from "@/server/api/factory";
import { otterAutomations } from "@/server/otter/automations";

/** Delete an automation (its flow, trigger binding and run history). */
export const DELETE = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "automation.delete",
  handler: (ctx) => otterAutomations.remove(ctx.params.key),
});
