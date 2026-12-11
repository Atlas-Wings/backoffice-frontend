"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { IconCopy, IconDanger, IconDownload, IconRefresh, IconSecurity, IconSuccess } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/auth/password-input";
import { api, ApiError, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LockNote, NOTE_LINE, PANEL, Row, Section } from "../general/parts";
import { OtpInput } from "./otp-input";
import { COPY, ROW_BUTTON, TwoFactorStatus, twoFactorHelp } from "./security-parts";

// Settings › Security › Two-factor login (design/users/v4/SPEC.md §3, option B).
// Only the Owner turns two-factor on or off: the Owner has full control of their own
// (/auth/2fa/setup, /confirm, /disable {password, code}); other users see the status
// with a lock. Everyone with two-factor on can make new backup codes ({password, code}).

type SetupInfo = { secret: string; otpauthUri: string; qrCode: string };
type Mode =
  | { kind: "idle" }
  | { kind: "setup" }
  | { kind: "code"; action: "backup" | "disable" }
  | { kind: "codes"; list: string[]; fresh: boolean };

/** A 423 answer: "Too many wrong codes. Try again in 15 minutes." */
function twoFactorError(err: unknown): string {
  if (!(err instanceof ApiError) || err.code !== "locked") return errorMessage(err);
  const seconds = Number(err.data?.retryAfterSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return "Too many wrong codes. Please wait and try again.";
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many wrong codes. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/** "ABCD EFGH IJKL …": easier to type from a phone into another phone. */
const groupKey = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

export function TwoFactorSection({ enabled, owner }: { enabled: boolean; owner: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [note, setNote] = useState<string | null>(null);
  const go = (next: Mode) => {
    setNote(null);
    setMode(next);
  };
  const idle = () => setMode({ kind: "idle" });

  const panel = (where: "twoFactor" | "backup") => {
    if (mode.kind === "setup" && where === "twoFactor") {
      return (
        <SetupPanel
          onCancel={idle}
          onCodes={(list) => {
            setMode({ kind: "codes", list, fresh: true });
            router.refresh(); // Now on: the status and the rows follow.
          }}
        />
      );
    }
    if (mode.kind === "code" && mode.action === "backup" && where === "backup") {
      return <BackupPanel onCancel={idle} onCodes={(list) => setMode({ kind: "codes", list, fresh: false })} />;
    }
    if (mode.kind === "code" && mode.action === "disable" && where === "twoFactor") {
      return (
        <DisablePanel
          onCancel={idle}
          onDisabled={() => {
            idle();
            setNote("Two-factor is off.");
            router.refresh();
          }}
        />
      );
    }
    if (mode.kind === "codes" && mode.fresh === (where === "twoFactor")) {
      return <CodesPanel codes={mode.list} fresh={mode.fresh} onDone={idle} />;
    }
    if (where === "twoFactor" && note) {
      return (
        <p role="status" className={NOTE_LINE}>
          <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
          {note}
        </p>
      );
    }
    return null;
  };

  // While a panel or the new codes show, the row's own button hides (shot 23).
  const busy = mode.kind === "setup" || mode.kind === "codes" || (mode.kind === "code" && mode.action === "disable");
  return (
    <Section id="two-factor" title="Two-factor login" aside={<TwoFactorStatus on={enabled} />}>
      <Row label={COPY.twoFactor.label} help={twoFactorHelp(enabled, owner)} below={panel("twoFactor")}>
        {!owner ? (
          <LockNote text={enabled ? COPY.twoFactor.lockOn : COPY.twoFactor.lockOff} />
        ) : busy ? null : !enabled ? (
          <Button onClick={() => go({ kind: "setup" })} className={ROW_BUTTON}>
            <IconSecurity />
            {COPY.twoFactor.turnOn}
          </Button>
        ) : (
          <Button variant="outline" onClick={() => go({ kind: "code", action: "disable" })} className={cn(ROW_BUTTON, "text-destructive hover:text-destructive")}>
            {COPY.twoFactor.turnOff}
          </Button>
        )}
      </Row>
      {enabled && (
        <Row label={COPY.backup.label} help={COPY.backup.help} below={panel("backup")}>
          {(mode.kind === "code" && mode.action === "backup") || mode.kind === "codes" ? null : (
            <Button variant="outline" onClick={() => go({ kind: "code", action: "backup" })} className={ROW_BUTTON}>
              <IconRefresh />
              {COPY.backup.button}
            </Button>
          )}
        </Row>
      )}
    </Section>
  );
}

// ---------- panels ----------

function ErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className={cn(NOTE_LINE, "text-destructive")}>
      <IconDanger />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

const LABEL = "text-[calc(var(--aw-px)*12.5)] font-medium";
/** Panel buttons: side by side; on phones each takes its share of the line. */
const BUTTONS = "flex flex-wrap items-center gap-2 max-md:[&>*]:flex-1";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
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
      {copied ? <IconSuccess /> : <IconCopy />}
      {copied ? "Copied" : label}
    </Button>
  );
}

/** Turn on: steps, QR (or the key / "Open in app" on a phone), then a code. Ends on the backup codes. */
function SetupPanel({ onCancel, onCodes }: { onCancel: () => void; onCodes: (codes: string[]) => void }) {
  const [info, setInfo] = useState<SetupInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [step, setStep] = useState<"scan" | "code">("scan");
  const started = useRef(false);

  async function start() {
    setLoadError(null);
    try {
      setInfo(await api<SetupInfo>("/auth/2fa/setup", { method: "POST" }));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }

  useEffect(() => {
    // Once: a second call would make a new key and break the first QR code.
    if (started.current) return;
    started.current = true;
    void start();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const answer = await api<{ backupCodes: string[] }>("/auth/2fa/confirm", { method: "POST", body: { code } });
      onCodes(answer.backupCodes);
    } catch (err) {
      setPending(false);
      setCode("");
      if (err instanceof ApiError && err.code === "setup_missing") {
        setStep("scan");
        setInfo(null);
        started.current = false;
        void start();
      }
      setError(twoFactorError(err));
    }
  }

  const steps = (
    <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[calc(var(--aw-px)*12.5)]">
      <li>
        <b className="block font-[550]">Install an authenticator app</b>
        <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Google Authenticator, Microsoft Authenticator, 1Password…</span>
      </li>
      <li>
        <b className="block font-[550]">Scan this QR code with the app</b>
        <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">On this phone, tap “Open in app” or type the key.</span>
      </li>
      <li>
        <b className="block font-[550]">Enter the 6-digit code the app shows</b>
      </li>
    </ol>
  );

  if (loadError || !info) {
    return (
      <div className={PANEL}>
        <StepTitle n={1} title="Scan" />
        {steps}
        {loadError ? <ErrorLine text={loadError} /> : <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground" role="status">Preparing your key…</p>}
        <div className={BUTTONS}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          {loadError && (
            <Button variant="outline" onClick={() => void start()}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Owner: 2 steps. 1 "Scan": the 3 lines, the QR (as tall as the lines) and the
  // key beside it. 2 "Enter the code". Phones: stacked.
  if (step === "scan") {
    return (
      <div className={PANEL}>
        <StepTitle n={1} title="Scan" />
        <div className="flex items-start gap-5 max-md:flex-col max-md:items-center">
          <div className="min-w-0 max-md:self-stretch">{steps}</div>
          {/* As tall as the 3 lines (they grow with Text size); phones: bigger, alone on its line. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: SVG from the backend */}
          <img
            src={info.qrCode}
            alt="QR code for your authenticator app"
            className="size-[calc(calc(var(--aw-px)*102)*var(--aw-text-scale,1))] flex-none rounded-(--radius) border bg-white p-1 max-md:size-40"
          />
          <div className="flex min-w-0 flex-col items-start justify-center gap-1.5 max-md:items-center">
            <a href={info.otpauthUri} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 md:hidden">
              Open in app
            </a>
            <span className={LABEL}>Or type this key</span>
            <span className="max-w-[calc(var(--aw-px)*220)] rounded-(--radius-control) border border-dashed bg-card px-2.5 py-1.5 font-mono text-[calc(var(--aw-px)*13)] tracking-[0.04em] break-words select-all max-md:text-center">
              {groupKey(info.secret)}
            </span>
            <CopyButton text={info.secret} label="Copy key" />
          </div>
        </div>
        <div className={BUTTONS}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => setStep("code")}>Next</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} aria-busy={pending} className={PANEL}>
      <StepTitle n={2} title="Enter the code" />
      <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">Enter the 6-digit code your authenticator app shows.</p>
      <OtpInput id="setup-code" value={code} onChange={setCode} readOnly={pending} autoFocus invalid={Boolean(error)} />
      {error && <ErrorLine text={error} />}
      <div className={BUTTONS}>
        <Button type="button" variant="ghost" onClick={() => { setError(null); setCode(""); setStep("scan"); }} disabled={pending}>
          Back
        </Button>
        <Button type="submit" disabled={pending || code.length !== 6}>
          <IconSecurity />
          {pending ? "Checking…" : "Turn on two-factor"}
        </Button>
      </div>
    </form>
  );
}

/** "Step 1 of 2 · Scan": small and muted, above the panel's content. */
function StepTitle({ n, title }: { n: 1 | 2; title: string }) {
  return (
    <p className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">
      Step {n} of 2 · <span className="font-medium text-foreground">{title}</span>
    </p>
  );
}

/** New backup codes, step 2: a current app code (the password came in step 1). */
function CodePanel({
  onCancel,
  onCodes,
  password,
  onWrongPassword,
}: {
  onCancel: () => void;
  onCodes: (codes: string[]) => void;
  /** The password from the step before. */
  password: string;
  /** The backend said the password is wrong. */
  onWrongPassword: (text: string) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      const answer = await api<{ backupCodes: string[] }>("/auth/2fa/backup-codes", { method: "POST", body: { code, password } });
      onCodes(answer.backupCodes);
    } catch (err) {
      sending.current = false;
      setPending(false);
      setCode("");
      if (err instanceof ApiError && err.code === "invalid_password") {
        onWrongPassword("That password is not right.");
        return;
      }
      setError(twoFactorError(err));
    }
  }

  // Owner: full width; the text, the code and the buttons on the left.
  return (
    <form onSubmit={onSubmit} aria-busy={pending} className={PANEL}>
      <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
        Enter a code from your app. Your old backup codes stop working.
      </p>
      {error && <ErrorLine text={error} />}
      <OtpInput id="backup-code" value={code} onChange={setCode} readOnly={pending} autoFocus invalid={Boolean(error)} />
      <div className={BUTTONS}>
        <Button type="submit" disabled={pending || code.length !== 6}>
          {pending ? "Checking…" : "Get new codes"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * The Owner turns their own two-factor off: password + a code from the app in one
 * panel, full width, fields at their normal width on the left (shots 25–26). A wrong password (403) or code (401) gives one line.
 */
function DisablePanel({ onCancel, onDisabled }: { onCancel: () => void; onDisabled: () => void }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !password || code.length !== 6) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      await api("/auth/2fa/disable", { method: "POST", body: { password, code } });
      onDisabled();
    } catch (err) {
      sending.current = false;
      setPending(false);
      setCode("");
      const wrong = err instanceof ApiError && (err.code === "invalid_password" || err.code === "invalid_code");
      setError(wrong ? "Wrong password or code. Try again." : twoFactorError(err));
    }
  }

  return (
    <form onSubmit={onSubmit} aria-busy={pending} className={PANEL}>
      <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">To turn off two-factor, enter your password and a code from your app.</p>
      <div className="flex w-full max-w-[calc(var(--aw-px)*320)] flex-col gap-1.5 max-md:max-w-none">
        <label htmlFor="disable-password" className={LABEL}>
          Password
        </label>
        <PasswordInput
          id="disable-password"
          placeholder="Your password"
          autoComplete="current-password"
          autoFocus
          required
          readOnly={pending}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          className="h-[calc(var(--aw-px)*34)] bg-background max-md:h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <OtpInput id="disable-code" value={code} onChange={setCode} readOnly={pending} invalid={Boolean(error)} />
        {error && <ErrorLine text={error} />}
      </div>
      <div className={BUTTONS}>
        <Button type="submit" disabled={pending || !password || code.length !== 6} className="bg-destructive text-white hover:bg-destructive/90">
          {pending ? "Checking…" : "Turn off two-factor"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * New backup codes: the password first (owner), then a code from the app. Both go
 * in one call: {password, code}. A wrong password (403 invalid_password) comes back
 * to the password step.
 */
function BackupPanel({ onCancel, onCodes }: { onCancel: () => void; onCodes: (codes: string[]) => void }) {
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"password" | "code">("password");
  const [error, setError] = useState<string | null>(null);

  if (step === "code") {
    return (
      <CodePanel
        password={password}
        onCancel={onCancel}
        onCodes={onCodes}
        onWrongPassword={(text) => {
          setPassword("");
          setError(text);
          setStep("password");
        }}
      />
    );
  }
  return (
    <form
      className={PANEL}
      onSubmit={(e) => {
        e.preventDefault();
        if (!password) return;
        setError(null);
        setStep("code");
      }}
    >
      <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">Enter your password to make new backup codes. Your old codes stop working.</p>
      <div className="flex w-full max-w-[calc(var(--aw-px)*320)] flex-col gap-1.5 max-md:max-w-none">
        <label htmlFor="backup-password" className={LABEL}>
          Your password
        </label>
        <PasswordInput
          id="backup-password"
          placeholder="Your password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          className="h-[calc(var(--aw-px)*34)] bg-background max-md:h-11"
        />
        {error && <ErrorLine text={error} />}
      </div>
      <div className={BUTTONS}>
        <Button type="submit" disabled={!password}>
          Confirm
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * The 10 backup codes, shown ONCE (v4 shots 13, 23): a full-width tinted block; the
 * grid keeps its natural width on the left; Copy · Download; then "I saved…" and Done.
 */
function CodesPanel({ codes, fresh, onDone }: { codes: string[]; fresh: boolean; onDone: () => void }) {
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
    <div className={cn(PANEL, "items-start gap-3 max-md:p-3.5")}>
      <p role="status" className={NOTE_LINE}>
        <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
        {fresh ? "Two-factor is on." : "Your new backup codes are ready. The old ones no longer work."}
      </p>
      <p className="flex flex-col gap-0.5 text-[calc(var(--aw-px)*13)]">
        <b className="font-semibold">Save your backup codes</b>
        <span className="text-xs text-muted-foreground">If you lose your phone, each code lets you log in once. You will not see them again.</span>
      </p>
      {/* Its natural width, 2 columns, on the left. */}
      <ul
        aria-label="Backup codes"
        className="grid w-max max-w-full grid-cols-[repeat(2,max-content)] gap-x-7 gap-y-1.5 rounded-(--radius) border bg-background px-4 py-3 dark:bg-card"
      >
        {codes.map((c) => (
          <li key={c} className="py-px font-mono text-[calc(var(--aw-px)*13)] tracking-[0.04em] select-all">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:h-10 max-md:[&>*]:flex-1">
        <CopyButton text={text} label="Copy all" />
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <IconDownload />
          Download .txt
        </Button>
      </div>
      <div className="flex items-center justify-between gap-3 self-stretch border-t pt-2.5 max-md:flex-col max-md:items-stretch">
        <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-[calc(var(--aw-px)*13)] max-md:min-h-11">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-[calc(var(--aw-px)*18)] accent-primary" />
          I saved my backup codes in a safe place.
        </label>
        <Button type="button" onClick={onDone} disabled={!saved} className="max-md:h-11">
          Done
        </Button>
      </div>
    </div>
  );
}
