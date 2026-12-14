import { createHandler } from "@/server/api/factory";
import { ExternalUpcomingQuery } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

/** Reminder feed: upcoming external meetings with prep context (attendees, org, deals, last summaries). */
export const GET = createHandler({
  auth: "external-key",
  query: ExternalUpcomingQuery,
  handler: (ctx) => meetingService.upcoming(ctx.query.withinMinutes, ctx.query.unreminded),
});
