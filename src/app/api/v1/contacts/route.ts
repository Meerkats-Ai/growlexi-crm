import { createHandler } from "@/server/api/factory";
import { ContactCreate, ContactListQuery } from "@/server/api/schemas";
import { contactService } from "@/server/services/contact.service";

export const GET = createHandler({ auth: "session", query: ContactListQuery, handler: (ctx) => contactService.list(ctx.query) });
export const POST = createHandler({
  auth: "session",
  body: ContactCreate,
  audit: "contact.create",
  handler: (ctx) => contactService.create(ctx.principal, ctx.body),
});
