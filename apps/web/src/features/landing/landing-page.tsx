import "@fontsource-variable/arimo";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import Image from "next/image";
import Link from "next/link";

import styles from "./landing.module.css";

const mobileStores = [
  { name: "App Store", icon: "app-store.svg", width: 23.5848, height: 28.0001 },
  { name: "Google play", icon: "google-play.svg", width: 21.6354, height: 24 },
] as const;

function LandingHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="PaySplit home">
        <Image src="/landing/brand.svg" alt="" width={30} height={30} />
        Paysplit
      </Link>
      <nav className={styles.navigation} aria-label="Main">
        <a href="#">About PaySplit</a>
        <a href="#">Blog</a>
        <a href="#">Contact</a>
      </nav>
      <div className={styles.accountLinks}>
        <Link className={styles.login} href="/sign-in">
          Login <Image src="/landing/login-arrow.svg" alt="" width={16} height={16} />
        </Link>
        <Link className={styles.getStarted} href="/sign-up">
          Get Started <Image src="/landing/start-arrow.svg" alt="" width={16} height={16} />
        </Link>
      </div>
    </header>
  );
}

function DashboardMockup() {
  return (
    <div className={styles.artwork} aria-hidden="true">
      <div className={styles.mockup}>
        <div className={styles.macbook}>
          <Image src="/landing/macbook.png" alt="" fill preload sizes="(max-width: 800px) 115vw, 70vw" />
        </div>
        <div className={styles.screen}>
          <Image src="/landing/dashboard-screen.png" alt="" fill preload sizes="(max-width: 800px) 75vw, 46vw" />
        </div>
        <div className={styles.platform}>
          <Image src="/landing/platform.png" alt="" fill sizes="(max-width: 800px) 180vw, 111vw" />
        </div>
      </div>
      <div className={styles.shade} />
    </div>
  );
}

export function LandingPage() {
  return (
    <div className={styles.landing}>
      <div className={styles.scene}>
        <LandingHeader />
        <main className={styles.hero} aria-labelledby="landing-title">
          <div className={styles.intro}>
            <h1 id="landing-title">We automate salary partitions that ignite financial clarity.</h1>
            <div className={styles.stores}>
              {mobileStores.map(({ name, icon, width, height }) => (
                <a className={styles.store} key={name} href="#" aria-label={`${name} availability`}>
                  <span className={styles.storeIcon}>
                    <Image src={`/landing/${icon}`} width={width} height={height} alt="" />
                  </span>
                  <span className={styles.storeText}><small>Download on the</small><strong>{name}</strong></span>
                </a>
              ))}
            </div>
          </div>
          <DashboardMockup />
        </main>
      </div>
    </div>
  );
}
