import { Suspense } from "react";
import NotificationVisit from "@/components/NotificationVisit";
import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
import ChatUnreadProvider from '@/components/ChatUnreadProvider';
import AppVersionNotice from '@/components/AppVersionNotice';
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import { LanguageProvider } from "@/lib/i18n";

// metadataBase makes every relative OG/canonical URL absolute, which is what
// WhatsApp, LinkedIn and Google actually require. The title template gives
// child pages "Page — Kifurushi" for free; pages that never set their own
// (auth, dashboard) fall back to the default and are noindexed anyway.
export const metadata: Metadata = {
  metadataBase: new URL("https://www.kifurushiapp.com"),
  title: {
    default: "Kifurushi — Africa's peer-to-peer parcel network",
    template: "%s — Kifurushi",
  },
  description:
    "Send parcels between Africa and the diaspora with verified travellers who are already flying your route. ID checks, sealed handovers, one-time delivery codes — and 0% commission.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Kifurushi",
    locale: "en_GB",
    url: "/",
    title: "Kifurushi — send parcels home with verified travellers",
    description:
      "Send parcels with someone already travelling your route. Compare a courier quote with the traveller’s agreed fee. Free during launch.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kifurushi — send parcels home with verified travellers",
    description:
      "Send parcels with someone already travelling your route. Compare a courier quote with the traveller’s agreed fee. Free during launch.",
  },
};

// Who we are, machine-readable. SearchAction lets Google understand the site
// shape; Organization backs up the name and logo in results.
const ORG_JSONLD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Kifurushi",
  url: "https://www.kifurushiapp.com",
  logo: "https://www.kifurushiapp.com/icon.svg",
  email: "hello@kifurushiapp.com",
  description:
    "Peer-to-peer parcel network connecting senders and verified travellers between all 54 African countries and the diaspora.",
  sameAs: [],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/sora-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSONLD) }}
        />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-forest focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <LanguageProvider>
          <ChatUnreadProvider>
          <Suspense fallback={null}><NotificationVisit /></Suspense>
          <div className="kente-strip" />
          <Nav />
          <AppVersionNotice />
          <main id="main" className="min-h-[70vh]">{children}</main>
          <Footer />
          <WhatsAppButton />
        </ChatUnreadProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
