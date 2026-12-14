import { createHandler } from "@/server/api/factory";
import { ContactUpdate } from "@/server/api/schemas";
import { contactService } from "@/server/services/contact.service";

export const GET = createHandler({ auth: "session", handler: (ctx) => contactService.byId(ctx.params.id) });
export const PATCH = createHandler({
  auth: "session",
  body: ContactUpdate,
  audit: "contact.update",
  handler: (ctx) => contactService.update(ctx.params.id, ctx.body),
});
export const DELETE = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "contact.delete",
  handler: (ctx) => contactService.remove(ctx.params.id),
});
