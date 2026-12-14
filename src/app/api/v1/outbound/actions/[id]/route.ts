import { createHandler } from "@/server/api/factory";
import { ActionUpdate } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

export const GET = createHandler({ auth: "session", handler: (ctx) => outboundService.getAction(ctx.params.id) });
export const PATCH = createHandler({
  auth: "session",
  body: ActionUpdate,
  audit: "outbound.action.update",
  handler: (ctx) => outboundService.updateAction(ctx.principal, ctx.params.id, ctx.body.status),
});
