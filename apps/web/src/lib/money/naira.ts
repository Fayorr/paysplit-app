const grouping = new Intl.NumberFormat("en-NG");
const maxMinorAmount = BigInt(Number.MAX_SAFE_INTEGER);

function minorParts(amountMinor: number) {
  const digits = String(amountMinor).padStart(3, "0");
  return { whole: digits.slice(0, -2), fraction: digits.slice(-2) };
}

export function formatNaira(amountMinor: number) {
  const { whole, fraction } = minorParts(amountMinor);
  return `₦${grouping.format(BigInt(whole))}${fraction === "00" ? "" : `.${fraction}`}`;
}

export function formatNairaInput(amountMinor: number) {
  const { whole, fraction } = minorParts(amountMinor);
  return fraction === "00" ? whole : `${whole}.${fraction}`;
}

export function parseNairaInput(value: string): number | null {
  const amount = value.trim();
  if (!amount) return null;

  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(amount)) {
    throw new Error("Enter a target in naira with up to two decimal places.");
  }

  const [whole, fraction = ""] = amount.replaceAll(",", "").split(".");
  const minor = BigInt(whole + fraction.padEnd(2, "0"));

  if (minor === BigInt(0)) throw new Error("Enter a target above ₦0.");
  if (minor > maxMinorAmount) throw new Error("Enter a smaller target amount.");

  return Number(minor);
}
