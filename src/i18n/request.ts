import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { env } from "@/config";

export const LOCALES = ["en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en"; // add locales by dropping messages/<locale>.json and extending LOCALES
export const LOCALE_COOKIE = "crm_locale";

/**
 * Cookie-based locale (no /es|/en URL prefixes — auth-gated CRM, no SEO).
 * The sidebar switcher sets the cookie via a server action.
 */
export default getRequestConfig(async () => {
  const store = await cookies();
  const raw = store.get(LOCALE_COOKIE)?.value;
  const locale: Locale = LOCALES.includes(raw as Locale) ? (raw as Locale) : DEFAULT_LOCALE;
  return {
    locale,
    // Render runs UTC — format in the team's zone (override with APP_TIMEZONE).
    timeZone: env().APP_TIMEZONE,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
