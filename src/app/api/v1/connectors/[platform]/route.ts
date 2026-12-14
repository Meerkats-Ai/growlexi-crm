import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

/** Admin: disconnect a platform (Meerkats keeps the already-synced data). */
export const DELETE = createHandler({
  auth: "session",
  roles: ["admin"],
  audit: "connector.disconnect",
  handler: (ctx) => otterConnectors.disconnect(ctx.params.platform),
});
