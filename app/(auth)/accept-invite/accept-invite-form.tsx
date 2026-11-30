"use client";

import { useState } from "react";
import { AuthHeader, Notice } from "@/components/auth/auth-ui";
import { InvalidLink, NewPasswordForm } from "@/components/auth/new-password-form";
import { api } from "@/lib/api";
import { homePath, type CurrentUser } from "@/lib/auth-types";

export type InviteCheck =
  | { kind: "invalid" }
  | { kind: "error" }
  | { kind: "ready"; email: string; displayName: string | null };

export function AcceptInviteForm({ token, check }: { token: string; check: InviteCheck }) {
  const [invalid, setInvalid] = useState(false);

  if (invalid || check.kind === "invalid") {
    return <InvalidLink text="This invite has expired or was already used. Ask the person who invited you for a new one." />;
  }
  if (check.kind === "error") {
    return (
      <div className="space-y-6">
        <AuthHeader title="Can't check this link right now" />
        <Notice tone="danger">Please try again in a moment.</Notice>
      </div>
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
          const user = await api<CurrentUser | undefined>("/auth/accept-invite", {
            method: "POST",
            body: { token, password },
          });
          // Full page load so the server guards see the new session cookie.
          window.location.assign(homePath(user?.role ?? ""));
        }}
      />
    </div>
  );
}
