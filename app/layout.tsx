import type { Metadata } from "next";
import { InlineScript, ThemeSync } from "@/components/app/theme-sync";
import { FONT_VARIABLES } from "@/lib/fonts";
import { PhoneFallback } from "@/components/phone/phone-block";
import { PHONE_SCRIPT } from "@/lib/phone";
import { PREFS_SCRIPT } from "@/lib/preferences";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Atlas Wings", template: "%s · Atlas Wings" },
  description: "Atlas Wings back office",
  // Private back office: keep it out of search engines.
  robots: { index: false, follow: false },
};

// The look (theme, accent, shape, font, text size, density, motion) is set on
// <html> by an inline script in <head>, before paint, so nothing flashes (also
// on the login page). The layout stays static. suppressHydrationWarning: that
// script changes <html> before React.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${FONT_VARIABLES} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={PREFS_SCRIPT} />
        {/* Closed on phones (owner): the browser-side check for a phone that hides it (lib/phone.ts). */}
        <InlineScript html={PHONE_SCRIPT} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <ThemeSync />
        <PhoneFallback />
      </body>
    </html>
  );
}
