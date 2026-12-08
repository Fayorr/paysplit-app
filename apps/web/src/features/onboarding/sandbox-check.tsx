import { sandboxCheckSchema, type NigeriaSandboxStage, type SandboxVerificationMethod } from "@paysplit/contracts/identity-verification";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { runSandboxCheck } from "@/lib/api/identity-verification";
import type { SandboxCheckState } from "@/types/pages/onboarding";

import styles from "./onboarding.module.css";

const labels = { bvn: "BVN", nin: "NIN", liveness: "liveness" };

export function SandboxCheck({ method, number, onComplete }: {
  method: SandboxVerificationMethod;
  number?: string;
  onComplete: (stage: NigeriaSandboxStage) => void;
}) {
  const router = useRouter();
  const request = useRef<AbortController | null>(null);
  const [state, setState] = useState<SandboxCheckState>({ status: "idle" });
  const label = labels[method];

  useEffect(() => () => request.current?.abort(), []);

  async function check() {
    if (request.current) return;

    const input = sandboxCheckSchema.safeParse(method === "liveness" ? { method } : { method, number: number?.trim() ?? "" });
    if (!input.success) {
      setState({ status: "error", message: input.error.issues[0]?.message ?? "Check the test number and try again." });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setState({ status: "running" });

    try {
      const result = await runSandboxCheck(input.data, controller.signal);
      if (controller.signal.aborted) return;

      if (result?.mode !== "sandbox" || result.method !== method || result.outcome !== "sample_received" ||
        (result.stage !== "liveness" && result.stage !== "complete") ||
        (method === "liveness" && result.stage !== "complete")) {
        setState({ status: "error", message: "Could not read the next sandbox stage. Try again." });
        return;
      }
      setState({ status: "idle" });
      onComplete(result.stage);
    } catch (cause) {
      if (controller.signal.aborted) return;

      if (cause instanceof ApiRequestError && (cause.status === 401 || cause.status === 403)) {
        router.replace("/sign-in");
        return;
      }

      setState({
        status: "error",
        message: cause instanceof ApiRequestError ? cause.message : "Could not run the sample check. Try again.",
      });
    } finally {
      request.current = null;
    }
  }

  return (
    <>
      <button className={styles.action} type="button" disabled={state.status === "running"} onClick={check}>
        {state.status === "running" ? "Checking sample…" : `Run ${label} sandbox check`}
      </button>
      {state.status === "error" && <p className={styles.error} role="alert">{state.message}</p>}
    </>
  );
}
