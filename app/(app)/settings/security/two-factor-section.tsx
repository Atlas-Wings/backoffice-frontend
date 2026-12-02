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
import { COPY, ROW_BUTTON, TwoFactorStatus } from "./security-parts";

// Settings › Security › Two-factor login (design/security/SPEC.md §1). Same calls
// as before: /auth/2fa/setup, /confirm, /backup-codes ({password, code}), /disable.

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

export function TwoFactorSection({ enabled, required }: { enabled: boolean; required: boolean }) {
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
        <CodePanel
          action="disable"
          onCancel={idle}
          onCodes={(list) => setMode({ kind: "codes", list, fresh: false })}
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

  const busy = mode.kind === "setup" || (mode.kind === "code" && mode.action === "disable");
  return (
    <Section id="two-factor" title="Two-factor login" aside={<TwoFactorStatus on={enabled} />}>
      <Row label={COPY.twoFactor.label} help={enabled ? COPY.twoFactor.helpOn : COPY.twoFactor.helpOff} below={panel("twoFactor")}>
        {busy ? null : !enabled ? (
          <Button onClick={() => go({ kind: "setup" })} className={ROW_BUTTON}>
            <IconSecurity />
            {COPY.twoFactor.turnOn}
          </Button>
        ) : required ? (
          <LockNote text={COPY.twoFactor.required} />
        ) : (
          <Button variant="outline" onClick={() => go({ kind: "code", action: "disable" })} className={cn(ROW_BUTTON, "text-destructive hover:text-destructive")}>
            {COPY.twoFactor.turnOff}
          </Button>
        )}
      </Row>
      {enabled && (
        <Row label={COPY.backup.label} help={COPY.backup.help} below={panel("backup")}>
          {mode.kind === "code" && mode.action === "backup" ? null : (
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

const LABEL = "text-[12.5px] font-medium";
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
    <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[12.5px]">
      <li>
        <b className="block font-[550]">Install an authenticator app</b>
        <span className="text-[11.5px] text-muted-foreground">Google Authenticator, Microsoft Authenticator, 1Password…</span>
      </li>
      <li>
        <b className="block font-[550]">Scan this QR code with the app</b>
        <span className="text-[11.5px] text-muted-foreground">On this phone, tap “Open in app” or type the key.</span>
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
        {loadError ? <ErrorLine text={loadError} /> : <p className="text-[12.5px] text-muted-foreground" role="status">Preparing your key…</p>}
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
            className="size-[calc(102px*var(--aw-text-scale,1))] flex-none rounded-(--radius) border bg-white p-1 max-md:size-40"
          />
          <div className="flex min-w-0 flex-col items-start justify-center gap-1.5 max-md:items-center">
            <a href={info.otpauthUri} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 md:hidden">
              Open in app
            </a>
            <span className={LABEL}>Or type this key</span>
            <span className="max-w-[220px] rounded-(--radius-control) border border-dashed bg-card px-2.5 py-1.5 font-mono text-[13px] tracking-[0.04em] break-words select-all max-md:text-center">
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
      <p className="text-[12.5px] text-muted-foreground">Enter the 6-digit code your authenticator app shows.</p>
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
    <p className="text-[11.5px] text-muted-foreground">
      Step {n} of 2 · <span className="font-medium text-foreground">{title}</span>
    </p>
  );
}

/** Asks a current app code before new backup codes or turning two-factor off. */
function CodePanel({
  action,
  onCancel,
  onCodes,
  onDisabled,
  password,
  onWrongPassword,
}: {
  action: "backup" | "disable";
  onCancel: () => void;
  onCodes: (codes: string[]) => void;
  onDisabled: () => void;
  /** New backup codes: the password from the step before. */
  password?: string;
  /** New backup codes: the backend said the password is wrong. */
  onWrongPassword?: (text: string) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const off = action === "disable";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      if (off) {
        await api("/auth/2fa/disable", { method: "POST", body: { code } });
        onDisabled();
      } else {
        const answer = await api<{ backupCodes: string[] }>("/auth/2fa/backup-codes", { method: "POST", body: { code, password } });
        onCodes(answer.backupCodes);
      }
    } catch (err) {
      sending.current = false;
      setPending(false);
      setCode("");
      if (onWrongPassword && err instanceof ApiError && err.code === "invalid_password") {
        onWrongPassword("That password is not right.");
        return;
      }
      setError(twoFactorError(err));
    }
  }

  // Owner: full width; the text, the code and the buttons on the left.
  return (
    <form onSubmit={onSubmit} aria-busy={pending} className={PANEL}>
      <p className="text-[12.5px] text-muted-foreground">
        {off ? "Enter a code from your app to turn two-factor off." : "Enter a code from your app. Your old backup codes stop working."}
      </p>
      {error && <ErrorLine text={error} />}
      <OtpInput id={`${action}-code`} value={code} onChange={setCode} readOnly={pending} autoFocus invalid={Boolean(error)} />
      <div className={BUTTONS}>
        <Button
          type="submit"
          disabled={pending || code.length !== 6}
          className={cn(off && "bg-destructive text-white hover:bg-destructive/90")}
        >
          {pending ? "Checking…" : off ? COPY.twoFactor.turnOff : "Get new codes"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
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
        action="backup"
        password={password}
        onCancel={onCancel}
        onCodes={onCodes}
        onDisabled={() => {}}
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
      <p className="text-[12.5px] text-muted-foreground">Enter your password to make new backup codes. Your old codes stop working.</p>
      <div className="flex w-full max-w-[320px] flex-col gap-1.5 max-md:max-w-none">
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
          className="h-[34px] bg-background max-md:h-11"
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

/** The 10 backup codes, shown ONCE: copy, download, done. */
function CodesPanel({ codes, fresh, onDone }: { codes: string[]; fresh: boolean; onDone: () => void }) {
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
    <div className={PANEL}>
      <p role="status" className={NOTE_LINE}>
        <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
        {fresh ? "Two-factor is on." : "Your new backup codes are ready. The old ones no longer work."}
      </p>
      <p className="flex flex-col gap-0.5 text-[12.5px]">
        <b className="font-semibold">Save your backup codes</b>
        <span className="text-[11.5px] text-muted-foreground">If you lose your phone, each code lets you log in once. You will not see them again. Do not share them with anyone.</span>
      </p>
      {/* Owner: its natural width, 2 columns, on the left. */}
      <ul aria-label="Backup codes" className="grid w-fit grid-cols-2 gap-x-8 gap-y-1 self-start rounded-(--radius) border bg-card px-4 py-3">
        {codes.map((c) => (
          <li key={c} className="py-0.5 font-mono text-[13px] tracking-[0.04em] select-all">
            {c}
          </li>
        ))}
      </ul>
      <div className={BUTTONS}>
        <CopyButton text={text} label="Copy all" />
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <IconDownload />
          Download .txt
        </Button>
        <Button type="button" size="sm" onClick={onDone} className="ml-auto max-md:ml-0">
          Done
        </Button>
      </div>
    </div>
  );
}
