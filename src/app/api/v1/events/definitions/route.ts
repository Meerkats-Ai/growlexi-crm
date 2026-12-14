import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { createCustomEvent, listDefinitions } from "@/server/services/event-definitions.service";

const Body = z.object({
  key: z.string().min(3).max(120),
  description: z.string().max(500).default(""),
});

export const GET = createHandler({
  auth: "session",
  handler: () => listDefinitions(),
});

/** Admin: define a new custom event (free-form payload, delivery toggle on). */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: Body,
  audit: "event_definition.create",
  handler: (ctx) =>
    createCustomEvent(
      ctx.body.key.trim().toLowerCase(),
      ctx.body.description.trim(),
      ctx.principal.kind === "user" ? ctx.principal.user.id : null,
    ),
});
