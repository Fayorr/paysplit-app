import Image from "next/image";
import Link from "next/link";

export default function HomePage() {
  return (
    <div className="landing">
      <header className="site-header">
        <Link href="/" className="site-brand">
          <Image src="/auth/auth-mark.svg" alt="" width={30} height={30} />
          PaySplit
        </Link>
        <Link className="site-action" href="/sign-in">Sign in</Link>
      </header>

      <main className="landing-content">
        <h1>Manage your salary with PaySplit</h1>
        <p>Split your salary into Wallets and send money to Beneficiaries using rules you set.</p>
        <Link className="landing-action" href="/sign-up">Create an account</Link>
      </main>
    </div>
  );
}
