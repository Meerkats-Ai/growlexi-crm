import { createHandler } from "@/server/api/factory";
import { AttendeeLink } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

/** Link an unmatched attendee to a contact (alias is remembered) or create one. */
export const POST = createHandler({
  auth: "session",
  body: AttendeeLink,
  audit: "meeting.link_attendee",
  handler: (ctx) => meetingService.linkAttendee(ctx.principal, ctx.params.id, ctx.body),
});
