import Image from "next/image";

import styles from "./onboarding.module.css";

const nigeriaSteps = ["Profile Basics", "Identity Verification", "Biometrics Liveness"];
const internationalSteps = ["Profile Basics", "Identity & Liveness"];

export function OnboardingProgress({ current, profileComplete, combined, completedIdentity, completedLiveness }: {
  current: number;
  profileComplete: boolean;
  combined: boolean;
  completedIdentity: boolean;
  completedLiveness: boolean;
}) {
  const labels = combined ? internationalSteps : nigeriaSteps;
  const completed = [profileComplete, completedIdentity, completedLiveness];
  const activeStep = completedLiveness ? -1 : current;
  return (
    <>
      <aside className={styles.sidebar} aria-label="Verification steps">
        <div className={styles.illustration}>
          <Image src="/onboarding/profile.png" width={144} height={144} alt="" />
        </div>
        <ol className={styles.desktopSteps}>
          {labels.map((label, index) => (
            <li key={label} aria-current={index === activeStep ? "step" : undefined}>
              <Image
                src={index === activeStep ? "/onboarding/step-current.svg" :
                  completed[index] ? "/onboarding/step-complete.svg" : "/onboarding/step-pending.svg"}
                width={27}
                height={27}
                alt=""
              />
              <span>{label}{completed[index] && <span className={styles.visuallyHidden}> completed</span>}</span>
            </li>
          ))}
        </ol>
        <p>We’ll use this number for verification and messages about your account.</p>
      </aside>

      <details className={styles.mobileProgress}>
        <summary aria-label={completedLiveness ? "Sandbox verification complete" : `Step ${current + 1} of ${labels.length}, ${labels[current]}`}>
          <span className={styles.mobileTrack} aria-hidden="true">
            {labels.map((label, index) => (
              <span className={styles.mobileStep} data-active={index === activeStep || completed[index]} key={label}>
                <Image
                  src={index === activeStep || completed[index] ? "/onboarding/mobile-step-current.svg" :
                    index === labels.length - 1 ? "/onboarding/mobile-step-last.svg" : "/onboarding/mobile-step-pending.svg"}
                  width={32}
                  height={32}
                  alt=""
                />
              </span>
            ))}
          </span>
          <span className={styles.expand}>
            <Image src="/onboarding/mobile-expand.svg" width={33} height={33} alt="" />
          </span>
        </summary>
        <ol>
          {labels.map((label, index) => (
            <li key={label} aria-current={index === activeStep ? "step" : undefined}>
              {label}{completed[index] && <span className={styles.visuallyHidden}> completed</span>}
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}
