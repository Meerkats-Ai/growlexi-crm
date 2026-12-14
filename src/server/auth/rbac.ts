import { AppError } from "@/server/api/errors";
import type { Principal, Role } from "./types";

/**
 * SINGLE RBAC choke point. Route handlers declare roles; no role checks
 * anywhere else.
 *
 *  rep      → all records (team CRM); edits records
 *  manager  → + reassigns owners, pipeline reports
 *  admin    → everything incl. users / api-keys / Meerkats integration
 */
export function requireRole(p: Principal, roles: Role[]): void {
  if (p.kind === "api_key") return; // external keys are scope-gated, not role-gated
  if (!roles.includes(p.user.role)) {
    throw AppError.forbidden(`Requires role: ${roles.join(" | ")}`);
  }
}

/** The acting user id, or null for API-key (automation) calls. */
export function actorId(p: Principal): string | null {
  return p.kind === "user" ? p.user.id : null;
}
