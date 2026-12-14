import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

/** Connector catalog + this project's connection state (proxied from Meerkats). */
export const GET = createHandler({
  auth: "session",
  handler: () => otterConnectors.list(),
});
