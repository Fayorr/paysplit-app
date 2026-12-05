import type { AuthApiError } from "@paysplit/contracts/auth";

export class AuthRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export async function authRequest<T>(
  path: string,
  options: { body?: object; method?: "POST"; signal?: AbortSignal } = {},
): Promise<T> {
  const { body, ...request } = options;
  const response = await fetch(`/api/auth/${path}`, {
    ...request,
    cache: "no-store",
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null) as AuthApiError | null;
    throw new AuthRequestError(
      result?.error ?? "PaySplit is temporarily unavailable. Try again shortly.",
      response.status,
      result?.code,
    );
  }

  return response.headers.get("content-type")?.includes("application/json")
    ? response.json() as Promise<T>
    : undefined as T;
}
