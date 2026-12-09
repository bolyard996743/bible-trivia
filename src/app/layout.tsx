import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { AccountSync } from "@/components/AccountSync";
import { RegisterSW } from "@/components/RegisterSW";
import { Shell } from "@/components/Shell";
import { WebAnalytics } from "@/components/WebAnalytics";
import { PRODUCTION_ORIGIN, siteOrigin } from "@/lib/site-url";
import { THEME_BOOT } from "@/lib/theme";
import "./globals.css";

// Link-preview crawlers fetch only absolute image URLs. The picture is the
// approved logo alone; apps draw the title and description beside it.
const shareImage = {
  url: `${PRODUCTION_ORIGIN}/og/noble-bereans.png`,
  width: 1200,
  height: 630,
  alt: "Noble Bereans",
  type: "image/png",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: "Noble Bereans",
  description: "Noble Bereans teaches from Scripture and waits until you know the answer.",
  applicationName: "Noble Bereans",
  openGraph: {
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    images: [shareImage],
  },
  appleWebApp: {
    capable: true,
    title: "Noble Bereans",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#1a7a42",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <Script id="fums-queue" strategy="beforeInteractive">
          {`window.fumsData=window.fumsData||[];window.fums=window.fums||function(){window.fumsData.push(arguments);};`}
        </Script>
        <Script src="https://pkg.api.bible/fumsV3.min.js" strategy="afterInteractive" />
        <RegisterSW />
        <AccountSync />
        <Shell>{children}</Shell>
        <WebAnalytics />
      </body>
    </html>
  );
}
