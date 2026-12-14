import { asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

/** Users. CRM entities live in their own services. */
export const usersRepo = {
  list: () => db.select().from(users).orderBy(asc(users.name)),
  async byId(id: string) {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ?? null;
  },
  async byEmail(email: string) {
    const [row] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
    return row ?? null;
  },
  async insert(values: typeof users.$inferInsert) {
    const [user] = await db.insert(users).values({ ...values, email: values.email.toLowerCase() }).returning();
    return user;
  },
};
