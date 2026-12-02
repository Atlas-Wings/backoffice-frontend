"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import * as Isx from "iconsax-react";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { IconDanger, IconDevices, IconSuccess } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { dayAndTime, fullDay } from "@/components/app/users/cells";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { NOTE_LINE, Row, Section } from "../general/parts";
import { COPY, ROW_BUTTON } from "./security-parts";

// Settings › Security › Sessions: where you are signed in (GET /api/me/sessions),
// sign out one (DELETE /api/me/sessions/{id}), or every other one
// (POST /api/me/sessions/sign-out-others).

export type MySession = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;
const PhoneIcon = Isx.Mobile as IconsaxIcon;
const ComputerIcon = Isx.Monitor as IconsaxIcon;
const SignOutIcon = Isx.LogoutCurve as IconsaxIcon;

const SMALL = "text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground";

const isPhone = (ua: string | null) => Boolean(ua && /iPhone|iPad|Android|Mobile/i.test(ua));

/** "Edge on Windows", "Safari on iPhone"… from the browser's own text. */
export function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS/.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "A browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return os ? `${browser} on ${os}` : browser;
}

/** Used within the last 5 minutes. */
const activeNow = (iso: string) => Date.now() - new Date(iso).getTime() < 5 * 60_000;

function ThisDevice() {
  return (
    <span className="inline-flex h-[18px] shrink-0 items-center rounded-[min(var(--radius-control),5px)] bg-primary-soft px-1.5 text-[length:calc(10.5px*var(--aw-text-scale))] font-medium text-primary">
      This device
    </span>
  );
}

function Device({ s }: { s: MySession }) {
  const name = deviceName(s.userAgent);
  return (
    <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
      <Truncate text={name} className="min-w-0" />
      {s.current && <ThisDevice />}
    </span>
  );
}

/** "Today 08:12", "Yesterday 18:20", "28 Nov 2026 19:03" (Casablanca). */
function when(iso: string): string {
  const { day, time } = dayAndTime(iso);
  return `${day === "Today" || day === "Yesterday" ? day : fullDay(iso)} ${time}`;
}

const DOT = <span aria-hidden className="px-1">·</span>;

/** Line 2: IP · Last used (or "Active now") · Signed in. Wraps cleanly on phones. */
function Details({ s }: { s: MySession }) {
  return (
    <span className={cn(SMALL, "flex flex-wrap items-center gap-y-0.5")}>
      <span className="tabular-nums">{s.ip ?? "Unknown IP"}</span>
      {DOT}
      {activeNow(s.lastSeenAt) ? (
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <IconSuccess className="size-3 text-emerald-600 dark:text-emerald-400" />
          Active now
        </span>
      ) : (
        <span className="whitespace-nowrap">Last used {when(s.lastSeenAt)}</span>
      )}
      {DOT}
      <span className="whitespace-nowrap">Signed in {when(s.createdAt)}</span>
    </span>
  );
}

/** How many bones while the list loads (most people have 1–3 sessions). */
const SKELETON_ROWS = 2;

/** The section frame: the row with "Log out everywhere else", the table under it. */
export function SessionsFrame({ action, table }: { action: ReactNode; table: ReactNode }) {
  return (
    <Section id="sessions" title="Sessions">
      <Row label={COPY.sessions.label} help={COPY.sessions.help} below={table}>
        {action}
      </Row>
    </Section>
  );
}

export function SessionsSection() {
  const [sessions, setSessions] = useState<MySession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  // Bumped after a sign-out: the effect asks for the list again.
  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);
  useEffect(() => {
    let alive = true;
    api<MySession[]>("/me/sessions").then(
      (list) => {
        if (!alive) return;
        setError(null);
        setSessions(list);
      },
      (err) => {
        if (!alive) return;
        setSessions([]);
        setError(errorMessage(err));
      }
    );
    return () => {
      alive = false;
    };
  }, [version]);

  async function signOut(s: MySession) {
    setBusyId(s.id);
    setNote(null);
    try {
      await api(`/me/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" });
      setNote(`${deviceName(s.userAgent)} is signed out.`);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusyId(null);
    load();
  }

  const others = (sessions ?? []).filter((s) => !s.current);

  return (
    <>
      <SessionsFrame
        action={
          <Button variant="outline" onClick={() => setConfirm(true)} disabled={!sessions || others.length === 0} className={ROW_BUTTON}>
            <IconDevices />
            {COPY.sessions.button}
          </Button>
        }
        table={
          <div className="flex flex-col gap-2.5">
            {note && (
              <p role="status" className={NOTE_LINE}>
                <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
                {note}
              </p>
            )}
            <SessionsTable sessions={sessions} message={error} busyId={busyId} onSignOut={signOut} onRetry={load} />
          </div>
        }
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Log out everywhere else?"
        description={
          others.length === 1
            ? "This ends your session on 1 other device. You stay logged in here."
            : `This ends your session on ${others.length} other devices. You stay logged in here.`
        }
        confirmLabel={COPY.sessions.button}
        pendingLabel="Logging out…"
        destructive
        onConfirm={async () => {
          // One call; it says how many it signed out (0 is fine).
          const { signedOut } = await api<{ signedOut: number }>("/me/sessions/sign-out-others", { method: "POST" });
          setNote(signedOut === 1 ? "1 other device is signed out." : `${signedOut} other devices are signed out.`);
          load();
        }}
      />
    </>
  );
}

/** Option B (owner): one row per device, thin lines, no columns. `sessions` null = loading. */
export function SessionsTable({
  sessions,
  message,
  busyId,
  onSignOut,
  onRetry,
}: {
  sessions: MySession[] | null;
  message?: string | null;
  busyId?: string | null;
  onSignOut?: (s: MySession) => void;
  onRetry?: () => void;
}) {
  const LIST = "flex flex-col divide-y border-y";
  const ROW = "flex min-h-[52px] items-center gap-3 py-2";
  if (message) {
    return (
      <div className={cn(LIST, "py-4")} role="alert">
        <p className={cn(NOTE_LINE, "text-destructive")}>
          <IconDanger />
          Could not load your sessions. {message}
        </p>
        {onRetry && (
          <Button variant="outline" size="sm" className="mt-2.5 w-fit" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  if (sessions && sessions.length === 0) {
    return <p className={cn(LIST, "py-4 text-[12.5px] text-muted-foreground")}>No sessions to show.</p>;
  }
  return (
    <ul aria-label="Your sessions" aria-busy={!sessions || undefined} className={LIST}>
      {!sessions
        ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <li key={i} className={ROW}>
              <Bone w={16} h={16} r={4} />
              <span className="flex flex-1 flex-col gap-[7px]">
                <Bone w={140 - i * 16} h={10} />
                <Bone w={300 - i * 30} h={8} className="max-w-full" />
              </span>
            </li>
          ))
        : sessions.map((s) => {
            const Icon = isPhone(s.userAgent) ? PhoneIcon : ComputerIcon;
            return (
              <li key={s.id} className={ROW}>
                <Icon variant="Bulk" color="currentColor" aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Device s={s} />
                  <Details s={s} />
                </div>
                {!s.current && onSignOut && (
                  <Tip label="Sign out">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Sign out ${deviceName(s.userAgent)}`}
                      disabled={busyId === s.id}
                      onClick={() => onSignOut(s)}
                    >
                      <SignOutIcon variant="Bulk" color="currentColor" aria-hidden className="size-4" />
                    </Button>
                  </Tip>
                )}
              </li>
            );
          })}
    </ul>
  );
}
