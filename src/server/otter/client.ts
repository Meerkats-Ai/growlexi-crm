import { AppError } from "@/server/api/errors";
import { meerkatsApiConfig } from "@/server/services/event-definitions.service";

/**
 * S2S client for the Meerkats.ai white-label (public) API — /api/public/v1/*.
 *
 * KEY-ONLY auth (two headers on every data call):
 *   X-API-Key:    mk_live_…  (secret key — server-side only)
 *   X-Project-Id: the ONE pinned project uuid
 *
 * Config comes from ADMIN SETTINGS in the DB (env fallback) — the key and
 * project are set/rotated from Admin → Meerkats.ai integration, no redeploy.
 * The CRM frontend NEVER calls Meerkats directly.
 */
export async function otterFetch<T = unknown>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const { baseUrl, apiKey, projectId } = await meerkatsApiConfig();
  if (!apiKey || !projectId) {
    throw new AppError(
      "internal",
      "Meerkats.ai integration not configured — set the API key and project in Admin",
    );
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      "X-API-Key": apiKey,
      "X-Project-Id": projectId,
      ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  const json = (await res.json().catch(() => null)) as
    | ({ success?: boolean; error?: string } & Record<string, unknown>)
    | null;

  if (!res.ok || json?.success === false) {
    throw new AppError(
      res.status === 429 ? "rate_limited" : "internal",
      `Meerkats API ${path} failed: ${json?.error ?? res.status}`,
    );
  }
  return json as T;
}
