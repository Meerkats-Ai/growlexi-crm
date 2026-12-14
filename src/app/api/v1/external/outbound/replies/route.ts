import { createHandler } from "@/server/api/factory";
import { OutboundRepliesPush } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

/** Meerkats flow → CRM: upsert replies for one platform, then re-run Action Centre detection. */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: OutboundRepliesPush,
  audit: "outbound.push_replies",
  handler: (ctx) => outboundService.pushReplies(ctx.body),
});
