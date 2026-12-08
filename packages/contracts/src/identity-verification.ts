import { z } from "zod";

export const nigeriaSandboxNumbers = {
  prembly: { bvn: "54651333604", nin: "01234567890" },
  dojah: { bvn: "22222222222", nin: "70123456789" },
} as const;

export type NigeriaIdentityProvider = keyof typeof nigeriaSandboxNumbers;

const sampleNumberError = "Use the sandbox test number shown above.";

export const sandboxCheckSchema = z.discriminatedUnion("method", [
  z.strictObject({
    method: z.literal("bvn"),
    number: z.literal([nigeriaSandboxNumbers.prembly.bvn, nigeriaSandboxNumbers.dojah.bvn], sampleNumberError).optional(),
  }),
  z.strictObject({
    method: z.literal("nin"),
    number: z.literal([nigeriaSandboxNumbers.prembly.nin, nigeriaSandboxNumbers.dojah.nin], sampleNumberError).optional(),
  }),
  z.strictObject({ method: z.literal("liveness") }),
]);

export type SandboxCheckInput = z.infer<typeof sandboxCheckSchema>;
export type SandboxVerificationMethod = SandboxCheckInput["method"];

export type SandboxVerificationAvailability = { provider: NigeriaIdentityProvider; available: boolean };

export type NigeriaSandboxStage = "identity" | "liveness" | "complete";
export type NigeriaSandboxProgress = SandboxVerificationAvailability & { stage: NigeriaSandboxStage };

export type SandboxVerificationResult = {
  mode: "sandbox";
  method: SandboxVerificationMethod;
  outcome: "sample_received";
};

export type NigeriaSandboxStepResult = SandboxVerificationResult & { stage: NigeriaSandboxStage };

export type IdentityVerificationProgress = {
  stage: "not_started" | "in_progress" | "complete";
  mode: "sandbox";
};

export type InternationalVerificationStatus =
  | "not_started"
  | "pending"
  | "in_review"
  | "approved"
  | "rejected"
  | "expired";

export type InternationalVerification = {
  mode: "sandbox";
  available: boolean;
  status: InternationalVerificationStatus;
  url: string | null;
};
