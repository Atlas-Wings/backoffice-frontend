"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  IconBlocked,
  IconChevronLeft,
  IconCopy,
  IconHome,
  IconKey,
  IconLoadError,
  IconLogin,
  IconMaintenance,
  IconNoAccess,
  IconNotFound,
  IconOffline,
  IconRefresh,
  IconSuccess,
  IconTimer,
  type AppIcon,
} from "@/components/app/icons";
import { goToLogin } from "@/lib/api";
import { applyPrefs, normalizePrefs, PREFS_COOKIE } from "@/lib/preferences";
import { cn } from "@/lib/utils";

// Full-screen error pages (design/error-pages/SPEC.md): no sidebar, no top bar,
// only the message, in the exact middle (owner: no logo at the bottom). One screen per
// case; text in simple A1 English. Icons: grey, no tile; only 500 is red.

/** Main button = the accent (primary); the second one is a ghost button. Phones: full width, 44px. */
const BUTTON = "h-11 w-full gap-1.5 px-3.5 text-[calc(var(--aw-px)*13)] md:h-[calc(var(--aw-px)*34)] md:w-auto [&_svg]:size-[calc(var(--aw-px)*15)]";

/**
 * The page frame. It covers the whole window, also when it shows inside the
 * app shell (a page that is not found, an error in a page): everything behind
 * it is made inert, so the keyboard and screen readers stay on the message.
 */
function Frame({ title, alert, children }: { title: string; alert?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // A page that stops on the server (403, a 404 inside the app, 500) is drawn
  // again in the browser, and <html> loses the look the <head> script set
  // (dark, accent, shape…). Put it back from the cookie copy, before paint.
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (html.hasAttribute("data-theme-choice")) return;
    const match = document.cookie.match(new RegExp(`(?:^|; )${PREFS_COOKIE}=([^;]*)`));
    let saved: unknown = null;
    try {
      saved = match ? JSON.parse(decodeURIComponent(match[1])) : null;
    } catch {
      // A broken cookie: the defaults.
    }
    applyPrefs(normalizePrefs(saved));
  }, []);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const changed: Element[] = [];
    for (let at: Element | null = node; at && at !== document.body; at = at.parentElement) {
      for (const sibling of Array.from(at.parentElement?.children ?? [])) {
        if (sibling === at || sibling.hasAttribute("inert") || sibling.tagName === "SCRIPT") continue;
        sibling.setAttribute("inert", "");
        changed.push(sibling);
      }
    }
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    // shell.css lifts the Inset panel's isolation only while an error page is really shown (a plain :has() also
    // matched an error page Next keeps mounted but hidden).
    html.setAttribute("data-aw-error-on", "");
    return () => {
      changed.forEach((element) => element.removeAttribute("inert"));
      html.style.overflow = overflow;
      html.removeAttribute("data-aw-error-on");
    };
  }, []);

  return (
    <div
      ref={ref}
      data-aw-error
      role={alert ? "alert" : undefined}
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-background px-5 py-6 text-foreground"
    >
      <title>{`${title} · Atlas Wings`}</title>
      {/* A fade-up once (420ms); Reduce motion: none. */}
      <div
        className={cn(
          "flex w-full max-w-[calc(var(--aw-px)*320)] flex-col items-center text-center md:max-w-[calc(var(--aw-px)*380)]",
          "animate-in fade-in-0 slide-in-from-bottom-2 duration-[420ms] ease-[cubic-bezier(.2,.7,.2,1)] fill-mode-both motion-reduce:animate-none"
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * One layout for every error screen (owner): icon, the error line ("Error 404",
 * "No connection"), title, one short line, then ONE main button.
 */
function Message({ icon: Icon, red, code, title, text }: { icon: AppIcon; red?: boolean; code: string; title: string; text: string }) {
  return (
    <>
      <Icon className={cn("mb-3.5 size-10", red ? "text-destructive" : "text-muted-foreground")} />
      <p className="mb-1.5 text-[calc(var(--aw-px)*11.5)] font-medium tracking-[0.04em] text-muted-foreground/85 uppercase tabular-nums">{code}</p>
      <h1 className="text-[calc(var(--aw-px)*19)] leading-tight font-[650] tracking-[-0.015em] md:text-[calc(var(--aw-px)*20)]">{title}</h1>
      <p className="mt-1.5 text-[calc(var(--aw-px)*13.5)] leading-normal text-muted-foreground">{text}</p>
    </>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-[calc(var(--aw-px)*18)] flex w-full flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:justify-center">{children}</div>;
}

/** "Ref …" under the 500 screen, for support. */
function Code({ children }: { children: ReactNode }) {
  return <p className="mt-3.5 inline-flex items-center gap-1 text-[calc(var(--aw-px)*11.5)] text-muted-foreground/85 tabular-nums">{children}</p>;
}

/** "● Trying again in 8 s…" — the dot blinks while it waits (not with Reduce motion). */
function Status({ live, children }: { live?: boolean; children: ReactNode }) {
  return (
    <p className="mt-3.5 inline-flex items-center gap-[calc(var(--aw-px)*7)] text-xs text-muted-foreground" aria-live="polite">
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full bg-muted-foreground",
          live && "animate-pulse motion-reduce:animate-none [[data-reduce-motion=true]_&]:animate-none"
        )}
      />
      {children}
    </p>
  );
}

/** "/" opens each user's start page (office: Dashboard or their first page, fleet: My trips). */
function DashboardButton({ main }: { main?: boolean }) {
  return (
    <Button variant={main ? "default" : "ghost"} className={BUTTON} nativeButton={false} render={<Link href="/" />}>
      <IconHome />
      Go to dashboard
    </Button>
  );
}

// ---- 404 -------------------------------------------------------------------

const noSubscribe = () => () => {};

export function NotFoundScreen() {
  const router = useRouter();
  // "Go back" only when there is a page to go back to (owner). Server: hidden.
  const canGoBack = useSyncExternalStore(
    noSubscribe,
    () => window.history.length > 1,
    () => false
  );
  return (
    <Frame title="Page not found">
      <Message icon={IconNotFound} code="Error 404" title="Page not found" text="This page does not exist, or it moved." />
      {/* One button (dialogs standard): back when there is a page to go back to, else the dashboard. */}
      <Actions>
        {canGoBack ? (
          <Button className={BUTTON} onClick={() => router.back()}>
            <IconChevronLeft />
            Go back
          </Button>
        ) : (
          <DashboardButton main />
        )}
      </Actions>
    </Frame>
  );
}

// ---- 500 -------------------------------------------------------------------

export function ServerErrorScreen({ retry, reference }: { retry: () => void; reference?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // No clipboard (old browser, not allowed): the text can still be selected.
    }
  }
  return (
    <Frame title="Something went wrong" alert>
      <Message icon={IconLoadError} red code="Error 500" title="Something went wrong" text="The server did not answer. Please try again." />
      <Actions>
        <Button className={BUTTON} onClick={retry}>
          <IconRefresh />
          Try again
        </Button>
      </Actions>
      {/* The reference, for support (the error line is above the title). */}
      {reference && (
        <Code>
          <>
            {"Ref "}
            <span className="select-all">{reference}</span>
            <button
              type="button"
              onClick={copy}
              aria-label={copied ? "Copied" : "Copy reference"}
              className="grid size-5 place-items-center rounded-[calc(var(--aw-px)*5)] text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 max-md:size-8"
            >
              {copied ? <IconSuccess className="size-3" /> : <IconCopy className="size-3" />}
            </button>
          </>
        </Code>
      )}
    </Frame>
  );
}

// ---- 403 -------------------------------------------------------------------

export function NoAccessScreen() {
  return (
    <Frame title="No access">
      <Message icon={IconNoAccess} code="Error 403" title="You don't have access to this page" text="Ask the owner if you need it." />
      <Actions>
        <DashboardButton main />
      </Actions>
    </Frame>
  );
}

// ---- 401 -------------------------------------------------------------------

export function SessionEndedScreen() {
  return (
    <Frame title="Your session ended">
      <Message icon={IconKey} code="Error 401" title="Your session ended" text="For your safety, please log in again." />
      <Actions>
        {/* /login?next=<this page>: after login, back here. */}
        <Button className={BUTTON} onClick={goToLogin}>
          <IconLogin />
          Log in again
        </Button>
      </Actions>
    </Frame>
  );
}

// ---- Offline ---------------------------------------------------------------

/** Wait before each new try: 8 s, then 15, 30, and every 60 s. */
const OFFLINE_WAITS = [8, 15, 30, 60];

/** Is the server answering again? Any answer that is not a server error counts. */
async function serverAnswers(path: string, ok: (status: number) => boolean) {
  try {
    const res = await fetch(path, { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(8000) });
    return ok(res.status);
  } catch {
    return false;
  }
}

export function OfflineScreen({ onBack }: { onBack: () => void }) {
  const [wait, setWait] = useState({ tries: 0, left: OFFLINE_WAITS[0], checking: false });

  async function check() {
    setWait((w) => ({ ...w, checking: true }));
    const ok = await serverAnswers("/api/ping", (status) => status < 500);
    if (ok) return onBack();
    setWait((w) => {
      const tries = w.tries + 1;
      return { tries, left: OFFLINE_WAITS[Math.min(tries, OFFLINE_WAITS.length - 1)], checking: false };
    });
  }
  const checkNow = useEffectEvent(() => void check());

  // Count down; at 0, try again by ourselves.
  useEffect(() => {
    if (wait.checking) return;
    const last = wait.left <= 1;
    const timer = setTimeout(() => (last ? checkNow() : setWait((w) => ({ ...w, left: w.left - 1 }))), 1000);
    return () => clearTimeout(timer);
  }, [wait.left, wait.checking]);

  // Back online: check at once.
  useEffect(() => {
    const onOnline = () => checkNow();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const checking = wait.checking;
  const left = wait.left;
  return (
    <Frame title="No internet" alert>
      <Message icon={IconOffline} code="No connection" title="No internet" text="Check your connection. We try again by ourselves." />
      <Actions>
        <Button className={BUTTON} disabled={checking} onClick={() => void check()}>
          <IconRefresh />
          Try again
        </Button>
      </Actions>
      <Status live>{checking ? "Trying again…" : `Trying again in ${left} s…`}</Status>
    </Frame>
  );
}

// ---- Maintenance -----------------------------------------------------------

const MAINTENANCE_CHECK_MS = 60_000;

/** "23:30" in Casablanca time, from an ISO date; any other text is shown as it is. */
function backTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(date);
}

export function MaintenanceScreen({ backAt }: { backAt?: string }) {
  const [checking, setChecking] = useState(false);
  async function check() {
    setChecking(true);
    // Back when the server stops answering 503.
    const ok = await serverAnswers("/api/auth/me", (status) => status !== 503 && status < 500);
    setChecking(false);
    if (ok) window.location.reload();
  }
  const checkNow = useEffectEvent(() => void check());
  useEffect(() => {
    const timer = setInterval(() => checkNow(), MAINTENANCE_CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <Frame title="We are making updates">
      <Message icon={IconMaintenance} code="Error 503" title="We are making updates" text="The back office is back soon. Thank you for waiting." />
      <Actions>
        <Button className={BUTTON} disabled={checking} onClick={() => void check()}>
          <IconRefresh />
          Check again
        </Button>
      </Actions>
      {/* Only when the server sends a time (SPEC §5). */}
      {backAt && <Status>Back at about {backTime(backAt)} (Casablanca time)</Status>}
    </Frame>
  );
}

// ---- Phones ----------------------------------------------------------------

/**
 * Closed on phones (owner): the same screen as the errors, with no button (nothing leads into
 * the app) and vague words on purpose (no "phone", "computer" or "back office").
 * proxy.ts shows it (the /phone page) to every phone; the root layout's fallback too.
 */
export function PhoneScreen() {
  return (
    <Frame title="Not available">
      <Message icon={IconBlocked} code="Not available" title="This page can't be opened here" text="Please try again from another device." />
    </Frame>
  );
}

// ---- 429 -------------------------------------------------------------------

/** When the server sends no Retry-After. */
const DEFAULT_WAIT_S = 30;

export function TooManyScreen({ retryAfterSeconds }: { retryAfterSeconds?: number }) {
  const [left, setLeft] = useState(retryAfterSeconds ?? DEFAULT_WAIT_S);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const waiting = left > 0;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <Frame title="Too many tries">
      <Message icon={IconTimer} code="Error 429" title="Too many tries" text="Please wait a moment, then try again." />
      <Actions>
        <Button className={BUTTON} disabled={waiting} onClick={() => window.location.reload()}>
          {waiting ? <IconTimer /> : <IconRefresh />}
          <span className="tabular-nums">{waiting ? `Try again in ${clock}` : "Try again"}</span>
        </Button>
      </Actions>
    </Frame>
  );
}
