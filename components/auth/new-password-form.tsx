"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthHeader, Field, LINK_BUTTON, Notice } from "@/components/auth/auth-ui";
import { ApiError, errorMessage } from "@/lib/api";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth-types";
import { weakPasswordReasons } from "@/lib/password";
import { cn } from "@/lib/utils";

/**
 * "New password" + "Repeat" form, used by the reset and the accept-invite
 * pages. `send` calls the backend; on invalid_or_expired_token the page shows
 * its "link does not work" state, and weak_password shows the backend's reasons.
 */
export function NewPasswordForm({
  email,
  submitLabel,
  pendingLabel,
  send,
  onInvalid,
}: {
  /** The account's email, so password managers save the right one. */
  email?: string;
  submitLabel: string;
  pendingLabel: string;
  send: (password: string) => Promise<void>;
  onInvalid: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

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
      await send(password);
      // Success: the page moves on; keep the button busy until it does.
    } catch (err) {
      sending.current = false;
      setPending(false);
      if (err instanceof ApiError && err.code === "invalid_or_expired_token") {
        onInvalid();
      } else if (err instanceof ApiError && err.code === "weak_password") {
        // The link still works after a 422: the user just tries another password.
        setError("Please choose another password.");
        setReasons(weakPasswordReasons(err.data));
      } else {
        setError(errorMessage(err));
      }
    }
  }

  return (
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
      {email && <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />}
      <Field
        label="New password"
        htmlFor="password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={touched && tooShort ? `Use at least ${PASSWORD_MIN_LENGTH} characters.` : undefined}
      >
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="Enter a new password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={touched && tooShort}
          aria-describedby="password-note"
          readOnly={pending}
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
          placeholder="Enter it again"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={touched && mismatch}
          aria-describedby={touched && mismatch ? "confirm-note" : undefined}
          readOnly={pending}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

/** "This link does not work" with the ways out. */
export function InvalidLink({ text, newLink }: { text: string; newLink?: { href: string; label: string } }) {
  return (
    <div className="space-y-6">
      <AuthHeader title="This link does not work" />
      <Notice tone="danger" inline>
        {text}
      </Notice>
      <div className="space-y-3">
        {newLink && (
          <Link data-aw-control href={newLink.href} className={cn(buttonVariants(), LINK_BUTTON)}>
            {newLink.label}
          </Link>
        )}
        <Link data-aw-control href="/login" className={cn(buttonVariants({ variant: "outline" }), LINK_BUTTON)}>
          Back to log in
        </Link>
      </div>
    </div>
  );
}
