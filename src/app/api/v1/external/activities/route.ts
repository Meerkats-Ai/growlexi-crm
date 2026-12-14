import { createHandler } from "@/server/api/factory";
import { ExternalActivityPost } from "@/server/api/schemas";
import { activityService } from "@/server/services/activity.service";
import { usersRepo } from "@/server/repositories/core.repo";

/** Automations write back notes (e.g. an AI follow-up draft or meeting recap). */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: ExternalActivityPost,
  audit: "activity.create",
  handler: async (ctx) => {
    const author = ctx.body.authorEmail ? await usersRepo.byEmail(ctx.body.authorEmail) : null;
    return activityService.log(ctx.principal, ctx.body, author?.id ?? null);
  },
});
