import { z } from "zod";

import type { Account } from "./auth.js";

export const profileInputSchema = z.strictObject({
  country: z.literal("NG", "Select Nigeria as your residence country."),
  phoneNumber: z.string().trim()
    .min(1, "Enter your mobile phone number.")
    .max(32, "Enter a valid Nigerian mobile phone number."),
});

export type ProfileBasics = z.infer<typeof profileInputSchema>;

export type ProfileOverview = {
  account: Account;
  profile: ProfileBasics | null;
};
