"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// Cloudflare Turnstile on the login page (design/turnstile/api-contract.md). Managed
// mode (set on the site key in Cloudflare): most people only see "Verifying…" and a
// tick. The script loads only where this component is (the login page).

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Cloudflare's public always-pass TEST site key: local runs only (never a real key in the repo). */
const TEST_SITE_KEY = "1x00000000000000000000AA";
/** The site key (public): NEXT_PUBLIC_TURNSTILE_SITE_KEY (the owner sets the real one in Vercel). */
export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || (process.env.NODE_ENV === "production" ? "" : TEST_SITE_KEY);
/** No answer from the script after this: it is blocked (ad blocker, network). */
const LOAD_TIMEOUT_MS = 12_000;

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;
/** The script once per page; rejects if it can't load. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    const timer = setTimeout(() => fail(), LOAD_TIMEOUT_MS);
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error("turnstile_blocked"));
    };
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export type TurnstileHandle = {
  /** A new check (tokens are single-use: after every failed login). */
  reset: () => void;
};

type Problem = null | "blocked" | "error" | "missing-key";

const PROBLEMS: Record<Exclude<Problem, null>, string> = {
  blocked: "The security check could not load. Turn off any blocker for this site, check your connection, then reload the page.",
  error: "The security check had a problem. Reload the page and try again.",
  "missing-key": "The security check is not set up. Please tell the owner.",
};

/**
 * The widget, full width under the password field; theme follows light/dark.
 * `onToken`: the token, or null when there is none (expired, reset, error).
 */
export const Turnstile = forwardRef<TurnstileHandle, { onToken: (token: string | null) => void; className?: string }>(
  function Turnstile({ onToken, className }, ref) {
    const box = useRef<HTMLDivElement>(null);
    const widget = useRef<string | null>(null);
    const api = useRef<TurnstileApi | null>(null);
    const tokenCb = useRef(onToken);
    const [problem, setProblem] = useState<Problem>(TURNSTILE_SITE_KEY ? null : "missing-key");
    useEffect(() => {
      tokenCb.current = onToken;
    });

    useImperativeHandle(ref, () => ({
      reset: () => {
        tokenCb.current(null);
        if (api.current && widget.current) api.current.reset(widget.current);
      },
    }));

    useEffect(() => {
      if (!TURNSTILE_SITE_KEY) return;
      let alive = true;
      let watcher: MutationObserver | null = null;
      loadTurnstile().then(
        (ts) => {
          if (!alive || !box.current) return;
          api.current = ts;
          // The sign-in card (auth-card.css) is always light: the widget is light there too.
          const isDark = () => !box.current?.closest(".aw-auth") && document.documentElement.classList.contains("dark");
          const draw = () => {
            if (!box.current) return;
            widget.current = ts.render(box.current, {
              sitekey: TURNSTILE_SITE_KEY,
              theme: isDark() ? "dark" : "light",
              size: "flexible",
              action: "login",
              callback: (token: string) => {
                setProblem(null);
                tokenCb.current(token);
              },
              "expired-callback": () => tokenCb.current(null),
              "timeout-callback": () => tokenCb.current(null),
              "error-callback": () => {
                tokenCb.current(null);
                setProblem("error");
                // Let Turnstile retry by itself; a later success clears the message.
                return false;
              },
            });
          };
          draw();
          // The page can turn dark (or light) after this draws: on a new device the workspace
          // look arrives a moment later. Then the widget is drawn again in the new theme.
          let dark = isDark();
          watcher = new MutationObserver(() => {
            if (isDark() === dark) return;
            dark = isDark();
            if (widget.current) ts.remove(widget.current);
            widget.current = null;
            tokenCb.current(null);
            draw();
          });
          watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        },
        () => alive && setProblem("blocked")
      );
      return () => {
        alive = false;
        watcher?.disconnect();
        if (api.current && widget.current) api.current.remove(widget.current);
        widget.current = null;
      };
    }, []);

    return (
      <div className={cn("space-y-2", className)}>
        {/* Exact height of the managed widget (65px), so nothing jumps while it loads. */}
        {problem !== "missing-key" && problem !== "blocked" && <div ref={box} className="min-h-[calc(var(--aw-px)*65)] w-full [&_iframe]:w-full!" />}
        {problem && (
          <p role="alert" className="text-xs text-destructive">
            {PROBLEMS[problem]}
          </p>
        )}
      </div>
    );
  }
);
