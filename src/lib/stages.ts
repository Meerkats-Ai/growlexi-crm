/** Stage/status lists shared by server pages and client forms (mirror the DB enums). */
export const ORG_STAGES = ["prospect", "engaged", "customer", "churned", "partner"] as const;
export const CONTACT_STATUSES = ["lead", "active", "customer", "inactive"] as const;
export const DEAL_STAGES = ["discovery", "qualified", "proposal", "negotiation", "won", "lost"] as const;
