import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { deleteCustomEvent, setEventEnabled } from "@/server/services/event-definitions.service";

const Patch = z.object({ enabled: z.boolean() });

/** Toggle webhook delivery for an event (catalog or custom). */
export const PATCH = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: Patch,
  audit: "event_definition.toggle",
  handler: (ctx) =>
    setEventEnabled(
      decodeURIComponent(ctx.params.key),
      ctx.body.enabled,
      ctx.principal.kind === "user" ? ctx.principal.user.id : null,
    ),
});

/** Delete a CUSTOM event definition (catalog events can only be disabled). */
export const DELETE = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "event_definition.delete",
  handler: (ctx) => deleteCustomEvent(decodeURIComponent(ctx.params.key)),
});
