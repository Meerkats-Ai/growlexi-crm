import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

const Body = z.object({
  account_ids: z.array(z.string()).max(1),
});

/** Admin: bind the ad account this project ingests (starts the deferred first sync). */
export const POST = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "connector.bind_account",
  handler: (ctx) => otterConnectors.bindAccount(ctx.params.platform, ctx.body.account_ids),
});
