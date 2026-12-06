import "@fontsource-variable/dm-sans";
import "@fontsource-variable/inter";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "PaySplit",
  description: "Organise your salary into Wallets and Beneficiaries.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG">
      <body>{children}</body>
    </html>
  );
}
