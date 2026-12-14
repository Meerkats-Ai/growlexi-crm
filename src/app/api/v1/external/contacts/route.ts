import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { AppError } from "@/server/api/errors";
import { db } from "@/server/db/client";
import { contactService } from "@/server/services/contact.service";

/** Look up a contact by email (primary or alias). */
export const GET = createHandler({
  auth: "external-key",
  query: z.object({ email: z.email() }),
  handler: async (ctx) => {
    const c = await contactService.byEmail(db, ctx.query.email);
    if (!c) throw AppError.notFound("Contact");
    return c;
  },
});
