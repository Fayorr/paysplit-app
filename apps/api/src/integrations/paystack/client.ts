import { ApiError } from "../../middleware/api-errors.js";

const paystackApi = "https://api.paystack.co";

export async function getPaystack(path: string, query: URLSearchParams, signal = AbortSignal.timeout(5000)) {
  const key = process.env.PAYSTACK_TEST_SECRET_KEY?.trim();
  if (!/^sk_test_\S+$/.test(key ?? "")) {
    throw new ApiError(503, "Bank lookup is unavailable until the Paystack sandbox is configured.", "BANK_LOOKUP_UNAVAILABLE");
  }

  try {
    const response = await fetch(`${paystackApi}${path}?${query}`, {
      headers: { Authorization: `Bearer ${key}` },
      redirect: "error",
      signal,
    });
    return { status: response.status, payload: await response.json() as unknown };
  } catch {
    throw new ApiError(502, "Paystack did not respond to the bank lookup. Try again shortly.");
  }
}
