"use client";

import { useState } from "react";
import { IconMail } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/auth/auth-ui";
import { api, errorMessage } from "@/lib/api";

/**
 * The backend has no "change password" call: it changes through the same
 * emailed link as "Forgot password" (one hour, one use).
 */
export function PasswordResetButton({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (state === "sending") return;
    setState("sending");
    setError(null);
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email } });
      setState("sent");
    } catch (err) {
      setState("idle");
      setError(errorMessage(err));
    }
  }

  if (state === "sent") return <Notice tone="success">We sent a link to {email}. Check your inbox.</Notice>;

  return (
    <div className="space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="outline" size="lg" onClick={send} disabled={state === "sending"} className="max-sm:w-full">
        <IconMail />
        {state === "sending" ? "Sending…" : "Email me a link"}
      </Button>
    </div>
  );
}
