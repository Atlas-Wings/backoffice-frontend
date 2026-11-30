"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/auth/auth-ui";
import { api } from "@/lib/api";

type Pending = null | "one" | "all";

/** "Log out" and "Log out from all devices" (asks first: it ends every session). */
export function LogoutButtons() {
  const [pending, setPending] = useState<Pending>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  async function logout(kind: "one" | "all") {
    if (pending) return;
    setPending(kind);
    try {
      await api(kind === "all" ? "/auth/logout-all" : "/auth/logout", { method: "POST" });
    } catch {
      // Even if the call fails, leave: the server guards check again.
    }
    // Full page load on purpose: it drops every cached page of the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }

  if (confirmAll) {
    return (
      <div className="space-y-3">
        <Notice tone="danger">
          Log out from all devices? This ends every session, also on this device.
        </Notice>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="destructive" size="lg" className="w-full sm:w-auto" onClick={() => logout("all")} disabled={!!pending}>
            {pending === "all" ? "Logging out…" : "Yes, log out everywhere"}
          </Button>
          <Button variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => setConfirmAll(false)} disabled={!!pending}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button size="lg" className="w-full sm:w-auto" onClick={() => logout("one")} disabled={!!pending}>
        {pending === "one" ? "Logging out…" : "Log out"}
      </Button>
      <Button variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => setConfirmAll(true)} disabled={!!pending}>
        Log out from all devices
      </Button>
    </div>
  );
}
