import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterAutomations } from "@/server/otter/automations";

const Body = z.object({
  /** Chat transcript — user turns only; we fold refinements into one request. */
  messages: z.array(z.object({ role: z.enum(["user"]), content: z.string().min(1) })).min(1),
});

/**
 * Chat turn → author agent. The conversation IS the spec: the first message
 * states the goal, later messages refine it; we concatenate them so each
 * authoring round regenerates the flow against the full intent.
 */
export const POST = createHandler({
  auth: "session",
  roles: ["manager", "admin"],
  body: Body,
  audit: "automation.author",
  handler: async (ctx) => {
    const [first, ...rest] = ctx.body.messages.map((m) => m.content.trim());
    const request =
      rest.length === 0
        ? first
        : `${first}\n\nREFINEMENTS (apply all, latest wins on conflict):\n${rest
            .map((r, i) => `${i + 1}. ${r}`)
            .join("\n")}`;
    return otterAutomations.author(request);
  },
});
