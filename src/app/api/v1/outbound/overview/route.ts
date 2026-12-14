import { createHandler } from "@/server/api/factory";
import { OutboundQuery } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

export const GET = createHandler({ auth: "session", query: OutboundQuery, handler: (ctx) => outboundService.overview(ctx.query) });
