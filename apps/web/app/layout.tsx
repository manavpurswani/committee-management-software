import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { Footer } from "@/components/footer";
import { SmoothScroll } from "@/components/smooth-scroll";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

// Display face for headings and the big delegation names on the floor (SIL OFL 1.1).
const display = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Dais",
  description:
    "Free, open-source software for running a Model UN conference in real time: committees, speakers lists, motions, voting, quorum and resolutions, for the secretariat, chairs and delegates.",
};

// Lets search engines and AI assistants read what Dais is without signing in.
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Dais",
  description:
    "Free, open-source software for running a Model UN conference in real time, for the secretariat, chairs and delegates. English and Spanish.",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any (web browser)",
  url: siteUrl,
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  license: "https://opensource.org/licenses/MIT",
  codeRepository: "https://github.com/manavpurswani/committee-management-software",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${display.variable} antialiased flex min-h-screen flex-col`}
      >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
        <SmoothScroll />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <div className="flex-1">{children}</div>
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
