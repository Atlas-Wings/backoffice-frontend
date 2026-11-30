"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthHeader, Field, LINK_BUTTON, Notice } from "@/components/auth/auth-ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth-types";
import { cn } from "@/lib/utils";

export function ResetPasswordForm({ token }: { token: string }) {
  const [invalid, setInvalid] = useState(!token);
  if (invalid) return <InvalidLink />;
  return <PasswordForm token={token} onInvalid={() => setInvalid(true)} />;
}

function PasswordForm({ token, onInvalid }: { token: string; onInvalid: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const router = useRouter();

  // Only a quick hint: the backend is the judge (it answers weak_password).
  const tooShort = password.length < PASSWORD_MIN_LENGTH;
  const mismatch = confirm !== password;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (tooShort || mismatch || sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    setReasons([]);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, newPassword: password } });
      router.replace("/login?reset=done");
    } catch (err) {
      sending.current = false;
      setPending(false);
      if (err instanceof ApiError && err.code === "invalid_or_expired_token") {
        onInvalid();
      } else if (err instanceof ApiError && err.code === "weak_password") {
        const list = Array.isArray(err.data?.reasons) ? err.data.reasons.map(String) : [];
        setError("This password is too weak.");
        setReasons(list);
      } else {
        setError(errorMessage(err));
      }
    }
  }

  return (
    <div className="space-y-6">
      <AuthHeader title="Choose a new password" subtitle="You use it to log in to the back office." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate aria-busy={pending}>
        {error && (
          <Notice tone="danger">
            {error}
            {reasons.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
          </Notice>
        )}
        <Field
          label="New password"
          htmlFor="password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          error={touched && tooShort ? `Use at least ${PASSWORD_MIN_LENGTH} characters.` : undefined}
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={touched && tooShort}
            aria-describedby="password-note"
            disabled={pending}
          />
        </Field>
        <Field
          label="Repeat the new password"
          htmlFor="confirm"
          error={touched && mismatch ? "The passwords are not the same." : undefined}
        >
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={touched && mismatch}
            aria-describedby={touched && mismatch ? "confirm-note" : undefined}
            disabled={pending}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </div>
  );
}

function InvalidLink() {
  return (
    <div className="space-y-6">
      <AuthHeader title="This link does not work" />
      <Notice tone="danger">This link has expired or was already used. Ask for a new one.</Notice>
      <div className="space-y-3">
        <Link href="/forgot-password" className={cn(buttonVariants(), LINK_BUTTON)}>
          Get a new link
        </Link>
        <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), LINK_BUTTON)}>
          Back to log in
        </Link>
      </div>
    </div>
  );
}
