"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeader, Field, LINK_BUTTON, Notice } from "@/components/auth/auth-ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import { IconNoAccess } from "@/components/app/icons";
import { cn } from "@/lib/utils";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [email, setEmail] = useState("");
  // The Owner turned "Forgot password" off for this account (403): Send stays off until the email changes.
  const [blocked, setBlocked] = useState<string | null>(null);
  const sending = useRef(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const wanted = email.trim();
    setPending(true);
    setError(null);
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email: wanted } });
      setSent(true);
    } catch (err) {
      // 202 for every email, except (owner decision) 403 password_reset_disabled when the
      // Owner turned "Forgot password" off for that account. Other errors are real failures.
      if (err instanceof ApiError && err.code === "password_reset_disabled") setBlocked(wanted);
      else setError(errorMessage(err));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  const isBlocked = blocked !== null && blocked === email.trim();
  const back = (
    <Link data-aw-control href="/login" className={cn(buttonVariants({ variant: "outline" }), LINK_BUTTON)}>
      Back to log in
    </Link>
  );

  return (
    <div className="space-y-6">
      <AuthHeader title="Forgot password?" subtitle="We email you a link to choose a new password." />
      {sent ? (
        <div className="space-y-4">
          <Notice tone="success">If this email exists, we sent a link. Check your inbox.</Notice>
          {back}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={isBlocked || undefined}
              aria-describedby={isBlocked ? "reset-blocked" : undefined}
            />
          </Field>
          {isBlocked && (
            <div
              id="reset-blocked"
              role="alert"
              className="flex items-start gap-2.5 rounded-(--radius) border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm"
            >
              <IconNoAccess className="mt-0.5 size-4 shrink-0 text-destructive" />
              <p>
                <b className="font-semibold text-destructive">This account can&apos;t reset its password by email.</b>
                <br />
                Please ask the Owner.
              </p>
            </div>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={pending || isBlocked}>
            {pending ? "Sending…" : "Send link"}
          </Button>
          {back}
        </form>
      )}
    </div>
  );
}
