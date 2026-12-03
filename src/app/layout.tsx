import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { LocaleProvider } from "@/components/LocaleProvider";
import SiteShell from "@/components/SiteShell";
// SAP loads this component CSS in a late JS chunk on the live site.
import "../../public/captured/styles/2d8b0e7ff5c84878.css";
import "../../public/captured/styles/live/doc-97005306.css";
import "./globals.css";
import "./auth.css";
import "./account-live.css";

export const metadata: Metadata = {
  title: "SAP Software Solutions | Business Applications and Technology",
  description:
    "Explore market-leading software and technology from SAP. Become an intelligent, sustainable enterprise with cloud, platform, and sustainability solutions.",
  icons: {
    icon: "/assets/sap-logo-shape.svg",
    shortcut: "/assets/sap-logo-shape.svg",
    apple: "/assets/sap-logo-shape.svg",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Critical CSS in <head> so first paint isn't unstyled (no FOUC). */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html{background:#fff;color:#223548}" +
              "body{margin:0;background:#fff;color:#223548;" +
              'font-family:"72 Brand Variable","72",Arial,Helvetica,sans-serif}' +
              "img{max-width:100%;height:auto}" +
              ".captured-page{background:#fff}" +
              ".captured-page:empty{min-height:1px}",
          }}
        />
        {/* Preload the main font; @font-face uses font-display: swap. */}
        <link
          rel="preload"
          href="/assets/72-Brand-Variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Theme before paint: set data-theme on <html> before first render. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{document.documentElement.dataset.theme='light';}catch(e){}",
          }}
        />
      </head>
      <body className="appear">
        <LocaleProvider>
          <AuthProvider>
            <SiteShell>{children}</SiteShell>
          </AuthProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
