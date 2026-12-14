import { createHandler } from "@/server/api/factory";
import { OutboundLeadsPush } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

/** Meerkats flow → CRM: upsert leads for one platform, then re-run Action Centre detection. */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: OutboundLeadsPush,
  audit: "outbound.push_leads",
  handler: (ctx) => outboundService.pushLeads(ctx.body),
});
