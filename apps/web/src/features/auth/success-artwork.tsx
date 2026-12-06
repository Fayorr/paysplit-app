import Image from "next/image";

import styles from "./welcome.module.css";

const angles = [0, 52.61, 105.22, 157.84, -149.55, -96.94, -44.33];

export function SuccessArtwork() {
  return (
    <div className={styles.art} aria-hidden="true">
      {angles.map((angle, index) => (
        <span className={styles.ray} key={angle} style={{ transform: `rotate(${angle}deg)` }}>
          <Image src={`/auth/welcome-ray-${index + 1}.svg`} width={248.295} height={176.584} alt="" />
        </span>
      ))}
      <div className={styles.badge}>
        <Image src="/auth/welcome-check.svg" width={79.9922} height={60.1521} alt="" />
      </div>
    </div>
  );
}
