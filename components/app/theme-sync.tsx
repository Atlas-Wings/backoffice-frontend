"use client";

import { useEffect } from "react";
import { applyPrefs, normalizePrefs, PREFS_CHANNEL } from "@/lib/preferences";

/** Inline script that runs once while the HTML is parsed (before paint). On the client it is inert text. */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Theme "System": follow the phone/computer when it switches between light and
 * dark. Another tab saved new preferences: apply them here at once (the login
 * page has no provider, so this listens too).
 */
export function ThemeSync() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      const html = document.documentElement;
      if ((html.getAttribute("data-theme-choice") ?? "system") !== "system") return;
      html.classList.toggle("dark", media.matches);
      html.style.colorScheme = media.matches ? "dark" : "light";
    };
    media.addEventListener("change", follow);

    const channel = "BroadcastChannel" in window ? new BroadcastChannel(PREFS_CHANNEL) : null;
    if (channel) channel.onmessage = (event) => applyPrefs(normalizePrefs(event.data));

    return () => {
      media.removeEventListener("change", follow);
      channel?.close();
    };
  }, []);
  return null;
}
