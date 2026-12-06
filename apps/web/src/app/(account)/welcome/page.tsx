import { AuthBackdrop } from "@/features/auth/auth-backdrop";
import { Welcome } from "@/features/auth/welcome";

export default function WelcomePage() {
  return (
    <>
      <AuthBackdrop />
      <Welcome />
    </>
  );
}
