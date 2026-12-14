import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

/** Admin: the project's OAuth apps per platform (own vs inherited; secrets never returned). */
export const GET = createHandler({
  auth: "session",
  roles: ["admin"],
  handler: () => otterConnectors.oauthApps(),
});
