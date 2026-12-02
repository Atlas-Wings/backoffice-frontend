"use client";

import { useEffect, useState } from "react";
import { MaintenanceScreen, OfflineScreen, SessionEndedScreen, TooManyScreen } from "@/components/app/error-screens";
import { FATAL_EVENT, type Fatal } from "@/lib/fatal";

type Shown = Fatal & {
  /** Offline: a call failed (reload when back), or only the browser said "offline" (just close). */
  fromRequest?: boolean;
};

/**
 * In the app layout: shows the full-screen page when the API layer finds a
 * whole-app problem (lib/fatal.ts), or when the browser goes offline.
 */
export function ErrorGate() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const onFatal = (event: Event) => {
      const fatal = (event as CustomEvent<Fatal>).detail;
      event.preventDefault(); // "Shown": the API layer does not redirect.
      // A session that ended stays the answer; the others replace each other.
      setShown((now) => (now?.kind === "401" ? now : { ...fatal, fromRequest: true }));
    };
    const onOffline = () => setShown((now) => now ?? { kind: "offline" });
    window.addEventListener(FATAL_EVENT, onFatal);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener(FATAL_EVENT, onFatal);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (!shown) return null;
  switch (shown.kind) {
    case "401":
      return <SessionEndedScreen />;
    case "429":
      return <TooManyScreen key={shown.retryAfterSeconds} retryAfterSeconds={shown.retryAfterSeconds} />;
    case "maintenance":
      return <MaintenanceScreen backAt={shown.backAt} />;
    case "offline":
      return (
        <OfflineScreen
          // A call failed: load the page again. Only the browser was offline: just close.
          onBack={() => (shown.fromRequest ? window.location.reload() : setShown(null))}
        />
      );
  }
}
