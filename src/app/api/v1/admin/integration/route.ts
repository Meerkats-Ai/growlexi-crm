import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import {
  meerkatsApiSettingsView,
  saveMeerkatsApiSettings,
} from "@/server/services/event-definitions.service";

const Body = z.object({
  baseUrl: z.string().url().optional(),
  projectId: z.string().optional(),
  /** Empty = keep current (write-only field). */
  apiKey: z.string().optional(),
});

export const GET = createHandler({
  auth: "session",
  roles: ["admin"],
  handler: () => meerkatsApiSettingsView(),
});

/** Admin: set/rotate the Meerkats.ai API key + project — no redeploy. */
export const PUT = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "integration_settings.update",
  handler: async (ctx) => {
    await saveMeerkatsApiSettings(
      { baseUrl: ctx.body.baseUrl, projectId: ctx.body.projectId, apiKey: ctx.body.apiKey },
      ctx.principal.kind === "user" ? ctx.principal.user.id : null,
    );
    return meerkatsApiSettingsView();
  },
});
