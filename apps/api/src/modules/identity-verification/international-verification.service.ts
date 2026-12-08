import type { InternationalVerification } from "@paysplit/contracts/identity-verification";
import type { ProfileCountry } from "@paysplit/contracts/profile";

import { createDiditSandboxSession, getDiditSandboxConfig, getDiditSandboxStatus } from "../../integrations/didit/sandbox.js";
import { ApiError } from "../../middleware/api-errors.js";
import { internationalVerificationRepository } from "./international-verification.repository.js";

function callbackUrl() {
  const callback = new URL("/onboarding", process.env.WEB_ORIGIN ?? "http://localhost:3000");
  callback.searchParams.set("verification", "return");
  return callback.toString();
}

export async function internationalVerification(
  userId: string, country: ProfileCountry, start = false,
): Promise<InternationalVerification> {
  const config = getDiditSandboxConfig();
  if (!config) {
    if (start) throw new ApiError(503, "Didit sandbox verification is not configured.");
    return { mode: "sandbox", available: false, status: "not_started", url: null };
  }

  const reference = `paysplit:${userId}:${country}`;
  const repository = internationalVerificationRepository(userId, country);
  let reservation = await repository.read();
  if (reservation?.session_id) {
    const status = await getDiditSandboxStatus(config, reservation.session_id, reference);
    if (!start || (status !== "rejected" && status !== "expired")) {
      return { mode: "sandbox", available: true, status, url: status === "pending" ? reservation.session_url : null };
    }
    reservation = await repository.reserve(reservation);
  }
  if (!start) return { mode: "sandbox", available: true, status: "not_started", url: null };

  reservation ??= await repository.reserve(null);
  if (reservation.session_id && reservation.session_url) {
    return { mode: "sandbox", available: true, status: "pending", url: reservation.session_url };
  }

  const session = await createDiditSandboxSession(config, {
    requestId: `${reservation.request_id}:${config.workflowId}`, reference, callback: callbackUrl(),
  });
  const status = await getDiditSandboxStatus(config, session.id, reference);
  await repository.attach(reservation.request_id, session);
  return { mode: "sandbox", available: true, status, url: status === "pending" ? session.url : null };
}
