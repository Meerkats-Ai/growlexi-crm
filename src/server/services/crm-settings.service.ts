import { db } from "@/server/db/client";
import { appSettings } from "@/server/db/schema";
import { invalidateEventCaches, settings } from "./event-definitions.service";

/**
 * CRM behaviour settings (admin-editable, stored in app_settings).
 *  - auto_create_contacts: unknown external meeting attendees become contacts
 *  - auto_create_orgs:     …and their company domain becomes an organization
 *  - internal_domains:     comma list of OUR email domains (teammates ≠ contacts);
 *                          CRM users' email domains are always internal too
 *  - fathom_action_items_to_tasks: Fathom action items land as tasks
 */
export type CrmSettings = {
  autoCreateContacts: boolean;
  autoCreateOrgs: boolean;
  internalDomains: string[];
  fathomActionItemsToTasks: boolean;
};

const bool = (v: string | undefined, dflt: boolean) => (v == null ? dflt : v === "true");

export async function crmSettings(): Promise<CrmSettings> {
  const m = await settings();
  return {
    autoCreateContacts: bool(m.get("crm_auto_create_contacts"), true),
    autoCreateOrgs: bool(m.get("crm_auto_create_orgs"), true),
    internalDomains: (m.get("crm_internal_domains") ?? "")
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
    fathomActionItemsToTasks: bool(m.get("crm_fathom_action_items_to_tasks"), true),
  };
}

export async function saveCrmSettings(input: Partial<CrmSettings>, userId: string | null) {
  const rows: { key: string; value: string }[] = [];
  if (input.autoCreateContacts !== undefined) rows.push({ key: "crm_auto_create_contacts", value: String(input.autoCreateContacts) });
  if (input.autoCreateOrgs !== undefined) rows.push({ key: "crm_auto_create_orgs", value: String(input.autoCreateOrgs) });
  if (input.internalDomains !== undefined) rows.push({ key: "crm_internal_domains", value: input.internalDomains.join(",") });
  if (input.fathomActionItemsToTasks !== undefined)
    rows.push({ key: "crm_fathom_action_items_to_tasks", value: String(input.fathomActionItemsToTasks) });
  for (const r of rows) {
    await db
      .insert(appSettings)
      .values({ ...r, updatedBy: userId })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: r.value, updatedBy: userId, updatedAt: new Date() } });
  }
  invalidateEventCaches();
  return crmSettings();
}
