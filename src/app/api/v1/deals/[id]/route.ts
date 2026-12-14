import { createHandler } from "@/server/api/factory";
import { DealUpdate } from "@/server/api/schemas";
import { dealService } from "@/server/services/deal.service";

export const GET = createHandler({ auth: "session", handler: (ctx) => dealService.byId(ctx.params.id) });
export const PATCH = createHandler({
  auth: "session",
  body: DealUpdate,
  audit: "deal.update",
  handler: (ctx) => dealService.update(ctx.params.id, ctx.body),
});
export const DELETE = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "deal.delete",
  handler: (ctx) => dealService.remove(ctx.params.id),
});
