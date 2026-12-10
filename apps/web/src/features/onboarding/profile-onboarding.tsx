"use client";

import { profileCountrySchema, profileInputSchema, type ProfileCountry } from "@paysplit/contracts/profile";
import type { NigeriaSandboxProgress, NigeriaSandboxStage } from "@paysplit/contracts/identity-verification";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { CustomerActions, CustomerActionsSkeleton } from "@/components/customer-actions";
import { CustomerHeader } from "@/components/customer-header";
import { LoadingStatus, Skeleton } from "@/components/skeleton";
import { ApiRequestError } from "@/lib/api/client";
import { getNigeriaSandboxProgress } from "@/lib/api/identity-verification";
import { getProfileOverview, saveProfileBasics } from "@/lib/api/profile";
import type { OnboardingState } from "@/types/pages/onboarding";

import { residenceCountries } from "./countries";
import { IdentityStep, LivenessStep, NigeriaSandboxCompletion } from "./identity-steps";
import { InternationalIdentity } from "./international-identity";
import { OnboardingProgress } from "./onboarding-progress";
import styles from "./onboarding.module.css";

export function ProfileOnboarding() {
  const router = useRouter();
  const [state, setState] = useState<OnboardingState>({ status: "loading" });
  const [editing, setEditing] = useState(false);
  const [countryInput, setCountryInput] = useState<ProfileCountry | null>(null);
  const [reviewingIdentity, setReviewingIdentity] = useState(false);
  const [sandbox, setSandbox] = useState<NigeriaSandboxProgress | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const sectionHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const request = new AbortController();

    getProfileOverview(request.signal).then(
      (overview) => setState({ status: "ready", overview }),
      (cause: unknown) => {
        if (request.signal.aborted) return;

        if (cause instanceof ApiRequestError && (cause.status === 401 || cause.status === 403)) {
          router.replace("/sign-in");
          return;
        }

        setState({ status: "error", message: "Could not load your profile. Refresh to try again." });
      },
    );

    return () => request.abort();
  }, [router]);

  const overview = state.status === "ready" ? state.overview : null;
  const profile = overview?.profile;
  const selectedCountry = countryInput ?? profile?.country ?? "NG";
  const showIdentity = Boolean(profile && !editing);
  const nigeriaIdentity = showIdentity && profile?.country === "NG";
  const stage = reviewingIdentity ? "identity" : sandbox?.stage ?? "identity";
  const showLiveness = nigeriaIdentity && stage === "liveness";
  const sandboxComplete = nigeriaIdentity && stage === "complete";
  const currentStep = showIdentity ? (showLiveness || sandboxComplete ? 2 : 1) : 0;

  useEffect(() => {
    if (showIdentity) sectionHeading.current?.focus();
  }, [showIdentity, stage]);

  useEffect(() => {
    if (!nigeriaIdentity) return;

    const request = new AbortController();
    getNigeriaSandboxProgress(request.signal).then(
      (result) => { if (!request.signal.aborted) setSandbox(result); },
      () => { if (!request.signal.aborted) setSandbox(null); },
    );

    return () => request.abort();
  }, [nigeriaIdentity]);

  function updateSandboxStage(stage: NigeriaSandboxStage) {
    setSandbox((current) => current ? { ...current, stage } : current);
    setReviewingIdentity(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!overview || saving) return;

    const form = new FormData(event.currentTarget);
    const input = profileInputSchema.safeParse({
      country: form.get("country"),
      phoneNumber: form.get("phoneNumber"),
    });

    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check your profile details and try again.");
      return;
    }

    setError("");
    setSaving(true);

    try {
      const savedProfile = await saveProfileBasics(input.data);
      setState({ status: "ready", overview: { ...overview, profile: savedProfile } });
      setCountryInput(null);
      setSandbox(null);
      setReviewingIdentity(false);
      setEditing(false);
    } catch (cause) {
      if (cause instanceof ApiRequestError && (cause.status === 401 || cause.status === 403)) {
        router.replace("/sign-in");
        return;
      }
      setError(cause instanceof ApiRequestError ? cause.message : "Could not save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.screen}>
      <div className={styles.header}>
        <CustomerHeader current="/dashboard" tabs={false} actions={overview ? <CustomerActions account={overview.account} /> : <CustomerActionsSkeleton />} />
      </div>
      <main className={styles.main}>
        <div className={styles.titleBar}>
          <Link href="/dashboard" className={styles.mobileBack} aria-label="Back to dashboard">
            <Image src="/onboarding/mobile-back.svg" width={24} height={24} alt="" />
          </Link>
          <h1><span>Complete KYC</span><span>Profile Verification</span></h1>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Onboarding</span>
          </nav>
        </div>

        {state.status === "loading" && <>
          <LoadingStatus label="Loading your profile…" />
          <div className={styles.layout} aria-hidden="true">
            <div className={styles.sidebar}><Skeleton block height={700} radius={16} /></div>
            <div className={styles.workspace}>
              <div className={styles.toolbar}><Skeleton width={90} height={18} /><Skeleton width={90} height={18} /></div>
              <Skeleton block height={690} radius={20} />
            </div>
          </div>
        </>}
        {state.status === "error" && <p role="alert">{state.message}</p>}
        {overview && (
          <div className={styles.layout}>
            <OnboardingProgress current={currentStep} profileComplete={Boolean(profile)} combined={selectedCountry !== "NG"}
              completedIdentity={nigeriaIdentity && (sandbox?.stage === "liveness" || sandbox?.stage === "complete")}
              completedLiveness={sandboxComplete} />
            <div className={styles.workspace}>
              <div className={styles.toolbar}>
                <button type="button" disabled={!showIdentity} onClick={() => {
                  if (showLiveness) setReviewingIdentity(true);
                  else setEditing(true);
                }}>
                  <Image src="/onboarding/previous.svg" width={18} height={18} alt="" /> Previous
                </button>
                <Link href="/dashboard">Skip step <Image src="/onboarding/skip.svg" width={18} height={18} alt="" /></Link>
              </div>
              {showIdentity && !nigeriaIdentity && (
                <InternationalIdentity key={profile?.country} heading={sectionHeading} edit={() => setEditing(true)} />
              )}
              {nigeriaIdentity && stage === "identity" && (
                <IdentityStep heading={sectionHeading} sandbox={sandbox}
                  onComplete={updateSandboxStage} edit={() => setEditing(true)} />
              )}
              {showLiveness && (
                <LivenessStep heading={sectionHeading} sandboxAvailable={sandbox?.available === true}
                  back={() => setReviewingIdentity(true)} onComplete={updateSandboxStage} />
              )}
              {sandboxComplete && <NigeriaSandboxCompletion heading={sectionHeading} />}
              {!showIdentity && (
                <form className={styles.panel} method="post" onSubmit={submit} aria-labelledby="profile-title">
                  <div className={styles.content}>
                    <div className={styles.intro}>
                      <h2 id="profile-title">Profile Basics</h2>
                      <p>Choose your country of residence and enter your mobile number.</p>
                    </div>
                    <div className={styles.fields}>
                      <label>
                        <span><span className={styles.desktopCountry}>Country</span><span className={styles.mobileCountry}>Residence Country</span></span>
                        <span className={styles.select}>
                          <select name="country" value={selectedCountry} required aria-label="Residence country"
                            onChange={(event) => {
                              setCountryInput(profileCountrySchema.parse(event.target.value));
                              setError("");
                            }}>
                            {residenceCountries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                          </select>
                          <Image className={styles.desktopCountry} src="/onboarding/country.svg" width={24} height={24} alt="" />
                          <Image className={styles.mobileCountry} src="/onboarding/mobile-country.svg" width={24} height={24} alt="" />
                        </span>
                      </label>
                      <label className={styles.mobileField}>
                        <span>Mobile Phone Number</span>
                        <span className={styles.phone}>
                          {selectedCountry === "NG" && <span aria-hidden="true">+234</span>}
                          <input key={selectedCountry} name="phoneNumber" type="tel"
                            autoComplete={selectedCountry === "NG" ? "tel-national" : "tel"}
                            placeholder={selectedCountry === "NG" ? "803 456 7890" : "Mobile number with country code"}
                            defaultValue={profile?.country === selectedCountry
                              ? selectedCountry === "NG" ? profile.phoneNumber.replace(/^\+234/, "") : profile.phoneNumber
                              : ""}
                            aria-describedby={error ? "profile-error" : undefined} maxLength={32} required />
                        </span>
                      </label>
                      {error && <p id="profile-error" role="alert" className={styles.error}>{error}</p>}
                    </div>
                  </div>
                  <button className={styles.action} type="submit" disabled={saving}>{saving ? "Saving…" : "Continue"}</button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
