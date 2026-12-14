import { z } from "zod";
import { createHandler } from "@/server/api/factory";
import { otterConnectors } from "@/server/otter/connectors";
import { env } from "@/config";

const Body = z.object({
  /** Shop-specific providers (Shopify, Amazon Seller) need the consent host. */
  shop: z.string().optional(),
});

/**
 * Admin: start an OAuth connect. Returns the provider consent URL — the browser
 * navigates there; after consent Meerkats' callback lands it back on /connectors
 * (the return_url rides Meerkats' signed OAuth state).
 */
export const POST = createHandler({
  auth: "session",
  roles: ["admin"],
  body: Body,
  audit: "connector.oauth_start",
  handler: (ctx) =>
    otterConnectors.authorize(
      ctx.params.platform,
      `${env().APP_URL.replace(/\/$/, "")}/connectors`,
      ctx.body.shop?.trim() || undefined,
    ),
});
