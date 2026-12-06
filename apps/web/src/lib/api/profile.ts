import type { ProfileBasics, ProfileOverview } from "@paysplit/contracts/profile";

import { apiRequest } from "./client";

export function getProfileOverview(signal?: AbortSignal) {
  return apiRequest<ProfileOverview>("profile", { signal });
}

export function saveProfileBasics(profile: ProfileBasics) {
  return apiRequest<ProfileBasics>("profile", { method: "PUT", body: profile });
}
