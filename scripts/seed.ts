/**
 * Dev seed: 3 users, 3 organizations with contacts and deals, and meetings
 * ingested through the real meeting service (so email matching, org
 * attribution, deal auto-link and Fathom action items → tasks all run).
 * Skips if the admin already exists. Run: npm run db:seed
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "../src/server/db/client";
import { users } from "../src/server/db/schema";
import type { Principal } from "../src/server/auth/types";
import { saveCrmSettings } from "../src/server/services/crm-settings.service";
import { organizationService } from "../src/server/services/organization.service";
import { contactService } from "../src/server/services/contact.service";
import { dealService } from "../src/server/services/deal.service";
import { meetingService } from "../src/server/services/meeting.service";
import { activityService } from "../src/server/services/activity.service";

const TEAM = "growlexi.local";
const iso = (daysFromNow: number, hour = 10) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
const plus = (s: string, minutes: number) => new Date(new Date(s).getTime() + minutes * 60000).toISOString();

async function main() {
  const [existing] = await db.select().from(users).where(eq(users.email, `admin@${TEAM}`));
  if (existing) {
    console.log("Seed already applied (admin exists). Nothing to do.");
    process.exit(0);
  }

  const [admin, manager, rep] = await db
    .insert(users)
    .values([
      { name: "Admin", email: `admin@${TEAM}`, role: "admin" },
      { name: "Maya Manager", email: `maya@${TEAM}`, role: "manager" },
      { name: "Riya Rep", email: `riya@${TEAM}`, role: "rep" },
    ])
    .returning();
  const asAdmin: Principal = { kind: "user", user: admin };
  await saveCrmSettings({ internalDomains: [TEAM], autoCreateContacts: true, autoCreateOrgs: true, fathomActionItemsToTasks: true }, admin.id);

  // ── organizations ──
  const acme = await organizationService.create(asAdmin, { name: "Acme Robotics", domain: "acme.io", industry: "Manufacturing", employeeRange: "201-1000", stage: "engaged", ownerId: rep.id, address: { city: "Pune", country: "India" } });
  const globex = await organizationService.create(asAdmin, { name: "Globex", domain: "globex.com", industry: "Logistics", employeeRange: "1000+", stage: "customer", ownerId: manager.id, address: { city: "Singapore", country: "Singapore" } });
  const initech = await organizationService.create(asAdmin, { name: "Initech", domain: "initech.co", industry: "Software", employeeRange: "51-200", stage: "prospect", ownerId: rep.id });

  // ── contacts (org auto-attached from email domain) ──
  const priya = await contactService.create(asAdmin, { firstName: "Priya", lastName: "Shah", email: "priya@acme.io", title: "VP Operations", status: "active", ownerId: rep.id });
  await contactService.create(asAdmin, { firstName: "Tom", lastName: "Becker", email: "tom.becker@acme.io", title: "Head of IT", status: "lead", ownerId: rep.id });
  const hank = await contactService.create(asAdmin, { firstName: "Hank", lastName: "Scorpio", email: "hank@globex.com", title: "CEO", status: "customer", ownerId: manager.id });
  await contactService.create(asAdmin, { firstName: "Bill", lastName: "Lumbergh", email: "bill@initech.co", title: "Director", status: "lead", ownerId: rep.id });

  // ── deals ──
  const acmeDeal = await dealService.create(asAdmin, { name: "Acme — automation pilot", organizationId: acme.id, primaryContactId: priya.id, stage: "proposal", amount: 48000, currency: "USD", expectedCloseDate: iso(30).slice(0, 10), ownerId: rep.id });
  await dealService.create(asAdmin, { name: "Globex — renewal 2027", organizationId: globex.id, primaryContactId: hank.id, stage: "negotiation", amount: 120000, currency: "USD", expectedCloseDate: iso(14).slice(0, 10), ownerId: manager.id });
  await dealService.create(asAdmin, { name: "Globex — APAC expansion", organizationId: globex.id, stage: "qualified", amount: 65000, currency: "USD", ownerId: manager.id });
  await dealService.create(asAdmin, { name: "Initech — discovery", organizationId: initech.id, stage: "discovery", amount: 15000, currency: "USD", ownerId: rep.id });

  // ── meetings, ingested like Meerkats would push them ──
  // 1) past Fathom call with Acme: summary, transcript, action items, plus an unknown Acme attendee (auto-created)
  const s1 = iso(-3, 9);
  const m1 = await meetingService.ingest(asAdmin, {
    provider: "fathom",
    recording_id: 900001,
    title: "Acme pilot scoping",
    meeting_title: "Acme <> GrowLexi — pilot scoping",
    url: "https://fathom.video/calls/900001",
    share_url: "https://fathom.video/share/demo-900001",
    scheduled_start_time: s1,
    scheduled_end_time: plus(s1, 45),
    recording_start_time: s1,
    recording_end_time: plus(s1, 42),
    recorded_by: { name: "Riya Rep", email: `riya@${TEAM}` },
    calendar_invitees: [
      { name: "Riya Rep", email: `riya@${TEAM}`, is_external: false },
      { name: "Priya Shah", email: "priya@acme.io", is_external: true },
      { name: "Arjun Mehta", email: "arjun.mehta@acme.io", is_external: true },
    ],
    default_summary: {
      markdown_formatted:
        "## Key takeaways\n- Acme wants to automate inbound order triage across 3 plants.\n- Budget approved for a 6-week pilot; Priya owns the decision.\n- Concern: SAP integration timeline.\n\n## Next steps\n- Send pilot SOW with SAP connector scope.\n- Arjun to share sample order data.",
    },
    transcript: [
      { speaker: { display_name: "Riya Rep", matched_calendar_invitee_email: `riya@${TEAM}` }, text: "Thanks for making time. Shall we start with the plants in scope?", timestamp: "00:00:05" },
      { speaker: { display_name: "Priya Shah", matched_calendar_invitee_email: "priya@acme.io" }, text: "Yes, three plants. Order triage is the bottleneck.", timestamp: "00:00:14" },
      { speaker: { display_name: "Arjun Mehta", matched_calendar_invitee_email: "arjun.mehta@acme.io" }, text: "I can export a month of orders for you.", timestamp: "00:05:40" },
    ],
    action_items: [
      { description: "Send pilot SOW with SAP connector scope", completed: false, assignee: { name: "Riya Rep", email: `riya@${TEAM}` } },
      { description: "Share sample order data", completed: false, assignee: { name: "Arjun Mehta", email: "arjun.mehta@acme.io" } },
    ],
  });

  // 2) past Fathom call with Globex: a personal-email attendee stays unmatched (free mail → no org)
  const s2 = iso(-1, 13);
  const m2 = await meetingService.ingest(asAdmin, {
    provider: "fathom",
    recording_id: 900002,
    title: "Globex renewal check-in",
    url: "https://fathom.video/calls/900002",
    scheduled_start_time: s2,
    recording_start_time: s2,
    recording_end_time: plus(s2, 28),
    recorded_by: { name: "Maya Manager", email: `maya@${TEAM}` },
    calendar_invitees: [
      { name: "Maya Manager", email: `maya@${TEAM}`, is_external: false },
      { name: "Hank Scorpio", email: "hank@globex.com", is_external: true },
      { name: "Frank Grimes", email: "frank.grimes.home@gmail.com", is_external: true },
    ],
    default_summary: { markdown_formatted: "- Renewal at 120k agreed in principle.\n- Legal review of the DPA pending.\n- Hank introduced Frank (procurement) on personal email." },
    action_items: [{ description: "Send updated DPA to Globex legal", completed: false, assignee: { email: `maya@${TEAM}` } }],
  });

  // 3) upcoming calendar meeting with Initech (for reminders)
  const s3 = iso(0, new Date().getUTCHours() + 1);
  const m3 = await meetingService.ingest(asAdmin, {
    provider: "google_calendar",
    calendar_event_id: "gcal-demo-initech-1",
    title: "Initech intro call",
    status: "scheduled",
    scheduled_start_time: s3,
    scheduled_end_time: plus(s3, 30),
    meeting_url: "https://meet.google.com/abc-defg-hij",
    organizer_email: `riya@${TEAM}`,
    calendar_invitees: [
      { name: "Riya Rep", email: `riya@${TEAM}`, is_external: false },
      { name: "Bill Lumbergh", email: "bill@initech.co", is_external: true },
    ],
  });

  await activityService.log(asAdmin, { recordType: "deal", recordId: acmeDeal.id, kind: "note", body: "Priya confirmed budget owner is the COO; keep her looped in on the SOW." }, rep.id);

  console.log("Seeded:", { users: 3, organizations: 3, deals: 4, meetings: [m1, m2, m3].map((m) => ({ id: m.meetingId, matched: m.matchedContactIds.length, created: m.createdContactIds.length, unmatched: m.unmatchedEmails, deal: m.dealId, tasks: m.tasksCreated })) });
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
