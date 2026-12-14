import { createHandler } from "@/server/api/factory";
import { MeetingUpdate } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

export const GET = createHandler({ auth: "session", handler: (ctx) => meetingService.byId(ctx.params.id) });
export const PATCH = createHandler({
  auth: "session",
  body: MeetingUpdate,
  audit: "meeting.update",
  handler: (ctx) => meetingService.update(ctx.params.id, ctx.body),
});
