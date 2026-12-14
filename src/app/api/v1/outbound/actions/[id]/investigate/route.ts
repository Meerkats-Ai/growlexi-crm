import { createHandler } from "@/server/api/factory";
import { ActionInvestigate } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

/** AI Investigation — asks Meerkats about this exception with its CRM context. */
export const POST = createHandler({
  auth: "session",
  body: ActionInvestigate,
  audit: "outbound.action.investigate",
  handler: (ctx) => outboundService.investigate(ctx.principal, ctx.params.id, ctx.body),
});
