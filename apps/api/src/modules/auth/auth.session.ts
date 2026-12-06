import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Request, Response } from "express";

import { ApiError } from "../../middleware/api-errors.js";

const rememberCookie = "paysplit-remember-until";
const thirtyDays = 30 * 24 * 60 * 60;

function getSettings() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new ApiError(503, "PaySplit authentication is temporarily unavailable.");
  }

  return { url, key };
}

function cookieSettings() {
  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  return { path: "/", httpOnly: true, sameSite: "lax" as const, secure: webOrigin.startsWith("https://") };
}

export function createAuthClient() {
  const { url, key } = getSettings();

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function createSessionClient(request: Request, response: Response, remember?: boolean) {
  const { url, key } = getSettings();
  const cookieOptions = cookieSettings();
  const cookies = parseCookieHeader(request.get("cookie") ?? "")
    .flatMap(({ name, value }) => value === undefined ? [] : [{ name, value }]);
  const now = Math.floor(Date.now() / 1_000);
  const savedUntil = Number(cookies.find(({ name }) => name === rememberCookie)?.value ?? 0);
  const remaining = Number.isSafeInteger(savedUntil)
    ? Math.min(thirtyDays, Math.max(0, savedUntil - now))
    : 0;
  const rememberFor = remember === undefined ? remaining : remember ? thirtyDays : 0;

  return createServerClient(url, key, {
    cookieOptions: { ...cookieOptions, name: "paysplit-session" },
    cookies: {
      getAll: () => cookies,
      setAll(items) {
        for (const { name, value, options } of items) {
          const maxAge = options.maxAge === 0 ? 0 : rememberFor || undefined;
          response.append("Set-Cookie", serializeCookieHeader(name, value, { ...cookieOptions, maxAge }));
        }
      },
    },
  });
}

export function setRememberSession(response: Response, remember: boolean) {
  const until = remember ? String(Math.floor(Date.now() / 1_000) + thirtyDays) : "";

  response.append("Set-Cookie", serializeCookieHeader(rememberCookie, until, {
    ...cookieSettings(),
    maxAge: remember ? thirtyDays : 0,
  }));
}
