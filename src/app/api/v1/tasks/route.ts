import { createHandler } from "@/server/api/factory";
import { TaskCreate, TaskListQuery } from "@/server/api/schemas";
import { taskService } from "@/server/services/activity.service";

export const GET = createHandler({ auth: "session", query: TaskListQuery, handler: (ctx) => taskService.list(ctx.principal, ctx.query) });
export const POST = createHandler({
  auth: "session",
  body: TaskCreate,
  audit: "task.create",
  handler: (ctx) => taskService.create(ctx.principal, ctx.body),
});
