"use client";

import { useEffect, useState } from "react";

/**
 * `pending` that lasted at least `ms` (owner: a quick change must not flash a loader). Turns off at once
 * when `pending` ends.
 */
export function useSlow(pending: boolean, ms = 300): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setSlow(true), ms);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [pending, ms]);
  return pending && slow;
}

/** The thin sliding bar at the top of a card while a list loads again (phones: above the cards). */
export const BUSY_BAR = "pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden";
