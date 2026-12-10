import type { CSSProperties } from "react";

import styles from "./skeleton.module.css";

/**
 * A placeholder shape shown while data streams in. Give it the size of the content it stands in for,
 * so nothing moves when the real content arrives.
 */
export function Skeleton({ width = "100%", height = 16, radius, block, tone, className, style }: {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  radius?: CSSProperties["borderRadius"];
  /** Renders as a block element instead of inline. */
  block?: boolean;
  /** "dark" for placeholders on dark backgrounds. */
  tone?: "dark";
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span aria-hidden="true" data-tone={tone}
      className={[styles.bone, block && styles.block, className].filter(Boolean).join(" ")}
      style={{ width, height, borderRadius: radius, ...style }} />
  );
}

/** Announces a loading region to screen readers without taking up space. */
export function LoadingStatus({ label }: { label: string }) {
  return <span className={styles.status} role="status">{label}</span>;
}
