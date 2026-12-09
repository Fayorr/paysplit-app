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

function isHttpsOrigin(value: string | undefined) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value.replace(/\/$/, "");
  } catch {
    return false;
  }
}

export function isSandboxEnabled() {
  // Render does not set NODE_ENV by default, so the explicit hosted opt-in decides
  // hosted access on its own instead of depending on NODE_ENV=production.
  const hosted = process.env.PAYSPLIT_HOSTED_SANDBOX?.trim() === "true" &&
    isHttpsOrigin(process.env.SUPABASE_URL?.trim()) && isHttpsOrigin(process.env.WEB_ORIGIN?.trim());
  if (hosted) return true;
  if (process.env.NODE_ENV === "production") return false;

  return isLoopback(process.env.SUPABASE_URL) && isLoopback(process.env.WEB_ORIGIN ?? "http://localhost:3000");
}

export function isSandboxAdmin(account: Account) {
  return isSandboxEnabled() &&
    account.email.toLowerCase() === process.env.MONNIFY_SANDBOX_ADMIN_EMAIL?.trim().toLowerCase();
}

export const requireSandboxAdmin: VerifiedRequestHandler = (_request, response, next) => {
  if (!isSandboxAdmin(response.locals.session.account)) {
    throw new ApiError(403, "Sign in with the configured sandbox admin account.", "ADMIN_REQUIRED");
  }

  response.set("Cache-Control", "private, no-store");
  next();
};
