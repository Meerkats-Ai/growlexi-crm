import { createHandler } from "@/server/api/factory";
import { MeetingIngest, MeetingListQuery } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

export const GET = createHandler({ auth: "session", query: MeetingListQuery, handler: (ctx) => meetingService.list(ctx.query) });
/** Log a meeting by hand (same matcher as the Fathom/Calendar ingest). */
export const POST = createHandler({
  auth: "session",
  body: MeetingIngest,
  audit: "meeting.create",
  handler: (ctx) => meetingService.ingest(ctx.principal, { ...ctx.body, provider: "manual" }),
});
