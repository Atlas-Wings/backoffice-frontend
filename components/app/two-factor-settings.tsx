"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Notice } from "@/components/auth/auth-ui";
import { BackupCodes, TwoFactorSetup } from "@/components/auth/two-factor";
import { api, ApiError, errorMessage } from "@/lib/api";

type Mode = { kind: "idle" } | { kind: "setup" } | { kind: "code"; action: "backup" | "disable" } | { kind: "codes"; list: string[] };

/** Account page: 2FA status, turn on, new backup codes, turn off (if not required). */
export function TwoFactorSettings({ enabled, required }: { enabled: boolean; required: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [note, setNote] = useState<string | null>(null);

  const done = (text: string | null) => {
    setMode({ kind: "idle" });
    setNote(text);
    router.refresh();
  };

  if (mode.kind === "setup") {
    return (
      <section className="rounded-xl border p-4">
        <TwoFactorSetup intro="You will need a code from the app at each login." onDone={() => done("Two-factor is on.")} />
        {/* Also after the codes showed: then 2FA is on, so refresh the status. */}
        <Button variant="ghost" size="lg" className="mt-3 w-full" onClick={() => done(null)}>
          Cancel
        </Button>
      </section>
    );
  }
  if (mode.kind === "codes") {
    return (
      <section className="rounded-xl border p-4">
        <BackupCodes codes={mode.list} doneLabel="Done" onDone={() => done("Your new backup codes are ready. The old ones no longer work.")} />
      </section>
    );
  }

  return (
    <section aria-labelledby="twofa-title" className="space-y-4 rounded-xl border p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-muted-foreground [&_svg]:size-5">{enabled ? <ShieldCheck aria-hidden /> : <ShieldOff aria-hidden />}</span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="twofa-title" className="flex flex-wrap items-center gap-2 font-semibold">
            Two-factor login
            <Badge variant={enabled ? "secondary" : "outline"}>{enabled ? "On" : "Off"}</Badge>
            {required && <Badge variant="outline">Required by the owner</Badge>}
          </h2>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? "At each login you enter a code from your authenticator app."
              : "Add a code from an authenticator app to each login. It protects your account if your password leaks."}
          </p>
        </div>
      </div>
      {note && <Notice tone="success">{note}</Notice>}
      {mode.kind === "code" ? (
        <CodeConfirm
          action={mode.action}
          onCancel={() => setMode({ kind: "idle" })}
          onCodes={(list) => setMode({ kind: "codes", list })}
          onDisabled={() => done("Two-factor is off.")}
        />
      ) : enabled ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="outline" size="lg" onClick={() => { setNote(null); setMode({ kind: "code", action: "backup" }); }}>
            New backup codes
          </Button>
          {!required && (
            <Button variant="destructive" size="lg" onClick={() => { setNote(null); setMode({ kind: "code", action: "disable" }); }}>
              Turn off
            </Button>
          )}
        </div>
      ) : (
        <Button size="lg" className="max-sm:w-full" onClick={() => { setNote(null); setMode({ kind: "setup" }); }}>
          Turn on
        </Button>
      )}
    </section>
  );
}

/** Ask a current app code before new backup codes or turning 2FA off. */
function CodeConfirm({
  action,
  onCancel,
  onCodes,
  onDisabled,
}: {
  action: "backup" | "disable";
  onCancel: () => void;
  onCodes: (codes: string[]) => void;
  onDisabled: () => void;
}) {
  const [code, setCode] = useState("");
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
      if (action === "backup") {
        const answer = await api<{ backupCodes: string[] }>("/auth/2fa/backup-codes", { method: "POST", body: { code } });
        onCodes(answer.backupCodes);
      } else {
        await api("/auth/2fa/disable", { method: "POST", body: { code } });
        onDisabled();
      }
    } catch (err) {
      sending.current = false;
      setPending(false);
      setCode("");
      setError(err instanceof ApiError && err.code === "locked" ? "Too many wrong codes. Please wait and try again." : errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
      <p className="text-sm">
        {action === "backup"
          ? "Enter a code from your app. Your old backup codes stop working."
          : "Enter a code from your app to turn two-factor off."}
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="6-digit code" htmlFor="confirm-code">
        <Input
          id="confirm-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          readOnly={pending}
          className="text-center font-mono text-lg tracking-[0.4em] md:text-lg"
        />
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" size="lg" variant={action === "disable" ? "destructive" : "default"} disabled={pending || code.length !== 6}>
          {pending ? "Checking…" : action === "backup" ? "Get new codes" : "Turn off"}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
