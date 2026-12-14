import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterAutomations, type FlowTrigger } from "@/server/otter/automations";

const Body = z.object({
  id: z.uuid().optional(), // omitted on first save → generated here
  flow: z.record(z.string(), z.unknown()).optional(),
  request: z.string().optional(),
  description: z.string().optional(),
  trigger: z
    .union([
      z.object({ mode: z.literal("event"), event_slug: z.string().min(1) }),
      z.object({ mode: z.literal("cron"), schedule_cron: z.string().min(1), timezone: z.string().optional() }),
    ])
    .optional(),
  policy_fix: z.string().optional(),
});

/** Save + bind (create or update). Policy-blocked 422 passes through to the UI. */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: Body,
  audit: "automation.save",
  handler: (ctx) =>
    otterAutomations.saveFlow({
      id: ctx.body.id ?? randomUUID(),
      flow: ctx.body.flow,
      request: ctx.body.request,
      description: ctx.body.description,
      trigger: ctx.body.trigger as FlowTrigger | undefined,
      policy_fix: ctx.body.policy_fix,
    }),
});
