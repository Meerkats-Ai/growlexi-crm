import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { devPrincipal } from "./dev";
import { principalForUserId } from "./neon-auth";
import { SESSION_COOKIE, verifySessionJwt } from "./credentials";
import type { Principal } from "./types";

/**
 * Principal for SERVER COMPONENTS. Order: dev bypass → crm_session cookie.
 * No valid session → redirect to /login.
 */
export async function getServerPrincipal(): Promise<Principal> {
  const dev = await devPrincipal();
  if (dev) return dev;

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const userId = await verifySessionJwt(token);
    if (userId) {
      const principal = await principalForUserId(userId);
      if (principal) return principal;
    }
  }
  redirect("/login");
}
