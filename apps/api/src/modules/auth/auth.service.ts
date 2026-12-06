import type { Account } from "@paysplit/contracts/auth";
import type { AuthError, SupabaseClient, User } from "@supabase/supabase-js";

import { ApiError } from "../../middleware/api-errors.js";

type AuthClient = {
  auth: Pick<
    SupabaseClient["auth"],
    "signUp" | "signInWithPassword" | "verifyOtp" | "resend" | "resetPasswordForEmail"
    | "updateUser" | "getUser" | "signOut"
  >;
};

function reportProviderError(error: AuthError | null, status: number, message: string) {
  if (error) {
    if (error.status === 429) {
      throw new ApiError(429, "Too many attempts. Wait a minute and try again.");
    }

    if (!error.status || error.status >= 500) {
      throw new ApiError(503, "PaySplit authentication is temporarily unavailable.");
    }

    throw new ApiError(status, message);
  }
}

function toAccount(user: User): Account {
  if (!user.email || !user.email_confirmed_at) {
    throw new ApiError(403, "Verify your email first.", "EMAIL_UNVERIFIED");
  }

  const { first_name: firstName, last_name: lastName } = user.user_metadata;

  return {
    id: user.id,
    email: user.email,
    firstName: typeof firstName === "string" ? firstName : "",
    lastName: typeof lastName === "string" ? lastName : "",
  };
}

export async function registerAccount(
  client: AuthClient,
  input: { email: string; password: string; firstName: string; lastName: string },
) {
  const { error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { first_name: input.firstName, last_name: input.lastName } },
  });

  if (error?.code !== "user_already_exists") {
    reportProviderError(error, 400, "Could not create the account. Check your details and try again.");
  }
}

export async function signIn(client: AuthClient, email: string, password: string) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });

  if (error?.code === "email_not_confirmed") {
    throw new ApiError(403, "Verify your email first.", "EMAIL_UNVERIFIED");
  }

  reportProviderError(error, 401, "The email or password is incorrect.");

  if (!data.user) {
    throw new ApiError(401, "Sign in again to continue.");
  }

  return toAccount(data.user);
}

export async function verifyEmail(client: AuthClient, email: string, code: string) {
  const { data, error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
  reportProviderError(error, 400, "That code is invalid or expired. Request a new code if needed.");

  if (!data.user) {
    throw new ApiError(401, "Sign in again to continue.");
  }

  return toAccount(data.user);
}

export async function resendVerification(client: AuthClient, email: string) {
  const { error } = await client.auth.resend({ email, type: "signup" });
  if (error?.status === 429 || (error?.status && error.status >= 500)) {
    reportProviderError(error, 400, "Could not send the code.");
  }
}

export async function startPasswordReset(client: AuthClient, email: string) {
  const { error } = await client.auth.resetPasswordForEmail(email);
  reportProviderError(error, 400, "Could not request a password reset.");
}

export async function resetPassword(
  client: AuthClient,
  input: { email: string; code: string; password: string },
) {
  const { error: verificationError } = await client.auth.verifyOtp({
    email: input.email,
    token: input.code,
    type: "recovery",
  });
  reportProviderError(verificationError, 400, "That recovery code is invalid or expired.");

  const { error } = await client.auth.updateUser({ password: input.password });
  await client.auth.signOut({ scope: "local" });
  reportProviderError(error, 400, "Could not update your password. Request a new code and try again.");
}

export async function getAccount(client: AuthClient) {
  const { data, error } = await client.auth.getUser();

  if (error?.name !== "AuthSessionMissingError") {
    reportProviderError(error, 401, "Sign in to continue.");
  }

  if (!data.user) {
    throw new ApiError(401, "Sign in to continue.");
  }

  return toAccount(data.user);
}

export async function signOut(client: AuthClient) {
  const { error } = await client.auth.signOut({ scope: "local" });
  reportProviderError(error, 400, "Could not sign out.");
}
