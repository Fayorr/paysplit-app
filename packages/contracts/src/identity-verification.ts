import { z } from "zod";

export const sandboxCheckSchema = z.strictObject({
  method: z.enum(["bvn", "nin", "liveness"]),
}, { error: "Select a sandbox verification method. The check uses built-in sample data." });

export type SandboxCheckInput = z.infer<typeof sandboxCheckSchema>;
export type SandboxVerificationMethod = SandboxCheckInput["method"];

export type SandboxVerificationAvailability = { available: boolean };

export type SandboxVerificationResult = {
  mode: "sandbox";
  method: SandboxVerificationMethod;
  outcome: "sample_received";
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
