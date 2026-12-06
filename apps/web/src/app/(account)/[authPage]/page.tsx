import { notFound } from "next/navigation";

import { AuthPanel } from "@/features/auth/auth-panel";
import { AuthBackdrop } from "@/features/auth/auth-backdrop";
import { apiOrigin } from "@/lib/api/origin";
import type { AuthPage } from "@/types/pages/auth";

const authPages: readonly AuthPage[] = ["sign-in", "sign-up", "verify-email", "forgot-password", "reset-password"];

export const dynamicParams = false;

export function generateStaticParams() {
  return authPages.map((authPage) => ({ authPage }));
}

export default async function AccountPage({ params }: { params: Promise<{ authPage: string }> }) {
  const { authPage } = await params;
  const mode = authPages.find((page) => page === authPage);

  if (!mode) notFound();

  return (
    <>
      <AuthBackdrop />
      <AuthPanel key={mode} mode={mode} publicPreview={!apiOrigin} />
    </>
  );
}
