"use client";

import Image from "next/image";
import { useState, type InputHTMLAttributes } from "react";

import styles from "./auth.module.css";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, ...props }: FieldProps) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input className={styles.input} {...props} />
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}

export function PasswordField({ label, hint, ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label htmlFor={props.id}>{label}</label>
      <div className={styles.passwordField}>
        <input className={styles.input} type={visible ? "text" : "password"} {...props} />
        <button
          className={styles.eye}
          aria-controls={props.id}
          aria-label={visible ? "Hide password" : "Show password"}
          type="button"
          onClick={() => setVisible(!visible)}
        >
          <Image src="/auth/eye.svg" width={24} height={24} alt="" />
        </button>
      </div>
      {hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}

export function CodeField() {
  const [code, setCode] = useState("");

  return (
    <label className={styles.codeField}>
      <span className={styles.screenReader}>Six-digit verification code</span>
      <input
        type="text"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        required
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
      />
      <span aria-hidden className={styles.codeBoxes}>
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} data-current={index === Math.min(code.length, 5)}>
            {code[index] ?? ""}
          </span>
        ))}
      </span>
    </label>
  );
}
