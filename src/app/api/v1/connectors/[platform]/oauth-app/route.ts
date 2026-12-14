import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterConnectors, crmCallbackUrl } from "@/server/otter/connectors";

const Body = z.object({
  clientId: z.string().min(1),
  /** Write-only; blank = keep the stored secret. */
  clientSecret: z.string().optional(),
  developerToken: z.string().optional(),
  appId: z.string().optional(),
  /**
   * Where the provider redirects after consent:
   *  - "meerkats": Meerkats' own callback (register expectedCallbackUrl with the provider)
   *  - "crm":      this app's /connect/callback (register it with the provider; the CRM
   *                forwards code+state to Meerkats for the exchange)
   */
  redirectMode: z.enum(["meerkats", "crm"]).default("meerkats"),
});

/** Admin: save the project's own OAuth app for a platform (bring-your-own credentials). */
export const PUT = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "connector.oauth_app.save",
  handler: (ctx) =>
    otterConnectors.saveOAuthApp(ctx.params.platform, {
      clientId: ctx.body.clientId.trim(),
      clientSecret: ctx.body.clientSecret?.trim() || undefined,
      developerToken: ctx.body.developerToken?.trim() || undefined,
      appId: ctx.body.appId?.trim() || undefined,
      ...(ctx.body.redirectMode === "crm" ? { redirectUri: crmCallbackUrl() } : {}),
    }),
});

/** Admin: remove the project's own app — the platform reverts to the shared Meerkats app. */
export const DELETE = createHandler({
  auth: "session",
  roles: ["admin"],
  audit: "connector.oauth_app.delete",
  handler: (ctx) => otterConnectors.deleteOAuthApp(ctx.params.platform),
});
