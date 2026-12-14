import { createHandler } from "@/server/api/factory";
import { OrganizationUpdate } from "@/server/api/schemas";
import { organizationService } from "@/server/services/organization.service";

export const GET = createHandler({ auth: "session", handler: (ctx) => organizationService.byId(ctx.params.id) });
export const PATCH = createHandler({
  auth: "session",
  body: OrganizationUpdate,
  audit: "organization.update",
  handler: (ctx) => organizationService.update(ctx.params.id, ctx.body),
});
export const DELETE = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  audit: "organization.delete",
  handler: (ctx) => organizationService.remove(ctx.params.id),
});
