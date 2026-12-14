import { createHandler } from "@/server/api/factory";
import { MeetingIngest } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

/**
 * Meeting ingest — a Meerkats automation forwards a Fathom meeting (webhook
 * body or a `connector_rows` row from the Fathom connector) or a Google
 * Calendar event. Idempotent: re-sending the same recording/event updates it.
 */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: MeetingIngest,
  audit: "meeting.ingest",
  handler: (ctx) => meetingService.ingest(ctx.principal, ctx.body),
});
