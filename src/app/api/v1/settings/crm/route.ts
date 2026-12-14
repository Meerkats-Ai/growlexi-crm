import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { actorId } from "@/server/auth/rbac";
import { crmSettings, saveCrmSettings } from "@/server/services/crm-settings.service";

const Body = z.object({
  autoCreateContacts: z.boolean().optional(),
  autoCreateOrgs: z.boolean().optional(),
  internalDomains: z.array(z.string().trim().toLowerCase().min(3)).max(20).optional(),
  fathomActionItemsToTasks: z.boolean().optional(),
});

export const GET = createHandler({ auth: "session", handler: () => crmSettings() });
export const PUT = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "settings.crm",
  handler: (ctx) => saveCrmSettings(ctx.body, actorId(ctx.principal)),
});
