import { createHandler } from "@/server/api/factory";
import { OrganizationCreate, OrganizationListQuery } from "@/server/api/schemas";
import { organizationService } from "@/server/services/organization.service";

export const GET = createHandler({ auth: "session", query: OrganizationListQuery, handler: (ctx) => organizationService.list(ctx.query) });
export const POST = createHandler({
  auth: "session",
  body: OrganizationCreate,
  audit: "organization.create",
  handler: (ctx) => organizationService.create(ctx.principal, ctx.body),
});
