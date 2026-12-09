/** ₦1,234.50 style, from kobo. Integer arithmetic only, so no floating-point drift. */
export function formatMinor(minor: number) {
  const sign = minor < 0 ? "-" : "";
  const absolute = Math.abs(Math.trunc(minor));
  const naira = Math.floor(absolute / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}₦${naira}.${String(absolute % 100).padStart(2, "0")}`;
}

/** 1234.50 style, for CSV cells. */
export function plainMinor(minor: number) {
  const sign = minor < 0 ? "-" : "";
  const absolute = Math.abs(Math.trunc(minor));
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
}
