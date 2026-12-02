"use client";

import { useState } from "react";
import { IconDanger, IconMail, IconSuccess } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { NOTE_LINE, Row } from "../general/parts";
import { COPY, ROW_BUTTON } from "./security-parts";

/**
 * Password row. The backend has no "change password" call: it changes through
 * the same emailed link as "Forgot password" (one hour, one use).
 */
export function PasswordRow({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (state !== "idle") return;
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

  return (
    <Row
      label={COPY.password.label}
      help={COPY.password.help}
      below={
        state === "sent" ? (
          <p role="status" className={NOTE_LINE}>
            <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
            <span className="min-w-0 [overflow-wrap:anywhere]">We sent a link to {email}. Check your inbox.</span>
          </p>
        ) : error ? (
          <p role="alert" className={cn(NOTE_LINE, "text-destructive")}>
            <IconDanger />
            <span className="min-w-0">{error}</span>
          </p>
        ) : null
      }
    >
      <Button variant="outline" onClick={send} disabled={state !== "idle"} className={ROW_BUTTON}>
        <IconMail />
        {state === "sending" ? "Sending…" : state === "sent" ? "Link sent" : COPY.password.button}
      </Button>
    </Row>
  );
}
