/**
 * Dev seed for the Outbound Overview and Action Centre: three client
 * organizations and campaigns on SmartLead, Instantly and HeyReach, pushed
 * through the same service the Meerkats flows use. That way detection runs
 * for real and produces one of each exception: unanswered positive replies,
 * a prospect in two campaigns, and a campaign whose reply rate dropped.
 *
 * Run against a LOCAL database only: npm run db:seed:outbound
 */
import "dotenv/config";
import { db } from "../src/server/db/client";
import { organizations } from "../src/server/db/schema";
import { outboundService } from "../src/server/services/outbound.service";

if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) {
  console.error("Refusing to seed demo outbound data into a non-local database.");
  process.exit(1);
}

const CLIENTS = [
  { name: "Northwind Logistics", domain: "northwind.example" },
  { name: "Acme Analytics", domain: "acme-analytics.example" },
  { name: "Brightpath Health", domain: "brightpath.example" },
];

const dayOffset = (n: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

/** 28 days of stats; `decline` halves replies in the most recent 7 days. */
function series(perDay: number, replyRate: number, positiveShare: number, decline = false) {
  return Array.from({ length: 28 }, (_, i) => {
    const recent = i < 7;
    const delivered = Math.round(perDay * (0.85 + ((i * 37) % 30) / 100));
    const rate = decline && recent ? replyRate * 0.3 : replyRate;
    const replies = Math.round(delivered * rate);
    return { day: dayOffset(i), sent: delivered + 3, delivered, replies, positiveReplies: Math.round(replies * positiveShare) };
  });
}

async function main() {
  await db.insert(organizations).values(CLIENTS.map((c) => ({ ...c, stage: "customer" as const, source: "outbound" }))).onConflictDoNothing();

  await outboundService.pushCampaigns({
    platform: "smartlead",
    campaigns: [
      { externalId: "sl-101", name: "Northwind · Heads of Ops · UK", status: "active", client: { domain: "northwind.example" }, daily: series(220, 0.045, 0.35) },
      { externalId: "sl-102", name: "Northwind · Fleet managers · DE", status: "active", client: { domain: "northwind.example" }, daily: series(160, 0.05, 0.3, true) },
      { externalId: "sl-201", name: "Acme · RevOps leaders · US", status: "active", client: { name: "Acme Analytics" }, daily: series(300, 0.032, 0.4) },
    ],
  });
  await outboundService.pushCampaigns({
    platform: "instantly",
    campaigns: [
      { externalId: "in-7", name: "Acme · Data teams · Series B", status: "active", client: { domain: "acme-analytics.example" }, daily: series(180, 0.038, 0.33) },
      { externalId: "in-9", name: "Brightpath · Clinic owners", status: "paused", daily: series(90, 0.06, 0.25) },
    ],
  });
  await outboundService.pushCampaigns({
    platform: "heyreach",
    campaigns: [{ externalId: "hr-3", name: "Brightpath · LinkedIn · Practice managers", status: "active", client: { domain: "brightpath.example" }, daily: series(60, 0.11, 0.3) }],
  });

  await outboundService.pushReplies({
    platform: "smartlead",
    replies: [
      { campaignExternalId: "sl-101", externalId: "r-1", prospectEmail: "jane.cole@freightco.example", prospectName: "Jane Cole", prospectCompany: "FreightCo", receivedAt: hoursAgo(5), sentiment: "interested", snippet: "Thanks for reaching out — this is timely. Could we talk Thursday afternoon?" },
      { campaignExternalId: "sl-201", externalId: "r-2", prospectEmail: "omar@datastack.example", prospectName: "Omar Haddad", prospectCompany: "DataStack", receivedAt: hoursAgo(28), sentiment: "meeting_request", snippet: "Send me a few times next week and loop in my VP." },
      { campaignExternalId: "sl-101", externalId: "r-3", prospectEmail: "li.wei@portside.example", prospectName: "Li Wei", receivedAt: hoursAgo(50), sentiment: "positive", snippet: "Sounds good, what's pricing like?", respondedAt: hoursAgo(46) },
      { campaignExternalId: "sl-102", externalId: "r-4", prospectEmail: "k.mueller@spedition.example", prospectName: "Klaus Müller", receivedAt: hoursAgo(10), sentiment: "not_interested", snippet: "Please remove me." },
    ],
  });

  await outboundService.pushLeads({
    platform: "smartlead",
    leads: [
      { campaignExternalId: "sl-201", email: "priya@cloudlytics.example", name: "Priya Nair", company: "Cloudlytics", firstContactedAt: hoursAgo(24 * 12) },
      { campaignExternalId: "sl-101", email: "jane.cole@freightco.example", name: "Jane Cole", company: "FreightCo", firstContactedAt: hoursAgo(24 * 9) },
    ],
  });
  await outboundService.pushLeads({
    platform: "instantly",
    leads: [{ campaignExternalId: "in-7", email: "priya@cloudlytics.example", name: "Priya Nair", company: "Cloudlytics", firstContactedAt: hoursAgo(24 * 3) }],
  });

  console.log("Detection:", await outboundService.detect());
  console.log("Seeded outbound demo data.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
