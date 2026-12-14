import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

/** Admin: the ad accounts this platform's token can reach + the current binding. */
export const GET = createHandler({
  auth: "session",
  roles: ["admin"],
  handler: async (ctx) => {
    const { connections } = await otterConnectors.adConnections();
    return connections.find((c) => c.platform === ctx.params.platform) ?? { platform: ctx.params.platform, accounts: [], bound_account_ids: [] };
  },
});
