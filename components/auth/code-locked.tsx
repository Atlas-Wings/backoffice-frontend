"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconTimer } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { TEXT_LINK } from "./auth-ui";

/**
 * Too many wrong codes (users v4 §4): the 429 look of the error pages, in the
 * login column. The backend answers 423 "locked" with retryAfterSeconds (15 minutes).
 */
export function CodeLocked({ seconds }: { seconds: number }) {
  // Full page load on purpose: it drops the half-done login.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const again = () => window.location.assign("/login");
  const [left, setLeft] = useState(Math.max(1, Math.round(seconds)));
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const waiting = left > 0;
  return (
    <div role="alert" className="flex flex-col items-center gap-2 text-center">
      <IconTimer className="mb-2 size-10 text-muted-foreground" />
      <h1 className="text-lg font-semibold tracking-tight">Too many wrong codes</h1>
      <p className="text-sm text-muted-foreground">
        Try again in {minutes} {minutes === 1 ? "minute" : "minutes"}.
      </p>
      <Button className="mt-3" disabled={waiting} onClick={again}>
        <IconTimer />
        <span className="tabular-nums">{waiting ? `Try again in ${clock}` : "Log in again"}</span>
      </Button>
      <Link href="/login" className={`${TEXT_LINK} mt-2 text-sm`}>
        Back to login
      </Link>
      <p className="mt-1 text-xs text-muted-foreground">Error 429</p>
    </div>
  );
}

/** Seconds from a 423 "locked" answer (15 minutes when the server says nothing). */
export function lockSeconds(data?: Record<string, unknown>): number {
  const s = Number(data?.retryAfterSeconds);
  return Number.isFinite(s) && s > 0 ? s : 15 * 60;
}
