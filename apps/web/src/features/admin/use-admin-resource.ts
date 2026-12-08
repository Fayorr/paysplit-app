"use client";

import { useEffect, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import type { AdminResource } from "@/types/pages/admin";

export function useAdminResource<T>(load: (signal: AbortSignal) => Promise<T>, revision = 0) {
  const [state, setState] = useState<AdminResource<T>>({ status: "loading" });

  useEffect(() => {
    const request = new AbortController();
    load(request.signal).then(
      (data) => { if (!request.signal.aborted) setState({ status: "ready", data }); },
      (error: unknown) => {
        if (request.signal.aborted) return;
        setState({
          status: "error",
          unauthorized: error instanceof ApiRequestError && [401, 403].includes(error.status),
          message: error instanceof ApiRequestError ? error.message : "Could not load this page.",
        });
      },
    );

    return () => request.abort();
  }, [load, revision]);

  return { state, setState };
}
