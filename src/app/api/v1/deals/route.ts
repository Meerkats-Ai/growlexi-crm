import { createHandler } from "@/server/api/factory";
import { DealCreate, DealListQuery } from "@/server/api/schemas";
import { dealService } from "@/server/services/deal.service";

export const GET = createHandler({ auth: "session", query: DealListQuery, handler: (ctx) => dealService.list(ctx.query) });
export const POST = createHandler({
  auth: "session",
  body: DealCreate,
  audit: "deal.create",
  handler: (ctx) => dealService.create(ctx.principal, ctx.body),
});
