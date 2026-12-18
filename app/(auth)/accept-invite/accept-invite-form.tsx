"use client";

import { useState } from "react";
import { AuthHeader, Notice } from "@/components/auth/auth-ui";
import { InvalidLink, NewPasswordForm } from "@/components/auth/new-password-form";
import { TwoFactorStep } from "@/components/auth/two-factor";
import { api } from "@/lib/api";
import { homePath, twoFactorStep, type LoginAnswer } from "@/lib/auth-types";

export type InviteCheck =
  | { kind: "invalid" }
  | { kind: "error" }
  | { kind: "ready"; email: string; displayName: string | null };

export function AcceptInviteForm({ token, check }: { token: string; check: InviteCheck }) {
  const [invalid, setInvalid] = useState(false);
  // Accepted, but the account needs 2FA (required by the owner): set it up now.
  const [step, setStep] = useState<"2fa_required" | "2fa_setup_required" | null>(null);

  if (invalid || check.kind === "invalid") {
    return <InvalidLink text="This invite has expired or was already used. Ask the person who invited you for a new one." />;
  }
  if (check.kind === "error") {
    return (
      <div className="space-y-6">
        <AuthHeader title="Can't check this link right now" />
        <Notice tone="danger" inline>
          Please try again in a moment.
        </Notice>
      </div>
    );
  }

  if (step) {
    return (
      <TwoFactorStep
        step={step}
        email={check.kind === "ready" ? check.email : null}
        onDone={(user) => window.location.assign(homePath(user?.role ?? ""))}
        // The invite is used now: the person logs in with the new password.
        // Full page load on purpose: it drops the half-done login state.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        onRestart={() => window.location.assign("/login")}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AuthHeader
        title={check.displayName ? `Welcome, ${check.displayName}` : "Welcome"}
        subtitle={`Choose a password for ${check.email}. You use it to log in to the back office.`}
      />
      <NewPasswordForm
        email={check.email}
        submitLabel="Save and log in"
        pendingLabel="Saving…"
        onInvalid={() => setInvalid(true)}
        send={async (password) => {
          // The backend logs the new user in (session cookie) when it accepts.
          const answer = await api<LoginAnswer | undefined>("/auth/accept-invite", {
            method: "POST",
            body: { token, password },
          });
          const nextStep = twoFactorStep(answer);
          if (nextStep) {
            setStep(nextStep);
            return;
          }
          // Full page load so the server guards see the new session cookie.
          window.location.assign(homePath(answer && "role" in answer ? answer.role : ""));
        }}
      />
    </div>
  );
}
