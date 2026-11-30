"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth/auth-ui";
import { InvalidLink, NewPasswordForm } from "@/components/auth/new-password-form";
import { api } from "@/lib/api";

export function ResetPasswordForm({ token }: { token: string }) {
  const [invalid, setInvalid] = useState(!token);
  const router = useRouter();

  if (invalid) {
    return (
      <InvalidLink
        text="This link has expired or was already used. Ask for a new one."
        newLink={{ href: "/forgot-password", label: "Get a new link" }}
      />
    );
  }
  return (
    <div className="space-y-6">
      <AuthHeader title="Choose a new password" subtitle="You use it to log in to the back office." />
      <NewPasswordForm
        submitLabel="Save new password"
        pendingLabel="Saving…"
        onInvalid={() => setInvalid(true)}
        send={async (password) => {
          await api("/auth/reset-password", { method: "POST", body: { token, newPassword: password } });
          router.replace("/login?reset=done");
        }}
      />
    </div>
  );
}
