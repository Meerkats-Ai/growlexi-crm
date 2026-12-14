import { createHandler } from "@/server/api/factory";
import { meetingService } from "@/server/services/meeting.service";

export const GET = createHandler({ auth: "external-key", handler: (ctx) => meetingService.context(ctx.params.id) });
