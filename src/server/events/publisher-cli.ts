/* Manual/cron entrypoint: npm run outbox:publish */
import "dotenv/config";
import { publishPending } from "./publisher";

publishPending()
  .then(({ sent, failed }) => {
    console.log(`[outbox] sent=${sent} failed=${failed}`);
    process.exit(failed > 0 ? 1 : 0);
  })
  .catch((err) => {
    console.error("[outbox] fatal:", err);
    process.exit(1);
  });
