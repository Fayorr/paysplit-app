"use client";

import { useEffect, useState } from "react";

/**
 * The current time, or null until the page is running in the browser. Prerendered pages are built ahead of
 * time, so anything that shows today's date or greeting waits for this to avoid rendering a stale date.
 */
export function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return now;
}
