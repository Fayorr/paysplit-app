"use client";

import { nigeriaSandboxNumbers, type SandboxVerificationAvailability } from "@paysplit/contracts/identity-verification";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type RefObject } from "react";

import { SuccessArtwork } from "@/features/auth/success-artwork";

import { SandboxCheck } from "./sandbox-check";
import styles from "./onboarding.module.css";

const methods = ["Bank Verification Number (BVN)", "National ID (NIN)"];

export function IdentityStep({ heading, showLiveness, edit, sandbox }: {
  heading: RefObject<HTMLHeadingElement | null>;
  showLiveness: () => void;
  edit: () => void;
  sandbox: SandboxVerificationAvailability | null;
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
                ? "Sandbox mode uses sample data. Your identity status stays pending."
                : "Identity verification is currently unavailable. Your profile is saved."}
            </p>
          </div>
        </div>
      </div>
      <div className={styles.identityActions}>
        {sandboxAvailable ? <SandboxCheck key={`${sampleMethod}-${number === sample}`} method={sampleMethod} number={number} /> : (
          <button className={styles.action} type="button" disabled>
            Verify {identityLabel}
          </button>
        )}
        <div>
          <button type="button" onClick={edit}>Edit profile details</button>
          <button type="button" onClick={showLiveness}>Preview liveness step</button>
          <Link href="/dashboard">Back to dashboard</Link>
        </div>
      </div>
    </section>
  );
}

export function LivenessPreview({ heading, back, sandboxAvailable }: {
  heading: RefObject<HTMLHeadingElement | null>;
  back: () => void;
  sandboxAvailable: boolean;
}) {
  const approval = useRef<HTMLDialogElement>(null);

  return (
    <section className={styles.panel} aria-labelledby="identity-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 id="identity-title" tabIndex={-1} ref={heading}>Biometric Liveness Verification</h2>
          <p>Ensure you are in good lighting. Look directly into the camera frame.</p>
        </div>
        <figure className={styles.livenessFigure}>
          <div className={styles.cameraExample}>
            <Image className={styles.cameraBackground} src="/onboarding/liveness-background.png" alt="" fill sizes="(max-width: 700px) 100vw, 50vw" />
            <div className={styles.cameraOval}>
              <Image src="/onboarding/liveness-portrait.png" alt="Example selfie positioned inside the oval" fill sizes="260px" />
            </div>
          </div>
          <figcaption>
            {sandboxAvailable
              ? "The sandbox uses a built-in test image. Camera capture is currently unavailable."
              : "Example only. The camera will be available after identity verification."}
          </figcaption>
        </figure>
      </div>
      <div className={styles.identityActions}>
        {sandboxAvailable ? <SandboxCheck method="liveness" /> : (
          <button className={styles.action} type="button" disabled>Take shot</button>
        )}
        <div>
          <button type="button" onClick={back}>Back to identity verification</button>
          <button type="button" onClick={() => approval.current?.showModal()}>Preview approval screen</button>
        </div>
      </div>
      <dialog ref={approval} className={styles.approvalDialog} aria-labelledby="approval-preview-title">
        <SuccessArtwork />
        <button type="button" className={styles.approvalClose} aria-label="Close approval preview"
          onClick={() => approval.current?.close()}><Image src="/auth/close.svg" width={24} height={24} alt="" /></button>
        <div className={styles.approvalHeader}>
          <h2 id="approval-preview-title">Identity Approved</h2>
          <p>Screen preview. Your identity verification is still pending.</p>
        </div>
        <Image className={styles.approvalDivider} src="/onboarding/identity-divider.svg" width={415} height={25} alt="" />
        <div className={styles.approvalActions}>
          <Link href="/dashboard?setup=1" className={styles.action}>Continue to Setup Checklist</Link>
        </div>
      </dialog>
    </section>
  );
}
