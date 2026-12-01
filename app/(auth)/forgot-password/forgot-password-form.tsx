"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeader, Field, LINK_BUTTON, Notice } from "@/components/auth/auth-ui";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await api("/auth/forgot-password", {
        method: "POST",
        body: { email: String(form.get("email")).trim() },
      });
      setSent(true);
    } catch (err) {
      // The backend always answers 202, so an error here is a real failure
      // (network, server down, rate limit). Never say if the email exists.
      setError(errorMessage(err));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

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
            />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Sending…" : "Send link"}
          </Button>
          {back}
        </form>
      )}
    </div>
  );
}
