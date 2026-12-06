import { z } from "zod";

const email = z.string().trim().max(254).pipe(z.email("Enter a valid email address."));
const name = z.string().trim().min(1, "Enter your name.").max(100);
const newPassword = z.string().min(8, "Use at least 8 characters.").max(72);

export const emailSchema = z.object({ email });

export const verificationSchema = emailSchema.extend({
  code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
});

const passwordFields = {
  password: newPassword,
  confirmPassword: z.string().max(72),
};

function passwordsMatch(input: { password: string; confirmPassword: string }) {
  return input.password === input.confirmPassword;
}

const passwordMismatch = { message: "Passwords must match.", path: ["confirmPassword"] };

export const registrationIdentitySchema = emailSchema.extend({
  firstName: name,
  lastName: name,
});

export const registrationSchema = registrationIdentitySchema.extend(passwordFields).refine(passwordsMatch, passwordMismatch);
export type RegistrationIdentity = z.output<typeof registrationIdentitySchema>;

export const loginSchema = emailSchema.extend({
  password: z.string().min(1, "Enter your password.").max(72),
  remember: z.boolean().default(false),
});

export const passwordResetSchema = verificationSchema.extend(passwordFields)
  .refine(passwordsMatch, passwordMismatch);

export type Account = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
};

export type AuthApiError = {
  error: string;
  code?: string;
};
