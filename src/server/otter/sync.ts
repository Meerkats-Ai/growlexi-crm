import { otterFetch } from "./client";

/**
 * CDC / sync-status surface.
 *
 * NOTE: the public sync-status wrapper is being RE-ADDED on the Otter side
 * (removed with the retired CDP layer; data lives in the dlt-datahub
 * controller). Until it ships, these calls return 404 — the admin page
 * handles that as "sync status unavailable".
 */
export const otterSync = {
  status: () => otterFetch("/projects/sync-status"),
  history: () => otterFetch("/projects/sync-history"),
};
