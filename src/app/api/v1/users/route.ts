import { createHandler } from "@/server/api/factory";
import { UserCreate } from "@/server/api/schemas";
import { usersRepo } from "@/server/repositories/core.repo";

export const GET = createHandler({
  auth: "session",
  handler: () => usersRepo.list(),
});

export const POST = createHandler({
  auth: "session",
  roles: ["admin"],
  body: UserCreate,
  audit: "user.create",
  handler: (ctx) => usersRepo.insert({ name: ctx.body.name, email: ctx.body.email, role: ctx.body.role }),
});
