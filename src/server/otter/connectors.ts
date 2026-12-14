import { otterFetch } from "./client";
import { env } from "@/config";

/** The CRM-side OAuth callback URL — what an admin registers with a provider when their
 *  bring-your-own OAuth app redirects to this app instead of Meerkats. */
export function crmCallbackUrl(): string {
  return `${env().APP_URL.replace(/\/$/, "")}/connect/callback`;
}

/** One connector card from Meerkats' catalog, merged with this project's state. */
export type OtterConnector = {
  platform: string;
  label: string;
  description: string;
  mode: "oauth" | "apikey" | "config";
  category: string;
  connected: boolean;
  status: string;
  /** OAuth platforms: an app (own or shared) exists, so Connect can start. */
  oauthReady: boolean;
  oauth_enabled: boolean;
  /** apikey/config platforms: the credential fields to render in the connect dialog. */
  fields: Array<{ key: string; label?: string; secret?: boolean; placeholder?: string; required?: boolean }>;
  /** Non-secret saved config values (pre-fills the dialog when connected). */
  values: Record<string, string> | null;
  brandColor: string | null;
  note: string | null;
  lastSyncAt: string | null;
  syncStatus: string | null;
  /** Ad platform connected but no ad account bound yet — open the account picker. */
  needsAccount: boolean;
};

export type OtterOAuthApp = {
  platform: string;
  label: string;
  configured: boolean;
  /** 'own' = this project registered its own app; 'global' = inherited shared default; null = none. */
  source: "own" | "org" | "global" | null;
  clientId: string | null;
  redirectUri: string;
  /** The Meerkats callback URL to register with the provider (managed mode). */
  expectedCallbackUrl: string;
  developerToken: string | null;
  appId: string | null;
  scopes: string[];
};

export type OtterAdConnection = {
  platform: string;
  accounts: Array<{ id: string; name?: string; currency?: string }>;
  bound_account_ids: string[];
  error?: string;
};

/**
 * White-label connector management — list platforms, save bring-your-own OAuth
 * apps, start/complete OAuth connects, connect apikey/config platforms, bind ad
 * accounts, disconnect. All against the Meerkats public API with the project key.
 */
export const otterConnectors = {
  list: () => otterFetch<{ connectors: OtterConnector[] }>("/connectors"),

  /** Case A/B start: returns the provider consent URL to navigate the browser to.
   *  `returnUrl` = where Meerkats' callback should land the browser afterwards. */
  authorize: (platform: string, returnUrl: string, shop?: string) =>
    otterFetch<{ url: string }>(
      `/connectors/${encodeURIComponent(platform)}/authorize?return_url=${encodeURIComponent(returnUrl)}${
        shop ? `&shop=${encodeURIComponent(shop)}` : ""
      }`,
    ),

  /** Case B completion: the provider redirected to THIS app; forward code+state for the exchange. */
  completeOAuth: (state: string, code: string, extras?: Record<string, unknown>) =>
    otterFetch<{ ok: boolean; platform: string; status: string; needsAccountBinding: boolean; onboardingJobId: string | null }>(
      "/connectors/oauth/complete",
      { method: "POST", body: { state, code, ...(extras ? { extras } : {}) } },
    ),

  connectApiKey: (platform: string, credentials: Record<string, string>, label?: string) =>
    otterFetch<{ ok: boolean; platform: string; status: string }>(
      `/connectors/${encodeURIComponent(platform)}/connect`,
      { method: "POST", body: { credentials, ...(label ? { label } : {}) } },
    ),

  disconnect: (platform: string) =>
    otterFetch<{ ok: boolean; platform: string }>(`/connectors/${encodeURIComponent(platform)}`, {
      method: "DELETE",
    }),

  oauthApps: () => otterFetch<{ apps: OtterOAuthApp[] }>("/connectors/oauth-apps"),

  saveOAuthApp: (
    platform: string,
    input: {
      clientId: string;
      /** Blank = keep the stored secret (write-only). */
      clientSecret?: string;
      redirectUri?: string;
      developerToken?: string;
      appId?: string;
    },
  ) =>
    otterFetch<{ ok: boolean; platform: string; redirectUri: string }>(
      `/connectors/oauth-apps/${encodeURIComponent(platform)}`,
      { method: "PUT", body: input },
    ),

  deleteOAuthApp: (platform: string) =>
    otterFetch<{ ok: boolean; platform: string }>(
      `/connectors/oauth-apps/${encodeURIComponent(platform)}`,
      { method: "DELETE" },
    ),

  adConnections: () => otterFetch<{ connections: OtterAdConnection[] }>("/connectors/ad-connections"),

  bindAccount: (platform: string, accountIds: string[]) =>
    otterFetch<{ success: boolean; bound_account_ids: string[] }>(
      `/connectors/${encodeURIComponent(platform)}/bind-account`,
      { method: "POST", body: { account_ids: accountIds } },
    ),
};
