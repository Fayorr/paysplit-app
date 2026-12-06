import { LandingPage } from "@/features/landing/landing-page";

import styles from "./auth.module.css";

export function AuthBackdrop() {
  return (
    <div className={styles.backdrop} inert aria-hidden="true">
      <LandingPage />
    </div>
  );
}
