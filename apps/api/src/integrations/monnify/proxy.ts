import { fetch as undiciFetch, ProxyAgent } from "undici";

/**
 * Monnify whitelists the server IPs allowed to call its disbursement APIs, and Render has no fixed
 * outbound IP. When MONNIFY_PROXY_URL is set (a static-IP proxy such as QuotaGuard Static or Fixie,
 * e.g. http://user:pass@host:port), every Monnify API call is tunnelled through it so Monnify sees the
 * proxy's static IPs. Unset, calls go direct.
 */
let cached: { url: string; agent: ProxyAgent } | null = null;

export function monnifyProxyUrl() {
  const url = process.env.MONNIFY_PROXY_URL?.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function proxyAgent(url: string) {
  if (cached?.url !== url) cached = { url, agent: new ProxyAgent(url) };
  return cached.agent;
}

/** fetch for Monnify: through the static-IP proxy when one is configured, otherwise the built-in fetch. */
export async function monnifyFetch(url: URL, init: RequestInit): Promise<Response> {
  const proxy = monnifyProxyUrl();
  if (!proxy) return fetch(url, init);
  const response = await undiciFetch(url, {
    method: init.method,
    headers: init.headers as Record<string, string> | undefined,
    body: init.body as string | undefined,
    redirect: init.redirect,
    signal: init.signal,
    dispatcher: proxyAgent(proxy),
  });
  return response as unknown as Response;
}
