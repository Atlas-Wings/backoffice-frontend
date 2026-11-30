"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthHeader, Field, Notice, TEXT_LINK } from "@/components/auth/auth-ui";
import { api, ApiError, errorMessage } from "@/lib/api";

/** "Too many failed attempts. Try again in 15 minutes." */
function lockedMessage(err: ApiError): string {
  const seconds = Number(err.data?.retryAfterSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return err.message;
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many failed attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

export function LoginForm({ next, passwordReset }: { next: string; passwordReset: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A ref, not only state: two fast taps must never send two logins.
  // Fields are readOnly (not disabled) while sending, so they keep the focus
  // and Enter works again right after an error.
  const sending = useRef(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await api("/auth/login", {
        method: "POST",
        body: { email: String(form.get("email")).trim(), password: String(form.get("password")) },
      });
      // Full page load so the server guards see the new session cookie.
      window.location.assign(next);
    } catch (err) {
      sending.current = false;
      setPending(false);
      setError(err instanceof ApiError && err.code === "locked" ? lockedMessage(err) : errorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <AuthHeader title="Log in" subtitle="Use your work email and password." />
      <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
        {passwordReset && !error && (
          <Notice tone="success">Your password is changed. You can log in now.</Notice>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@atlaswings.ma"
            required
            readOnly={pending}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          aside={
            <Link href="/forgot-password" className={TEXT_LINK}>
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            readOnly={pending}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </div>
  );
}
