import { createHandler } from "@/server/api/factory";
import { otterChat } from "@/server/otter/chat";

/** Model list for the chat's model selector (from Otter's llms catalog). */
export const GET = createHandler({
  auth: "session",
  handler: () => otterChat.models(),
});
