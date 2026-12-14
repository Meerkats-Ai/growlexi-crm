import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";

const Body = z.object({
  credentials: z.record(z.string(), z.string()),
  label: z.string().optional(),
});

/** Admin: connect an apikey/config platform with its credential fields. */
export const POST = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "connector.connect",
  handler: (ctx) => otterConnectors.connectApiKey(ctx.params.platform, ctx.body.credentials, ctx.body.label),
});
