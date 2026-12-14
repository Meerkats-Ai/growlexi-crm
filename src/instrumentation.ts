/**
 * Next.js instrumentation — runs ONCE per server process start.
 * Starts the outbox drainer: every application event must reach Otter's
 * webhook (that is what invokes bound automations), so beyond the per-emit
 * kick we drain pending/retryable rows every 30s. Long-lived node server
 * (next start on Render) — a plain interval is reliable here.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const { publishPending } = await import("@/server/events/publisher");
  const timer = setInterval(() => {
    void publishPending().catch((e) =>
      console.warn("[outbox] drain failed:", e instanceof Error ? e.message : e),
    );
  }, 30_000);
  timer.unref?.();
  console.log("[outbox] background drainer started (30s)");
}
