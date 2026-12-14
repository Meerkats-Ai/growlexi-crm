import { asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { fullName } from "@/lib/email";
import { organizationService } from "./organization.service";
import { contactService } from "./contact.service";
import { dealService } from "./deal.service";

export type Opt = { id: string; label: string };

/** Select options for the CRM dialogs (server → client props). */
export const options = {
  users: async (): Promise<Opt[]> =>
    (await db.select({ id: users.id, name: users.name, active: users.active }).from(users).orderBy(asc(users.name)))
      .filter((u) => u.active)
      .map((u) => ({ id: u.id, label: u.name })),
  orgs: async (): Promise<Opt[]> => (await organizationService.options()).map((o) => ({ id: o.id, label: o.domain ? `${o.name} · ${o.domain}` : o.name })),
  contacts: async (): Promise<Opt[]> =>
    (await contactService.options()).map((c) => ({ id: c.id, label: c.email ? `${fullName(c)} · ${c.email}` : fullName(c) })),
  deals: async (): Promise<Opt[]> => (await dealService.options()).map((d) => ({ id: d.id, label: `${d.name} (${d.stage})` })),
};
