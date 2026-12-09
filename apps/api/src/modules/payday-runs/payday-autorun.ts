import { reconcileOpenTransfers } from "../payouts/payout.service.js";
import { runPaydayAutomation } from "./payday-run.service.js";

const hour = 60 * 60 * 1000;
const reconcileEvery = 2 * 60 * 1000;

/**
 * Optional in-process schedule, enabled with PAYDAY_AUTORUN=true. The payday check is read-only for
 * salary: it reports received or awaited salary and never posts a deposit or starts a split.
 * Prefer an external cron calling POST /internal/payday-runs on hosts that sleep idle services.
 */
export function startPaydayAutorun() {
  if (process.env.PAYOUT_RECONCILE?.trim() !== "false") {
    const reconcile = () => reconcileOpenTransfers().catch((error: unknown) => {
      console.error("Payout reconciliation failed", String(error));
    });
    setTimeout(reconcile, 20_000).unref();
    setInterval(reconcile, reconcileEvery).unref();
  }

  if (process.env.PAYDAY_AUTORUN?.trim() !== "true") return;
  const run = () => runPaydayAutomation().catch((error: unknown) => {
    console.error("Scheduled payday check failed", error);
  });
  setTimeout(run, 30_000).unref();
  setInterval(run, hour).unref();
  console.info("The payday check will run hourly in this process.");
}
