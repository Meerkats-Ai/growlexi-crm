import { createHandler } from "@/server/api/factory";
import { otterAutomations } from "@/server/otter/automations";

/** Trigger vocabulary for the chat builder (Otter emitters ∪ observed crm.* slugs). */
export const GET = createHandler({
  auth: "session",
  handler: () => otterAutomations.bindableEvents(),
});
