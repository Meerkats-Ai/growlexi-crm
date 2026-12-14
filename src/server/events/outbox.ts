import { eventsOutbox } from "@/server/db/schema";
import type { Db, Tx } from "@/server/db/client";
import { validateEventPayload, type CrmEventKey } from "./catalog";

export type { CrmEventKey };

/**
 * Transactional outbox writer (seam S2).
 *
 * ALWAYS call inside the same transaction as the entity change:
 *
 *   await db.transaction(async (tx) => {
 *     const [deal] = await tx.insert(deals).values(...).returning();
 *     await emitEvent(tx, "crm.deal.created", { dealId: deal.id, ... });
 *   });
 *
 * The payload is validated against the EVENT_CATALOG schema — a malformed
 * event throws and rolls the whole transaction back (events are part of the
 * contract, not an afterthought). The publisher ships pending rows to
 * Otter's webhook with retries.
 */
export async function emitEvent(
  tx: Db | Tx,
  eventKey: CrmEventKey,
  payload: Record<string, unknown>,
): Promise<void> {
  const validated = validateEventPayload(eventKey, payload);
  await tx.insert(eventsOutbox).values({
    eventKey,
    payload: { ...validated, _emitted_at: new Date().toISOString() },
  });
  // Push to Otter shortly after the surrounding transaction commits (the
  // publisher only ever reads COMMITTED rows; a rollback simply leaves
  // nothing to ship). The background drainer is the safety net.
  const { scheduleOutboxKick } = await import("./publisher");
  scheduleOutboxKick();
}

/**
 * Emit an ADMIN-DEFINED custom event (no code schema — free-form payload).
 * The caller must have checked the key exists in event_definitions.
 */
export async function emitCustomEvent(
  tx: Db | Tx,
  eventKey: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await tx.insert(eventsOutbox).values({
    eventKey,
    payload: { ...payload, _emitted_at: new Date().toISOString() },
  });
  const { scheduleOutboxKick } = await import("./publisher");
  scheduleOutboxKick();
}
