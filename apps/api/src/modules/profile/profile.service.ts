import type { ProfileBasics } from "@paysplit/contracts/profile";
import { parsePhoneNumberFromString } from "libphonenumber-js/mobile";

import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";

type ProfileClient = VerifiedSessionLocals["session"]["client"];
type ProfileRow = { country: ProfileBasics["country"]; phone_number: string };

function toProfile(row: ProfileRow): ProfileBasics {
  return { country: row.country, phoneNumber: row.phone_number };
}

export async function getProfile(client: ProfileClient, userId: string) {
  const { data, error } = await client
    .from("customer_profiles")
    .select("country, phone_number")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new ApiError(503, "Could not load your profile. Try again shortly.");
  }

  return data ? toProfile(data) : null;
}

export async function saveProfile(client: ProfileClient, userId: string, input: ProfileBasics) {
  const phone = parsePhoneNumberFromString(input.phoneNumber, {
    defaultCountry: input.country,
    extract: false,
  });

  if (phone?.country !== input.country || phone.getType() !== "MOBILE" || phone.ext) {
    throw new ApiError(400, "Enter a valid Nigerian mobile phone number.", "INVALID_PHONE");
  }

  const { data, error } = await client
    .from("customer_profiles")
    .upsert({ user_id: userId, country: input.country, phone_number: phone.number }, {
      onConflict: "user_id",
    })
    .select("country, phone_number")
    .single();

  if (error) {
    throw new ApiError(503, "Could not save your profile. Try again shortly.");
  }

  return toProfile(data);
}
