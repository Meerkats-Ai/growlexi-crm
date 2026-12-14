import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { saveWebhookSettings, webhookSettingsView } from "@/server/services/event-definitions.service";

const Body = z.object({
  url: z.string().url().or(z.literal("")).optional(),
  /** Empty string = keep the current secret (write-only field in the UI). */
  secret: z.string().optional(),
});

export const GET = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  handler: () => webhookSettingsView(),
});

/** Admin: set/rotate the Otter webhook URL + signing secret — no redeploy. */
export const PUT = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "webhook_settings.update",
  handler: async (ctx) => {
    await saveWebhookSettings(
      { url: ctx.body.url, secret: ctx.body.secret },
      ctx.principal.kind === "user" ? ctx.principal.user.id : null,
    );
    return webhookSettingsView();
  },
});
