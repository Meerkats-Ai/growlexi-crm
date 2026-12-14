import { createHandler } from "@/server/api/factory";
import { ActivityCreate } from "@/server/api/schemas";
import { activityService } from "@/server/services/activity.service";

export const POST = createHandler({
  auth: "session",
  body: ActivityCreate,
  audit: "activity.create",
  handler: (ctx) => activityService.log(ctx.principal, ctx.body),
});
