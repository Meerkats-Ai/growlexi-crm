import { createHandler } from "@/server/api/factory";
import { ExternalTaskPost } from "@/server/api/schemas";
import { taskService } from "@/server/services/activity.service";

export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: ExternalTaskPost,
  audit: "task.create",
  handler: (ctx) => taskService.create(ctx.principal, ctx.body, ctx.body.source),
});
