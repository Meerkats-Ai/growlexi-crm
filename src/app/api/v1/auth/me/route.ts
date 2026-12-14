import { createHandler } from "@/server/api/factory";
import { AppError } from "@/server/api/errors";

/** Current session user (name, email, role). */
export const GET = createHandler({
  auth: "session",
  handler: async (ctx) => {
    if (ctx.principal.kind !== "user") throw AppError.unauthorized();
    const { id, name, email, role } = ctx.principal.user;
    return { id, name, email, role };
  },
});
