"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";

/**
 * How a table loads its rows again:
 * - "refresh": the server page is asked again (router.refresh). The URL stays,
 *   so filters, search, sort and page stay.
 * - a function: client lists load again in place; the button waits for its promise.
 */
export type ReloadAction = "refresh" | (() => Promise<unknown>);

/**
 * The table toolbar's Reload button (every table page): icon only, the last item on
 * the right. It loads the table data again, not the page. While it runs, the icon
 * spins and the button is off. `phone`: the phone toolbar's 44px size.
 */
export function ReloadButton({ action = "refresh", disabled, phone }: { action?: ReloadAction; disabled?: boolean; phone?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState(false);
  const busy = pending || running;

  const reload = async () => {
    if (busy) return;
    if (action === "refresh") {
      startTransition(() => router.refresh());
      return;
    }
    setRunning(true);
    try {
      await action();
    } finally {
      setRunning(false);
    }
  };

  return (
    <Tip label="Reload">
      <Button
        variant="outline"
        size={phone ? "icon-lg" : "icon-sm"}
        className={cn(phone && "size-11 shrink-0")}
        aria-label="Reload"
        aria-busy={busy || undefined}
        disabled={disabled || busy}
        onClick={() => void reload()}
      >
        {/* 14px (owner): 2px under the button's default 16px icon; the button keeps its size. */}
        <ReloadArrows className={cn("size-3.5", busy && "animate-spin")} />
      </Button>
    </Tip>
  );
}

/**
 * For views that load again when a version number goes up (the calendars): a Reload
 * action that bumps it and waits until `loading` is false again (the button spins until
 * then). The date, view and filters stay: only the data loads again. 20 s at most.
 */
export function useReloadUntilLoaded(loading: boolean, bump: () => void): () => Promise<void> {
  const waiters = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (!loading) waiters.current.splice(0).forEach((done) => done());
  }, [loading]);
  return useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiters.current.push(resolve);
        setTimeout(resolve, 20_000);
        bump();
      }),
    [bump]
  );
}

/**
 * Iconsax "refresh-arrow", Linear (owner's pick): one colour (the text colour).
 * Stroke 1.75, not 1.5: at 14px it keeps the weight of the other toolbar icons.
 * `origin-center`: the spin turns around the middle.
 */
function ReloadArrows({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0 origin-center", className)}>
      <path
        d="M14.55 21.67C18.84 20.54 22 16.64 22 12C22 6.48 17.56 2 12 2C5.33 2 2 7.56 2 7.56M2 7.56V3M2 7.56H4.01H6.44"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M2 12C2 17.52 6.48 22 12 22" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 3" />
    </svg>
  );
}
