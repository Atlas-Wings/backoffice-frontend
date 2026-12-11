"use client";

import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The floating "not saved" bar (first made for the Permissions page): an amber
 * dot, what is not saved, an optional error, Discard and Save changes. Bottom
 * centre of the content (right of the sidebar on desktop), above the page.
 */
export function UnsavedBar({
  children,
  title,
  error,
  pending,
  onDiscard,
  onSave,
}: {
  /** What is not saved, e.g. <b>2 changes</b> not saved. */
  children: ReactNode;
  /** The full message (tooltip), when the shown one may be cut. */
  title?: string;
  error?: string | null;
  pending: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return (
    // Owner: the bar never grows. Fixed height and width; the message is ONE line cut
    // with "…" (full text in the tooltip); an error takes its place; the buttons always show.
    <div
      role="region"
      aria-label="Changes not saved"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex h-[calc(var(--aw-px)*52)] w-auto max-w-[calc(var(--aw-px)*560)] flex-nowrap items-center gap-2 rounded-[calc(var(--radius)*1.3)] border bg-card pr-2 pl-4 shadow-lg max-md:pl-3 md:right-[calc(1rem+var(--aw-scroll-size))] md:left-[calc(var(--sidebar-width,16rem)+1rem)]"
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full ring-3", error ? "bg-destructive ring-destructive/25" : "bg-amber-500 ring-amber-500/25")} />
      <span
        title={error ?? title ?? (typeof children === "string" ? children : undefined)}
        className={cn("min-w-0 flex-1 truncate text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]", error && "text-destructive")}
      >
        {error ?? children}
      </span>
      <Button variant="ghost" onClick={onDiscard} disabled={pending} className="shrink-0 max-md:px-2.5">
        Discard
      </Button>
      <Button onClick={onSave} disabled={pending} className="shrink-0 max-md:px-3">
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </div>
  );
}

/** Leaving with changes not saved (reload, close, typed address): the browser asks. */
export function useLeaveWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
