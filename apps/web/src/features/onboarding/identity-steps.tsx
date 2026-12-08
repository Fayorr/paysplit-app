"use client";

import { nigeriaSandboxNumbers, type NigeriaSandboxProgress, type NigeriaSandboxStage } from "@paysplit/contracts/identity-verification";
import Image from "next/image";
import Link from "next/link";
import { useState, type RefObject } from "react";

import { SuccessArtwork } from "@/features/auth/success-artwork";

import { SandboxCheck } from "./sandbox-check";
import styles from "./onboarding.module.css";

const methods = ["Bank Verification Number (BVN)", "National ID (NIN)"];

export function IdentityStep({ heading, edit, sandbox, onComplete }: {
  heading: RefObject<HTMLHeadingElement | null>;
  edit: () => void;
  sandbox: NigeriaSandboxProgress | null;
  onComplete: (stage: NigeriaSandboxStage) => void;
}) {
  const [method, setMethod] = useState(0);
  const [number, setNumber] = useState("");
  const sampleMethod = method === 0 ? "bvn" : "nin";
  const identityLabel = method === 0 ? "BVN" : "NIN";
  const provider = sandbox?.provider ?? "prembly";
  const providerName = provider === "dojah" ? "Dojah" : "Prembly";
  const sandboxAvailable = sandbox?.available === true;
  const sample = nigeriaSandboxNumbers[provider][sampleMethod];

  return (
    <section className={styles.panel} aria-labelledby="identity-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 id="identity-title" tabIndex={-1} ref={heading}>Nigeria Identity Verification</h2>
          <p>Choose BVN or NIN to verify your identity.</p>
        </div>
        <div className={styles.identityFields}>
          <div className={styles.method}>
            <p>Select Identity Verification Method</p>
            <div className={styles.methodControls} role="group" aria-label="Verification method">
              {methods.map((label, index) => (
                <button type="button" key={label} aria-pressed={method === index} onClick={() => {
                  if (method !== index) {
                    setMethod(index);
                    setNumber("");
                  }
                }}>{label}</button>
              ))}
            </div>
            <label className={styles.identityInput}>
              <span className={styles.visuallyHidden}>{methods[method]}</span>
                <input type="text" inputMode="numeric" autoComplete="off" maxLength={11} value={number}
                  onChange={(event) => setNumber(event.target.value)} disabled={!sandboxAvailable}
                  aria-describedby={sandboxAvailable ? "sandbox-sample-number" : undefined}
                  placeholder={`Enter 11-digit ${identityLabel} test number`} />
            </label>
            {sandboxAvailable && (
              <div className={styles.sandboxNumberHint}>
                <p id="sandbox-sample-number">{providerName} test number <code>{sample}</code></p>
                <button type="button" onClick={() => setNumber(sample)}>Use sample number</button>
              </div>
            )}
            <p className={styles.unavailable}>
              {sandboxAvailable
                ? "Use the test number to continue to the liveness check."
                : "Identity verification is currently unavailable. Your profile is saved."}
            </p>
          </div>
        </div>
      </div>
      <div className={styles.identityActions}>
        {sandboxAvailable ? (
          <SandboxCheck key={`${sampleMethod}-${number === sample}`} method={sampleMethod} number={number} onComplete={onComplete} />
        ) : (
          <button className={styles.action} type="button" disabled>
            Verify {identityLabel}
          </button>
        )}
        <div>
          <button type="button" onClick={edit}>Edit profile details</button>
          <Link href="/dashboard">Back to dashboard</Link>
        </div>
      </div>
    </section>
  );
}

export function LivenessStep({ heading, back, sandboxAvailable, onComplete }: {
  heading: RefObject<HTMLHeadingElement | null>;
  back: () => void;
  sandboxAvailable: boolean;
  onComplete: (stage: NigeriaSandboxStage) => void;
}) {
  return (
    <section className={styles.panel} aria-labelledby="identity-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 id="identity-title" tabIndex={-1} ref={heading}>Biometric Liveness Verification</h2>
          <p>Your sandbox ID check is complete. Run the sample liveness check to continue.</p>
        </div>
        <figure className={styles.livenessFigure}>
          <div className={styles.cameraExample}>
            <Image className={styles.cameraBackground} src="/onboarding/liveness-background.png" alt="" fill sizes="(max-width: 700px) 100vw, 50vw" />
            <div className={styles.cameraOval}>
              <Image src="/onboarding/liveness-portrait.png" alt="Example selfie positioned inside the oval" fill sizes="260px" />
            </div>
          </div>
          <figcaption>The sandbox liveness check uses a built-in test image.</figcaption>
        </figure>
      </div>
      <div className={styles.identityActions}>
        {sandboxAvailable ? <SandboxCheck method="liveness" onComplete={onComplete} /> : (
          <button className={styles.action} type="button" disabled>Run liveness sandbox check</button>
        )}
        <div>
          <button type="button" onClick={back}>Back to identity verification</button>
        </div>
      </div>
    </section>
  );
}

export function NigeriaSandboxCompletion({ heading }: { heading: RefObject<HTMLHeadingElement | null> }) {
  return (
    <section className={`${styles.panel} ${styles.sandboxComplete}`} aria-labelledby="identity-title">
      <div className={styles.content}>
        <SuccessArtwork />
        <div className={styles.intro}>
          <h2 id="identity-title" tabIndex={-1} ref={heading}>Sandbox checks complete</h2>
          <p>Your sample identity and liveness checks are complete. Continue to set up your PaySplit account.</p>
        </div>
      </div>
      <Link href="/dashboard?setup=1" className={styles.action}>Continue to Setup Checklist</Link>
    </section>
  );
}
