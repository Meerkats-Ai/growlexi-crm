import { createHandler } from "@/server/api/factory";
import { DealStageChange } from "@/server/api/schemas";
import { dealService } from "@/server/services/deal.service";

export const POST = createHandler({
  auth: "session",
  body: DealStageChange,
  audit: "deal.stage",
  handler: (ctx) => dealService.changeStage(ctx.params.id, ctx.body),
});
