import { createHandler } from "@/server/api/factory";
import { ActionListQuery } from "@/server/api/schemas";
import { outboundService } from "@/server/services/outbound.service";

export const GET = createHandler({ auth: "session", query: ActionListQuery, handler: (ctx) => outboundService.listActions(ctx.query) });
