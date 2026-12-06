"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type RefObject } from "react";

import { SuccessArtwork } from "@/features/auth/success-artwork";

import { SandboxCheck } from "./sandbox-check";
import styles from "./onboarding.module.css";

const methods = {
  nigeria: ["Bank Verification Number (BVN)", "National ID (NIN)"],
  international: ["Passport", "Driver’s Licence"],
} as const;

export function IdentityStep({ heading, showLiveness, edit, sandboxAvailable }: {
  heading: RefObject<HTMLHeadingElement | null>;
  showLiveness: () => void;
  edit: () => void;
  sandboxAvailable: boolean;
}) {
  const [region, setRegion] = useState<keyof typeof methods>("nigeria");
  const [method, setMethod] = useState(0);
  const nigeria = region === "nigeria";
  const sandboxEnabled = nigeria && sandboxAvailable;
  const sampleMethod = method === 0 ? "bvn" : "nin";
  const identityLabel = method === 0 ? "BVN" : "NIN";

  return (
    <section className={styles.panel} aria-labelledby="identity-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 id="identity-title" tabIndex={-1} ref={heading}>Select Verification Region</h2>
          <p>Choose the government identification method for your country.</p>
        </div>
        <div className={styles.identityFields}>
          <fieldset className={styles.regionChoices}>
            <legend className={styles.visuallyHidden}>Verification region</legend>
            {([
              ["nigeria", "Nigeria Identity", "BVN or NIN"],
              ["international", "International ID", "Passport or Driver’s Licence"],
            ] as const).map(([value, label, description]) => (
              <label key={value}>
                <span>{label}<small>{description}</small></span>
                <input type="radio" name="verification-region" value={value} checked={value === region}
                  onChange={() => { setRegion(value); setMethod(0); }} />
              </label>
            ))}
          </fieldset>
          <div className={styles.method}>
            <p>Select Identity Verification Method</p>
            <div className={styles.methodControls} role="group" aria-label="Verification method">
              {methods[region].map((label, index) => (
                <button type="button" key={label} aria-pressed={method === index} onClick={() => setMethod(index)}>{label}</button>
              ))}
            </div>
            {nigeria ? (
              <label className={styles.identityInput}>
                <span className={styles.visuallyHidden}>{methods[region][method]}</span>
                <input type="text" placeholder={sandboxEnabled ? `Built-in ${identityLabel} sample` : `Enter 11-digit ${identityLabel}`} disabled />
              </label>
            ) : (
              <div className={styles.uploadPlaceholder}>
                <Image src="/onboarding/upload.svg" alt="" width={20} height={20} />
                <span>Upload {method === 0 ? "passport" : "driver’s licence"}</span>
                <small>Document uploads are unavailable</small>
              </div>
            )}
            <p className={styles.unavailable}>
              {sandboxEnabled
                ? "Sandbox mode uses sample data. Your identity status stays pending."
                : "Identity verification is currently unavailable. Your profile is saved."}
            </p>
          </div>
        </div>
      </div>
      <div className={styles.identityActions}>
        {sandboxEnabled ? <SandboxCheck key={sampleMethod} method={sampleMethod} /> : (
          <button className={styles.action} type="button" disabled>
            {nigeria ? `Verify ${identityLabel}` : "Submit for verification"}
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
