import { createHandler } from "@/server/api/factory";
import { otterApprovals } from "@/server/otter/approvals";

/** White-label proxy: staged-action approvals inbox. */
export const GET = createHandler({
  auth: "session",
  handler: () => otterApprovals.list(),
});
