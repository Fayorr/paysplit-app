import type { AuthApiError } from "@paysplit/contracts/auth";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: { body?: object; method?: "POST" | "PUT" | "DELETE"; signal?: AbortSignal } = {},
): Promise<T> {
  const { body, method, ...request } = options;
  const response = await fetch(`/api/${path}`, {
    ...request,
    method: method ?? (body ? "POST" : "GET"),
    cache: "no-store",
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null) as AuthApiError | null;
    throw new ApiRequestError(
      result?.error ?? "PaySplit is temporarily unavailable. Try again shortly.",
      response.status,
      result?.code,
    );
  }

  return response.headers.get("content-type")?.includes("application/json")
    ? response.json() as Promise<T>
    : undefined as T;
}
