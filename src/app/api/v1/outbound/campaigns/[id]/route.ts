import { createHandler } from "@/server/api/factory";
import { CampaignClientUpdate } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

/** Assign a campaign to a client (organization). */
export const PATCH = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: CampaignClientUpdate,
  audit: "outbound.campaign.set_client",
  handler: (ctx) => outboundService.setCampaignClient(ctx.params.id, ctx.body.clientId),
});
