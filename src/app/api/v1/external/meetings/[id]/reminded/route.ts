import { createHandler } from "@/server/api/factory";
import { meetingService } from "@/server/services/meeting.service";

/** The reminder automation marks a meeting as reminded so it is not sent twice. */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  audit: "meeting.reminded",
  handler: (ctx) => meetingService.markReminded(ctx.params.id),
});
