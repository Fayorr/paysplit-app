import { useEffect, useState } from "react";

import { getIdentityVerificationProgress } from "@/lib/api/identity-verification";
import type { IdentityProgressState } from "@/types/pages/onboarding";

export function useIdentityProgress(accountId: string | undefined, refresh = 0) {
  const [state, setState] = useState<IdentityProgressState>({ status: "loading" });

  useEffect(() => {
    if (!accountId) return;
    const request = new AbortController();
    getIdentityVerificationProgress(request.signal).then(
      (progress) => { if (!request.signal.aborted) setState({ status: "ready", progress }); },
      () => { if (!request.signal.aborted) setState({ status: "error" }); },
    );
    return () => request.abort();
  }, [accountId, refresh]);

  return state;
}
