"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeader, Field, Notice } from "@/components/auth/auth-ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth-types";

type SetupInfo = { secret: string; otpauthUri: string; qrCode: string };

/** "Too many tries. Try again in 15 minutes." from a 423 answer. */
function lockedText(err: ApiError): string {
  const seconds = Number(err.data?.retryAfterSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return "Too many wrong codes. Please wait and try again.";
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many wrong codes. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

function twoFactorError(err: unknown): string {
  return err instanceof ApiError && err.code === "locked" ? lockedText(err) : errorMessage(err);
}

/** 6-digit code from the authenticator app. Phones show the number pad and can fill it from SMS/app. */
function CodeField({
  id = "code",
  label = "6-digit code",
  value,
  onChange,
  readOnly,
  autoFocus = false,
}: {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  /** Only when the code is the whole step: on set-up it would scroll the phone past the QR code. */
  autoFocus?: boolean;
}) {
  return (
    <Field label={label} htmlFor={id}>
      <Input
        id={id}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        readOnly={readOnly}
        className="text-center font-mono text-lg tracking-[0.4em] md:text-lg"
        autoFocus={autoFocus}
      />
    </Field>
  );
}

/**
 * Login step 2 (2fa_required): the code from the app, or one backup code.
 * `onDone` gets the logged-in user.
 */
export function TwoFactorVerify({ onDone, onRestart }: { onDone: (user: CurrentUser) => void; onRestart: () => void }) {
  const [useBackup, setUseBackup] = useState(false);
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      const user = await api<CurrentUser>("/auth/2fa/verify", {
        method: "POST",
        body: useBackup ? { backupCode: backup.trim() } : { code },
      });
      onDone(user);
    } catch (err) {
      sending.current = false;
      setPending(false);
      // The half-done login is over (10 minutes, or a new login elsewhere): start again.
      if (err instanceof ApiError && ["unauthorized", "wrong_step", "two_factor_pending"].includes(err.code)) {
        onRestart();
        return;
      }
      setError(
        useBackup && err instanceof ApiError && err.code === "invalid_code"
          ? "That backup code is not right, or it was already used."
          : twoFactorError(err)
      );
      if (!useBackup) setCode("");
    }
  }

  return (
    <div className="space-y-6">
      <AuthHeader
        title="Two-factor check"
        subtitle={
          useBackup ? "Enter one of your backup codes. Each code works once." : "Open your authenticator app and enter the 6-digit code."
        }
      />
      <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
        {error && <Notice tone="danger">{error}</Notice>}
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
              className="font-mono"
            />
          </Field>
        ) : (
          <CodeField value={code} onChange={setCode} readOnly={pending} autoFocus />
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending || (!useBackup && code.length !== 6)}>
          {pending ? "Checking…" : "Continue"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="w-full"
          onClick={() => {
            setUseBackup((b) => !b);
            setError(null);
          }}
          disabled={pending}
        >
          {useBackup ? "Use the app code instead" : "Use a backup code"}
        </Button>
      </form>
    </div>
  );
}

/** "ABCD EFGH IJKL …": easier to type from a phone into another phone. */
function groupKey(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/**
 * Set up the authenticator app: QR code (or the key / an "open in app" link
 * on the same phone), then confirm with a code. Ends on the backup codes.
 * `onDone` gets the user when this finished a half-done login (else null).
 */
export function TwoFactorSetup({
  onDone,
  onRestart,
  intro,
}: {
  onDone: (user: CurrentUser | null) => void;
  onRestart?: () => void;
  intro: string;
}) {
  const [info, setInfo] = useState<SetupInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [codes, setCodes] = useState<{ list: string[]; user: CurrentUser | null } | null>(null);
  const started = useRef(false);

  async function start() {
    setLoadError(null);
    try {
      setInfo(await api<SetupInfo>("/auth/2fa/setup", { method: "POST" }));
    } catch (err) {
      if (onRestart && err instanceof ApiError && ["unauthorized", "two_factor_pending"].includes(err.code)) {
        onRestart();
        return;
      }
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

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const answer = await api<{ backupCodes: string[]; user: CurrentUser | null }>("/auth/2fa/confirm", {
        method: "POST",
        body: { code },
      });
      setCodes({ list: answer.backupCodes, user: answer.user });
    } catch (err) {
      setPending(false);
      setCode("");
      if (err instanceof ApiError && err.code === "setup_missing") {
        setInfo(null);
        started.current = false;
        void start();
      }
      setError(twoFactorError(err));
    }
  }

  if (codes) {
    return <BackupCodes codes={codes.list} onDone={() => onDone(codes.user)} />;
  }

  return (
    <div className="space-y-6">
      <AuthHeader title="Set up two-factor" subtitle={intro} />
      {loadError && (
        <div className="space-y-3">
          <Notice tone="danger">{loadError}</Notice>
          <Button variant="outline" size="lg" className="w-full" onClick={() => void start()}>
            Try again
          </Button>
        </div>
      )}
      {!info && !loadError && <p className="text-sm text-muted-foreground">Preparing your key…</p>}
      {info && (
        <>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
            <li>Scan this QR code with the app. On this phone, tap “Open in app” or type the key.</li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <div className="flex flex-col items-center gap-3 rounded-xl border p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: SVG from the backend */}
            <img src={info.qrCode} alt="QR code for your authenticator app" className="size-48 bg-white p-2" />
            <a href={info.otpauthUri} className="inline-flex h-11 items-center text-sm font-medium underline underline-offset-4 md:h-auto">
              Open in app
            </a>
            <div className="w-full space-y-1 text-center">
              <p className="text-xs text-muted-foreground">Or type this key:</p>
              <p className="font-mono text-sm break-all select-all">{groupKey(info.secret)}</p>
              <CopyButton text={info.secret} label="Copy key" />
            </div>
          </div>
          <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
            {error && <Notice tone="danger">{error}</Notice>}
            <CodeField value={code} onChange={setCode} readOnly={pending} />
            <Button type="submit" size="lg" className="w-full" disabled={pending || code.length !== 6}>
              {pending ? "Checking…" : "Turn on two-factor"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // No clipboard (old browser / not allowed): the text is selectable.
        }
      }}
    >
      {copied ? <Check aria-hidden data-icon="inline-start" /> : <Copy aria-hidden data-icon="inline-start" />}
      {copied ? "Copied" : label}
    </Button>
  );
}

/** The 10 backup codes, shown ONCE. The user must say they saved them. */
export function BackupCodes({ codes, onDone, doneLabel = "Continue" }: { codes: string[]; onDone: () => void; doneLabel?: string }) {
  const [saved, setSaved] = useState(false);
  const text = codes.join("\n");

  function download() {
    const blob = new Blob([`Atlas Wings backup codes\nEach code works once.\n\n${text}\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "atlas-wings-backup-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <AuthHeader
        title="Save your backup codes"
        subtitle="If you lose your phone, each code lets you log in once. You will not see them again."
      />
      <ul className="grid grid-cols-2 gap-2 rounded-xl border p-4 font-mono text-sm" aria-label="Backup codes">
        {codes.map((code) => (
          <li key={code} className="text-center select-all">
            {code}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-3">
        <CopyButton text={text} label="Copy all" />
        <Button type="button" variant="outline" size="lg" onClick={download}>
          <Download aria-hidden data-icon="inline-start" />
          Download
        </Button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          className="size-5 accent-primary"
        />
        I saved my backup codes in a safe place.
      </label>
      <Button size="lg" className="w-full" disabled={!saved} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
}

/** Login / accept-invite: the 2FA step the backend asked for. */
export function TwoFactorStep({
  step,
  onDone,
  onRestart,
}: {
  step: "2fa_required" | "2fa_setup_required";
  onDone: (user: CurrentUser | null) => void;
  onRestart: () => void;
}) {
  if (step === "2fa_required") return <TwoFactorVerify onDone={onDone} onRestart={onRestart} />;
  return (
    <TwoFactorSetup
      onDone={onDone}
      onRestart={onRestart}
      intro="Your account needs a code from an authenticator app at each login. It takes one minute."
    />
  );
}
