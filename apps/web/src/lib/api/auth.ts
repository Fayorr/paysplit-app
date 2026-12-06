import { apiRequest } from "./client";

export function authRequest<T>(
  path: string,
  options?: { body?: object; method?: "POST"; signal?: AbortSignal },
) {
  return apiRequest<T>(`auth/${path}`, options);
}
