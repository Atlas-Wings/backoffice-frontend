"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconCopy, IconDanger, IconDownload, IconSuccess } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeader, Field, Notice, TEXT_LINK } from "@/components/auth/auth-ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth-types";
import { cn } from "@/lib/utils";
import { CodeLocked, lockSeconds } from "./code-locked";
import { OtpBoxes } from "./otp-boxes";

type SetupInfo = { secret: string; otpauthUri: string; qrCode: string };

/** 5 wrong codes in a row = 15 minutes (backend, users v4 §4). */
const MAX_TRIES = 5;
/** Where the login form keeps the email for the setup screen's "Logged in as …". */
export const SETUP_EMAIL_KEY = "aw-setup-email";
/** The half-done login is over (10 minutes, or a new login elsewhere). */
const restartCodes = ["unauthorized", "wrong_step", "two_factor_pending"];

/** attemptsLeft from a wrong code (backend 5b4ee5c), or null. */
function triesLeft(err: ApiError): number | null {
  const n = Number(err.data?.attemptsLeft);
  return err.data?.attemptsLeft != null && Number.isFinite(n) ? n : null;
}

function InlineError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-destructive">
      <IconDanger className="mt-0.5 size-3.5 shrink-0" />
      {children}
    </p>
  );
}

/**
 * Login step 2 (2fa_required): the code from the app (XS boxes), or one backup
 * code. The 4th wrong code warns "1 try left"; the 5th shows the lock screen.
 */
export function TwoFactorVerify({ onDone, onRestart }: { onDone: (user: CurrentUser) => void; onRestart: () => void }) {
  const [useBackup, setUseBackup] = useState(false);
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const [locked, setLocked] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  async function send(value: string) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      const user = await api<CurrentUser>("/auth/2fa/verify", { method: "POST", body: useBackup ? { backupCode: value.trim() } : { code: value } });
      onDone(user);
    } catch (err) {
      sending.current = false;
      setPending(false);
      if (err instanceof ApiError && restartCodes.includes(err.code)) return onRestart();
      if (err instanceof ApiError && err.code === "locked") return setLocked(lockSeconds(err.data));
      if (err instanceof ApiError && err.code === "invalid_code") {
        // Wrong codes and wrong backup codes count together (5 = a 15-minute wait). The backend
        // says how many tries are left (attemptsLeft); an older one does not, so count here too.
        const n = wrong + 1;
        setWrong(n);
        const left = triesLeft(err) ?? MAX_TRIES - n;
        setError(
          left === 1
            ? "Wrong code. 1 try left before a 15-minute wait."
            : useBackup
              ? "That backup code is not right, or it was already used."
              : "Wrong code. Check the app and try again."
        );
      } else setError(errorMessage(err));
      if (!useBackup) setCode("");
    }
  }

  if (locked !== null) return <CodeLocked seconds={locked} />;

  return (
    <div className="space-y-6">
      <AuthHeader
        title="Two-factor check"
        subtitle={useBackup ? "Enter one of your backup codes. Each code works once." : "Enter the 6-digit code from your authenticator app."}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(useBackup ? backup : code);
        }}
        className="space-y-4"
        aria-busy={pending}
      >
        {useBackup ? (
          <Field label="Backup code" htmlFor="backup">
            <Input
              id="backup"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="abcd-efgh"
              required
              value={backup}
              onChange={(e) => setBackup(e.target.value)}
              readOnly={pending}
              aria-invalid={Boolean(error) || undefined}
              className="font-mono"
            />
          </Field>
        ) : (
          <div className="space-y-2">
            <label htmlFor="code" className="block text-sm font-medium">
              6-digit code
            </label>
            <OtpBoxes
              id="code"
              value={code}
              onChange={(v) => {
                // The error stays until the next try (the "1 try left" warning must stay seen).
                setCode(v);
                // All 6 digits: check at once (no extra tap).
                if (v.length === 6) void send(v);
              }}
              invalid={Boolean(error)}
              readOnly={pending}
              autoFocus
              describedBy={error ? "code-error" : undefined}
            />
          </div>
        )}
        {error && <InlineError id="code-error">{error}</InlineError>}
        <Button type="submit" size="lg" className="w-full" disabled={pending || (!useBackup && code.length !== 6) || (useBackup && !backup.trim())}>
          {pending ? "Checking…" : "Continue"}
        </Button>
        <button
          type="button"
          className={cn(TEXT_LINK, "mx-auto block text-sm")}
          onClick={() => {
            setUseBackup((b) => !b);
            setError(null);
          }}
          disabled={pending}
        >
          {useBackup ? "Use the app code instead" : "Use a backup code"}
        </button>
      </form>
    </div>
  );
}

/** "ABCD EFGH IJKL …": easier to type from a phone into another phone. */
function groupKey(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

function CopyButton({ text, label, small }: { text: string; label: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <Button
      type="button"
      variant="outline"
      size={small ? "sm" : "lg"}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          // No clipboard (old browser / not allowed): the text is selectable.
          () => undefined
        )
      }
    >
      {copied ? <IconSuccess /> : <IconCopy />}
      {copied ? "Copied" : label}
    </Button>
  );
}

function downloadCodes(codes: string[]) {
  const blob = new Blob([`Atlas Wings backup codes\nEach code works once.\n\n${codes.join("\n")}\n`], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "atlas-wings-backup-codes.txt";
  link.click();
  URL.revokeObjectURL(url);
}

const STEPS = ["Scan", "Enter the code", "Save your backup codes"];

/**
 * The forced setup (users v4 §2): the Owner turned two-factor on, so the next
 * login shows only this, full screen. 3 steps: scan, code, backup codes. Log
 * out is the only way to leave. Used at /setup-two-factor.
 */
export function ForcedSetup({ next }: { next: string }) {
  const [step, setStep] = useState(0);
  const [info, setInfo] = useState<SetupInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  // From the login form (the half-done login can't ask the server who this is).
  const email = useSyncExternalStore(
    () => () => undefined,
    () => window.sessionStorage.getItem(SETUP_EMAIL_KEY),
    () => null
  );
  const started = useRef(false);

  // Full page load on purpose: the session cookie changes (login / log out).
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const toLogin = () => window.location.assign(`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`);

  async function start() {
    setLoadError(null);
    try {
      setInfo(await api<SetupInfo>("/auth/2fa/setup", { method: "POST" }));
    } catch (err) {
      // No half-done login here (it ended, or it is the code step): log in again.
      if (err instanceof ApiError && [...restartCodes, "already_enabled"].includes(err.code)) return toLogin();
      setLoadError(errorMessage(err));
    }
  }

  useEffect(() => {
    // Once: a second call would make a new key and break the first QR code.
    if (started.current) return;
    started.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirm() {
    if (pending || code.length !== 6) return;
    setPending(true);
    setError(null);
    try {
      const answer = await api<{ backupCodes: string[]; user: CurrentUser | null }>("/auth/2fa/confirm", { method: "POST", body: { code } });
      setCodes(answer.backupCodes);
      setStep(2);
    } catch (err) {
      // A wrong code stays in the red boxes (typing a digit starts a new one).
      if (!(err instanceof ApiError && err.code === "invalid_code")) setCode("");
      if (err instanceof ApiError && restartCodes.includes(err.code)) return toLogin();
      if (err instanceof ApiError && err.code === "locked") return setLocked(lockSeconds(err.data));
      if (err instanceof ApiError && err.code === "setup_missing") {
        // The key timed out: a new one, back to the QR code.
        started.current = false;
        setInfo(null);
        setStep(0);
        void start();
        setError("That took too long. Scan the new QR code, then enter the code.");
      } else if (err instanceof ApiError && err.code === "invalid_code") {
        setError(triesLeft(err) === 1 ? "Wrong code. 1 try left before a 15-minute wait." : "Wrong code. Check the app and try again.");
      } else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function logOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    window.sessionStorage.removeItem(SETUP_EMAIL_KEY);
    // Full page load on purpose: the session cookie changes (login / log out).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }

  if (locked !== null) return <CodeLocked seconds={locked} />;

  const footer = (
    <p className="text-center text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">
      {email ? <>Logged in as {email}</> : "Logged in"} ·{" "}
      <button type="button" onClick={() => void logOut()} className={cn(TEXT_LINK, "text-foreground")}>
        Log out
      </button>
    </p>
  );

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1.5" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={cn("h-[calc(var(--aw-px)*3)] rounded-full", i <= step ? "bg-foreground" : "bg-border")} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Step {step + 1} of 3 · <span className="font-medium text-foreground">{STEPS[step]}</span>
        </p>
      </div>

      {step === 0 && (
        <>
          <AuthHeader title="Set up two-factor" subtitle="The Owner turned on two-factor for your account. Set it up to continue." />
          {error && <Notice tone="danger">{error}</Notice>}
          <ol className="list-decimal space-y-2.5 pl-5 text-sm">
            <li>
              <span className="font-medium">Install an authenticator app</span>
              <span className="block text-xs text-muted-foreground">Google Authenticator, Microsoft Authenticator, 1Password…</span>
            </li>
            <li>
              <span className="font-medium">Scan this QR code with the app</span>
              <span className="block text-xs text-muted-foreground">On this phone, tap “Open in app” or type the key.</span>
            </li>
          </ol>
          {loadError ? (
            <div className="space-y-3">
              <Notice tone="danger" inline>
                {loadError}
              </Notice>
              <Button variant="outline" size="lg" className="w-full" onClick={() => void start()}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5 rounded-xl border p-4">
              {info ? (
                // eslint-disable-next-line @next/next/no-img-element -- a data: SVG from the backend
                <img src={info.qrCode} alt="QR code for your authenticator app" className="size-40 rounded-md border bg-white p-1.5" />
              ) : (
                <span className="size-40 animate-pulse rounded-md bg-muted motion-reduce:animate-none" aria-label="Preparing your key" />
              )}
              {info && (
                <a href={info.otpauthUri} className={cn(TEXT_LINK, "inline-flex h-11 items-center text-sm font-medium md:hidden")}>
                  Open in app
                </a>
              )}
              <p className="text-xs text-muted-foreground">Or type this key</p>
              <p className="max-w-[calc(var(--aw-px)*300)] text-center font-mono text-sm leading-relaxed select-all">{info ? groupKey(info.secret) : "···· ···· ···· ····"}</p>
              {info && <CopyButton text={info.secret} label="Copy key" small />}
            </div>
          )}
          <Button size="lg" className="w-full" disabled={!info} onClick={() => setStep(1)}>
            Next
          </Button>
        </>
      )}

      {step === 1 && (
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
          aria-busy={pending}
        >
          <AuthHeader title="Enter the code" subtitle="Type the 6-digit code your authenticator app shows." />
          <div className="space-y-2">
            <label htmlFor="setup-code" className="block text-sm font-medium">
              6-digit code
            </label>
            <OtpBoxes
              id="setup-code"
              value={code}
              onChange={(v) => {
                setCode(v);
              }}
              invalid={Boolean(error)}
              readOnly={pending}
              autoFocus
              describedBy={error ? "setup-code-error" : undefined}
            />
            {error && <InlineError id="setup-code-error">{error}</InlineError>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="lg" disabled={pending} onClick={() => (setStep(0), setError(null))}>
              Back
            </Button>
            <Button type="submit" size="lg" className="flex-1" disabled={pending || code.length !== 6}>
              {pending ? "Checking…" : "Turn on two-factor"}
            </Button>
          </div>
        </form>
      )}

      {step === 2 && codes && (
        <>
          <AuthHeader title="Save your backup codes" subtitle="If you lose your phone, each code lets you log in once. You will not see them again." />
          <p className="flex items-center gap-2 text-sm font-medium">
            <IconSuccess className="size-4 text-[var(--sa-accent,var(--primary))]" />
            Two-factor is on.
          </p>
          {/* Backup codes block (users v4 §2a): full width, tint only (no border), the same as Settings › Security. */}
          <div className="w-full space-y-3.5 rounded-[calc(var(--radius)*1.1)] bg-muted/70 p-4 max-md:p-3.5">
            <ul className="grid w-fit max-w-full grid-cols-[repeat(2,max-content)] gap-x-7 gap-y-2 font-mono text-[calc(var(--aw-px)*13)] tracking-[0.04em]" aria-label="Backup codes">
              {codes.map((c) => (
                <li key={c} className="select-all">
                  {c}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={codes.join("\n")} label="Copy all" small />
              <Button type="button" variant="outline" size="sm" onClick={() => downloadCodes(codes)}>
                <IconDownload />
                Download .txt
              </Button>
            </div>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-primary" />
            I saved my backup codes in a safe place.
          </label>
          <Button
            size="lg"
            className="w-full"
            disabled={!saved}
            onClick={() => {
              window.sessionStorage.removeItem(SETUP_EMAIL_KEY);
              window.location.assign(next);
            }}
          >
            Go to the back office
          </Button>
        </>
      )}

      {footer}
    </div>
  );
}

/** Login / accept-invite: the 2FA step the backend asked for. The setup has its own page. */
export function TwoFactorStep({
  step,
  next = "/",
  email,
  onDone,
  onRestart,
}: {
  step: "2fa_required" | "2fa_setup_required";
  next?: string;
  /** Shown on the setup screen ("Logged in as …"). */
  email?: string | null;
  onDone: (user: CurrentUser | null) => void;
  onRestart: () => void;
}) {
  useEffect(() => {
    if (step !== "2fa_setup_required") return;
    if (email) window.sessionStorage.setItem(SETUP_EMAIL_KEY, email);
    // Full page load on purpose: the session cookie changes (login / log out).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/setup-two-factor${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`);
  }, [step, next, email]);
  if (step === "2fa_required") return <TwoFactorVerify onDone={onDone} onRestart={onRestart} />;
  return <p className="text-sm text-muted-foreground">Opening the two-factor setup…</p>;
}
