import { runPaydayAutomation } from "./payday-run.service.js";

const hour = 60 * 60 * 1000;

/**
 * Optional in-process schedule, enabled with PAYDAY_AUTORUN=true. It checks hourly so a payday is picked up
 * soon after midnight in Lagos; each run is idempotent, so repeated checks never fund or split twice.
 * Prefer an external cron calling POST /internal/payday-runs on hosts that sleep idle services.
 */
export function startPaydayAutorun() {
  if (process.env.PAYDAY_AUTORUN?.trim() !== "true") return;

  const run = () => runPaydayAutomation().catch((error: unknown) => {
    console.error("Scheduled payday automation failed", error);
  });
  setTimeout(run, 30_000).unref();
  setInterval(run, hour).unref();
  console.info("Payday automation will run hourly in this process.");
}
