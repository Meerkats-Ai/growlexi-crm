import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterApprovals } from "@/server/otter/approvals";
import { AppError } from "@/server/api/errors";

const Decision = z.object({ decision: z.enum(["approve", "reject"]) });

/** Approve/reject a staged automation action (channel lead / admin only). */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: Decision,
  audit: "otter.approval_decision",
  handler: async (ctx) => {
    if (ctx.body.decision === "approve") return otterApprovals.approve(ctx.params.id);
    if (ctx.body.decision === "reject") return otterApprovals.reject(ctx.params.id);
    throw AppError.badRequest("Unknown decision");
  },
});
