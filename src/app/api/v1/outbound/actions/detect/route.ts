import { createHandler } from "@/server/api/factory";
import { outboundService } from "@/server/services/outbound.service";

/** Re-run every Action Centre detector now (pushes already do this). */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "outbound.detect",
  handler: () => outboundService.detect(),
});
