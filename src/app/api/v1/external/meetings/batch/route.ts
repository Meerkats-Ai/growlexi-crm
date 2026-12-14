import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { MeetingIngest } from "@/server/api/schemas";
import { meetingService } from "@/server/services/meeting.service";

/** Bulk ingest (backfill / a connector_rows page). Each item is processed independently. */
export const POST = createHandler({
  auth: "external-key",
  keyScope: "write",
  body: z.object({ items: z.array(MeetingIngest).min(1).max(100) }),
  audit: "meeting.ingest_batch",
  handler: async (ctx) => {
    const results = [];
    for (const item of ctx.body.items) {
      try {
        results.push({ ok: true as const, ...(await meetingService.ingest(ctx.principal, item)) });
      } catch (err) {
        results.push({
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
          recording_id: item.recording_id,
          calendar_event_id: item.calendar_event_id,
        });
      }
    }
    return { processed: results.length, failed: results.filter((r) => !r.ok).length, results };
  },
});
