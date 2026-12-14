import { NextRequest, NextResponse } from "next/server";
import { otterConnectors } from "@/server/otter/connectors";

export const dynamic = "force-dynamic";

/**
 * OAuth callback for bring-your-own OAuth apps whose redirect_uri points at THIS
 * app (the provider's console registers /connect/callback). The browser arrives
 * here from the provider with ?code=&state=; we forward both to Meerkats
 * server-side for the token exchange, then land the user on /connectors.
 *
 * PUBLIC on purpose — a provider redirect carries no session. Abuse-safe: the
 * state is Meerkats-HMAC-signed, single-use, 10-min TTL, and must belong to the
 * project our API key is scoped to; this route holds no secrets and only forwards.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const q = req.nextUrl.searchParams;
  const back = (params: string) => NextResponse.redirect(new URL(`/connectors?${params}`, req.nextUrl.origin), 302);

  const providerError = q.get("error");
  if (providerError) return back(`error=${encodeURIComponent(providerError)}`);

  // Amazon SP-API names its code `spapi_oauth_code` and adds selling_partner_id.
  const code = q.get("spapi_oauth_code") || q.get("code") || "";
  const state = q.get("state") || "";
  if (!code || !state) return back("error=missing_code_or_state");

  const sellingPartnerId = q.get("selling_partner_id");
  try {
    const result = await otterConnectors.completeOAuth(
      state,
      code,
      sellingPartnerId ? { selling_partner_id: sellingPartnerId } : undefined,
    );
    const bind = result.needsAccountBinding ? "&bind=1" : "";
    return back(`connected=${encodeURIComponent(result.platform)}${bind}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "oauth_failed";
    return back(`error=${encodeURIComponent(msg.slice(0, 200))}`);
  }
}
