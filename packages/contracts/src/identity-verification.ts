import { z } from "zod";

export const sandboxIdentityNumbers = {
  bvn: "54651333604",
  nin: "01234567890",
} as const;

export const sandboxCheckSchema = z.discriminatedUnion("method", [
  z.strictObject({
    method: z.literal("bvn"),
    number: z.literal(sandboxIdentityNumbers.bvn, "Enter the Prembly BVN test number shown above.").optional(),
  }),
  z.strictObject({
    method: z.literal("nin"),
    number: z.literal(sandboxIdentityNumbers.nin, "Enter the Prembly NIN test number shown above.").optional(),
  }),
  z.strictObject({ method: z.literal("liveness") }),
]);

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
