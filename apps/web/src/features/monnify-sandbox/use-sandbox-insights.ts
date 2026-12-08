"use client";

import { useEffect, useState } from "react";

import { getSandboxInsights } from "@/lib/api/monnify-sandbox";
import type { SandboxInsightsState } from "@/types/pages/monnify-sandbox";

export function useSandboxInsights() {
  const [state, setState] = useState<SandboxInsightsState>({ status: "loading" });

  useEffect(() => {
    let request: AbortController | undefined;
    function load() {
      request?.abort();
      const current = new AbortController();
      request = current;
      getSandboxInsights(current.signal).then(
        (insights) => { if (!current.signal.aborted) setState({ status: "ready", insights }); },
        () => { if (!current.signal.aborted) setState({ status: "error" }); },
      );
    }

    load();
    window.addEventListener("focus", load);
    return () => {
      request?.abort();
      window.removeEventListener("focus", load);
    };
  }, []);

  return state;
}
