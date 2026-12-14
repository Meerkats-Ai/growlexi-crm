import type { User } from "@/server/db/schema";
import type { ApiKey } from "@/server/db/schema";

export type Role = "rep" | "manager" | "admin";

/** Who is making this request — a logged-in CRM user or an external API key. */
export type Principal =
  | { kind: "user"; user: User }
  | { kind: "api_key"; apiKey: ApiKey };

export function isUser(p: Principal): p is Extract<Principal, { kind: "user" }> {
  return p.kind === "user";
}
