"use client";

import { useEffect } from "react";
import { ServerErrorScreen } from "@/components/app/error-screens";
import { InlineScript } from "@/components/app/theme-sync";
import { FONT_VARIABLES } from "@/lib/fonts";
import { PREFS_SCRIPT } from "@/lib/preferences";
import "./globals.css";

/**
 * 500 when the root layout itself fails. It replaces the whole document, so it
 * brings its own <html>, styles and the look script (theme, accent, shape).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = typeof error === "object" && error && "digest" in error ? String(error.digest) : undefined;
  return (
    <html lang="en" className={`${FONT_VARIABLES} h-full antialiased`} suppressHydrationWarning>
      <head>
        <InlineScript html={PREFS_SCRIPT} />
      </head>
      <body className="min-h-full">
        <ServerErrorScreen retry={retry} reference={digest} />
      </body>
    </html>
  );
}
