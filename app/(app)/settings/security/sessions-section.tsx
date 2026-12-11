"use client";

import { useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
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
import { ReloadButton } from "@/components/app/reload-button";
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

type IconsaxIcon = ComponentType<{
  variant?: "Bulk" | "Linear";
  color?: string;
  size?: number | string;
  className?: string;
  "aria-hidden"?: boolean;
}>;
const PhoneIcon = Isx.Mobile as IconsaxIcon;
const ComputerIcon = Isx.Monitor as IconsaxIcon;
const SignOutIcon = Isx.LogoutCurve as IconsaxIcon;

const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";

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
    <span className="inline-flex h-[calc(var(--aw-px)*18)] shrink-0 items-center rounded-[min(var(--radius-control),calc(var(--aw-px)*5))] bg-primary-soft px-1.5 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium text-primary">
      This device
    </span>
  );
}

function Device({ s }: { s: MySession }) {
  const name = deviceName(s.userAgent);
  return (
    <span className="flex min-w-0 items-center gap-2 text-[calc(var(--aw-px)*13)] font-medium">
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

const DOT = (
  <span aria-hidden className="px-1">
    ·
  </span>
);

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

// The list has no pages: it shows every session. While it loads, the skeleton has
// one row per session the list had last time (kept in this browser), so it fills
// the list's real height. First visit: 3 rows.
const COUNT_KEY = "aw-sessions-count";
const FIRST_COUNT = 3;
const MAX_COUNT = 50;
const countListeners = new Set<() => void>();
function readCount(): number {
  try {
    const n = Number(window.localStorage.getItem(COUNT_KEY));
    return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_COUNT) : FIRST_COUNT;
  } catch {
    return FIRST_COUNT;
  }
}
function saveCount(n: number) {
  try {
    window.localStorage.setItem(COUNT_KEY, String(Math.max(1, Math.min(n, MAX_COUNT))));
  } catch {
    // No storage (private mode): the next skeleton uses the default.
  }
  countListeners.forEach((l) => l());
}
function useSkeletonRows(): number {
  return useSyncExternalStore(
    (l) => {
      countListeners.add(l);
      return () => countListeners.delete(l);
    },
    readCount,
    () => FIRST_COUNT,
  );
}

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
  /** The device to sign out; it stays set while the dialog closes (no empty flash). */
  const [target, setTarget] = useState<MySession | null>(null);
  const [asking, setAsking] = useState(false);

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
        saveCount(list.length);
      },
      (err) => {
        if (!alive) return;
        setSessions([]);
        setError(errorMessage(err));
      },
    );
    return () => {
      alive = false;
    };
  }, [version]);

  // Signing out another device asks first; the dialog shows "…" while it runs and
  // keeps any error inside, so the call throws instead of setting the page error.
  async function signOut(s: MySession) {
    setBusyId(s.id);
    setNote(null);
    try {
      await api(`/me/sessions/${encodeURIComponent(s.id)}`, {
        method: "DELETE",
      });
      setNote(`${deviceName(s.userAgent)} is signed out.`);
      load();
    } finally {
      setBusyId(null);
    }
  }

  const others = (sessions ?? []).filter((s) => !s.current);

  /** Reload (owner: every table has one): the list again, in place; the button spins until it is back. */
  const reload = () =>
    api<MySession[]>("/me/sessions").then(
      (list) => {
        setError(null);
        setSessions(list);
        saveCount(list.length);
      },
      (err) => setError(errorMessage(err))
    );

  return (
    <>
      <SessionsFrame
        action={
          <span className="flex items-center gap-1.5 max-md:w-full">
            <Button variant="outline" onClick={() => setConfirm(true)} disabled={!sessions || others.length === 0} className={cn(ROW_BUTTON, "max-md:flex-1")}>
              <IconDevices />
              {COPY.sessions.button}
            </Button>
            {/* The table's Reload, last on the right (as on every table page). */}
            <ReloadButton action={reload} disabled={sessions === null} />
          </span>
        }
        table={
          <div className="flex flex-col gap-2.5">
            {note && (
              <p role="status" className={NOTE_LINE}>
                <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
                {note}
              </p>
            )}
            <SessionsTable
              sessions={sessions}
              message={error}
              busyId={busyId}
              onSignOut={(s) => {
                setTarget(s);
                setAsking(true);
              }}
              onRetry={load}
            />
          </div>
        }
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Sign out this device?"
        description={target && <SessionLine s={target} after="It must log in again to come back." />}
        confirmLabel="Sign out"
        pendingLabel="Signing out…"
        destructive
        onConfirm={() => signOut(target!)}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Sign out all other devices?"
        description={
          others.length === 1
            ? "This signs out 1 other device. You stay logged in here."
            : `This signs out ${others.length} other devices. You stay logged in here.`
        }
        confirmLabel="Sign out all"
        pendingLabel="Signing out…"
        destructive
        onConfirm={async () => {
          setNote(null);
          // One call; it says how many it signed out (0 is fine).
          const { signedOut } = await api<{ signedOut: number }>("/me/sessions/sign-out-others", { method: "POST" });
          setNote(signedOut === 1 ? "1 other device is signed out." : `${signedOut} other devices are signed out.`);
          load();
        }}
      />
    </>
  );
}

/** In the dialog: the device name and when it was last used, each cut with "…" if long. */
function SessionLine({ s, after }: { s: MySession; after: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <b className="block truncate font-medium text-foreground">{deviceName(s.userAgent)}</b>
      <span className="block truncate">
        {s.ip ?? "Unknown IP"} · {activeNow(s.lastSeenAt) ? "Active now" : `Last used ${when(s.lastSeenAt)}`}
      </span>
      <span className="mt-1.5 block">{after}</span>
    </span>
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
  const ROW = "flex min-h-[calc(var(--aw-px)*52)] items-center gap-3 py-2";
  const skeletonRows = useSkeletonRows();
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
    return <p className={cn(LIST, "py-4 text-[calc(var(--aw-px)*12.5)] text-muted-foreground")}>No sessions to show.</p>;
  }
  return (
    <ul aria-label="Your sessions" aria-busy={!sessions || undefined} className={LIST}>
      {!sessions
        ? Array.from({ length: skeletonRows }, (_, i) => (
            // Same columns as a real row: icon · name (+ "This device" on the first) over
            // the details line · the sign-out button on the other rows. The lines use
            // the real text sizes, so the row is exactly as tall (also with Text size).
            // Owner rule: bones fill only the top half (whole rows); the rest stays blank
            // but keeps its height, so the page does not jump when the list arrives.
            <li key={i} aria-hidden={i >= Math.ceil(skeletonRows / 2) || undefined} className={cn(ROW, i >= Math.ceil(skeletonRows / 2) && "invisible")}>
              <Bone w={16} h={16} r={4} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-h-[1lh] min-w-0 items-center gap-2 text-[calc(var(--aw-px)*13)] font-medium">
                  <Bone w={[118, 104, 128][i % 3]} h={10} />
                  {i === 0 && <Bone w={68} h={18} r={5} />}
                </span>
                <span className={cn(SMALL, "flex min-h-[1lh] min-w-0 items-center")}>
                  <Bone w={[290, 262, 276][i % 3]} h={8} className="max-w-full max-md:w-[78%]!" />
                </span>
                {/* Phones: "Last used …" details wrap to a second line ("Active now" on this device does not). */}
                {i > 0 && (
                  <span className={cn(SMALL, "hidden min-h-[1lh] min-w-0 items-center max-md:-mt-0.5 max-md:flex")}>
                    <Bone w={[132, 118, 140][i % 3]} h={8} />
                  </span>
                )}
              </span>
              {i > 0 && (
                <span className="flex size-7 shrink-0 items-center justify-center max-md:min-w-11">
                  <Bone w={16} h={16} r={4} />
                </span>
              )}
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
