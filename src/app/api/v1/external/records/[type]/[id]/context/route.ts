import { createHandler } from "@/server/api/factory";
import { AppError } from "@/server/api/errors";
import { RecordTypeParam } from "@/server/api/schemas";
import { buildRecordFeed } from "@/server/services/record-feed.service";
import { organizationService } from "@/server/services/organization.service";
import { contactService } from "@/server/services/contact.service";
import { dealService } from "@/server/services/deal.service";

/** Record + its timeline — context for Meerkats agents (briefs, follow-up drafts). */
export const GET = createHandler({
  auth: "external-key",
  handler: async (ctx) => {
    const type = RecordTypeParam.safeParse(ctx.params.type);
    if (!type.success) throw AppError.badRequest("type must be organization | contact | deal");
    const record =
      type.data === "organization"
        ? await organizationService.byId(ctx.params.id)
        : type.data === "contact"
          ? await contactService.byId(ctx.params.id)
          : await dealService.byId(ctx.params.id);
    return { type: type.data, record, timeline: (await buildRecordFeed(type.data, ctx.params.id)).slice(0, 50) };
  },
});
