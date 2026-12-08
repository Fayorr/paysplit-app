import type { Account } from "@paysplit/contracts/auth";

import { ApiError } from "./api-errors.js";
import type { VerifiedRequestHandler } from "./verified-session.js";

function isLoopback(value: string | undefined) {
  if (!value) return false;
  try {
    const { hostname, protocol } = new URL(value);
    return protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  } catch {
    return false;
  }
}

export function isLocalSandbox() {
  return process.env.NODE_ENV !== "production" &&
    isLoopback(process.env.SUPABASE_URL) && isLoopback(process.env.WEB_ORIGIN ?? "http://localhost:3000");
}

export function isLocalAdmin(account: Account) {
  return isLocalSandbox() &&
    account.email.toLowerCase() === process.env.MONNIFY_SANDBOX_ADMIN_EMAIL?.trim().toLowerCase();
}

export const requireLocalAdmin: VerifiedRequestHandler = (_request, response, next) => {
  if (!isLocalAdmin(response.locals.session.account)) {
    throw new ApiError(403, "Sign in with the configured local admin account.", "ADMIN_REQUIRED");
  }

  response.set("Cache-Control", "private, no-store");
  next();
};
