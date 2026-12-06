import type { Metadata } from "next";

import { ProfileOnboarding } from "@/features/onboarding/profile-onboarding";

export const metadata: Metadata = {
  title: "Profile Verification | PaySplit",
};

export default function OnboardingPage() {
  return <ProfileOnboarding />;
}
