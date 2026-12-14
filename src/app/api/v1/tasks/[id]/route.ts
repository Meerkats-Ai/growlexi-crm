import { createHandler } from "@/server/api/factory";
import { TaskUpdate } from "@/server/api/schemas";
import { taskService } from "@/server/services/activity.service";

export const PATCH = createHandler({
  auth: "session",
  body: TaskUpdate,
  audit: "task.update",
  handler: (ctx) => taskService.update(ctx.params.id, ctx.body),
});
