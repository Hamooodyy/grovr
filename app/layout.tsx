import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Instrument_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-instrument",
  display: "swap",
});

const DESCRIPTION = "Cook from what you already have. Pick up only what's missing.";

export const metadata: Metadata = {
  // Makes the preview image's address absolute, which LinkedIn and others require
  metadataBase: new URL("https://grovr.app"),
  title: "Grovr",
  description: DESCRIPTION,
  // The image itself comes from app/opengraph-image.tsx
  openGraph: {
    title: "Grovr",
    description: DESCRIPTION,
    url: "/",
    siteName: "Grovr",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Grovr",
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" className={`h-full ${instrumentSans.variable}`}>
        <body className="h-full">
          {children}
          <Analytics />
        </body>
      </html>
    </ClerkProvider>
  );
}
