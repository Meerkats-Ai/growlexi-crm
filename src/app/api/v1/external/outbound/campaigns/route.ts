import { createHandler } from "@/server/api/factory";
import { OutboundCampaignsPush } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

/** Meerkats flow → CRM: upsert campaigns for one platform, then re-run Action Centre detection. */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: OutboundCampaignsPush,
  audit: "outbound.push_campaigns",
  handler: (ctx) => outboundService.pushCampaigns(ctx.body),
});
