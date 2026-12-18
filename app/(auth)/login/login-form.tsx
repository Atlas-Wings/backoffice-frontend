"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthHeader, Field, Notice, TEXT_LINK } from "@/components/auth/auth-ui";
import { TwoFactorStep } from "@/components/auth/two-factor";
import { Turnstile, type TurnstileHandle } from "@/components/auth/turnstile";
import { api, ApiError, errorMessage } from "@/lib/api";
import { twoFactorStep, type LoginAnswer } from "@/lib/auth-types";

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
  // Password OK but the backend wants a 2FA code (or the 2FA set-up) first.
  const [step, setStep] = useState<"2fa_required" | "2fa_setup_required" | null>(null);
  const [restarted, setRestarted] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  // A ref, not only state: two fast taps must never send two logins.
  // Fields are readOnly (not disabled) while sending, so they keep the focus
  // and Enter works again right after an error.
  const sending = useRef(false);
  // The bot check (Cloudflare Turnstile): Log in waits for its token; a token works once.
  const [token, setToken] = useState<string | null>(null);
  const check = useRef<TurnstileHandle>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !token) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setEmail(String(form.get("email")).trim());
    setPending(true);
    setError(null);
    try {
      const answer = await api<LoginAnswer>("/auth/login", {
        method: "POST",
        body: { email: String(form.get("email")).trim(), password: String(form.get("password")), turnstileToken: token },
      });
      const nextStep = twoFactorStep(answer);
      if (nextStep) {
        sending.current = false;
        setPending(false);
        setStep(nextStep);
        return;
      }
      // Full page load so the server guards see the new session cookie.
      window.location.assign(next);
    } catch (err) {
      sending.current = false;
      setPending(false);
      // The token is used up either way: a fresh check for the next try (email and password stay).
      check.current?.reset();
      setError(
        err instanceof ApiError && err.code === "locked"
          ? lockedMessage(err)
          : err instanceof ApiError && err.code === "captcha_failed"
            ? "Please complete the check and try again."
            : errorMessage(err)
      );
    }
  }

  if (step) {
    return (
      <TwoFactorStep
        step={step}
        next={next}
        email={email}
        // Full page load so the server guards see the finished session.
        onDone={() => window.location.assign(next)}
        onRestart={() => {
          setStep(null);
          setRestarted(true);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AuthHeader title="Log in" subtitle="Use your work email and password." />
      <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
        {passwordReset && !error && (
          <Notice tone="success">Your password is changed. You can log in now.</Notice>
        )}
        {restarted && !error && (
          <Notice tone="danger">Your login took too long. Please log in again.</Notice>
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
            placeholder="Enter your password"
            required
            readOnly={pending}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending || !token}>
          {pending ? "Logging in…" : "Log in"}
        </Button>
        {/* Owner: the bot check under the button, the form's width. */}
        <div className="sa-check">
          <Turnstile ref={check} onToken={setToken} />
        </div>
      </form>
    </div>
  );
}
