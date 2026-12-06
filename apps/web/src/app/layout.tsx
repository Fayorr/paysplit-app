import "@fontsource-variable/dm-sans";
import "@fontsource-variable/inter";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

const title = "PaySplit";
const description = "Organise your salary into Wallets and Beneficiaries.";
const sharingImage = {
  url: "/landing/hero-social.jpg",
  width: 1200,
  height: 752,
  type: "image/jpeg",
  alt: "PaySplit desktop hero with the salary partition dashboard on a laptop.",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://paysplit-app-sand.vercel.app"),
  title,
  description,
  icons: {
    icon: { url: "/landing/brand.svg", type: "image/svg+xml", sizes: "any" },
  },
  openGraph: {
    type: "website",
    title,
    description,
    siteName: title,
    images: [sharingImage],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [sharingImage],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG">
      <body>{children}</body>
    </html>
  );
}
