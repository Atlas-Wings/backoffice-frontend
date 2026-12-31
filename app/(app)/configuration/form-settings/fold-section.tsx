"use client";

import type { ReactNode } from "react";
import { IconChevronDown, IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { BONE, ROWS } from "../../settings/general/parts";

// Owner (31 Dec): Places and Prices on the Transfer form tab open and close. The head is the same as
// every other section (the Booking form tab's <Section>): the title, the thin line after it, plus the
// arrow at the end; closed, the short summary shows in muted text after the title when it fits. Open:
// the same rows with their small titles. The title is a real button (Enter / Space). A closed section
// shows its unsaved change and its problems on the head.

export type FoldState = {
  open: ReadonlySet<string>;
  toggle: (id: string) => void;
  /** The section has a change that is not saved. */
  changed: (id: string) => boolean;
  /** How many problems the section has (shown after the first try to save). */
  bad: (id: string) => number;
};

export function FoldSection({ id, title, summary, fold, bones, children }: { id: string; title: string; summary: string; fold: FoldState; bones?: boolean; children: ReactNode }) {
  const isOpen = !bones && fold.open.has(id);
  const nBad = bones ? 0 : fold.bad(id);
  const changed = !bones && fold.changed(id);
  const body = `tf-sec-${id}-body`;
  return (
    <section id={`tf-sec-${id}`} aria-labelledby={`tf-sec-${id}-title`} className="mb-[calc(var(--aw-section-gap)*0.8)] scroll-mt-4">
      <div className="flex items-center gap-3">
        <h2 id={`tf-sec-${id}-title`} className="flex min-w-0 shrink items-center">
          <button type="button" aria-expanded={isOpen} aria-controls={body} onClick={() => fold.toggle(id)} disabled={bones} className="flex min-w-0 items-baseline gap-2.5 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="text-sm font-semibold whitespace-nowrap">{title}</span>
            {!isOpen && !bones && (
              <span className="min-w-0 truncate text-[calc(var(--aw-px)*12)] font-normal text-muted-foreground max-sm:hidden" title={summary}>
                {summary}
              </span>
            )}
          </button>
        </h2>
        <span aria-hidden className="h-px min-w-6 flex-1 bg-border" />
        {changed && (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[calc(var(--aw-px)*11.5)] font-medium text-amber-700 dark:text-amber-400">
            <span aria-hidden className="size-[calc(var(--aw-px)*6)] rounded-full bg-amber-500" />
            Not saved
          </span>
        )}
        {nBad > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">
            <IconDanger className="size-3.5" />
            {nBad} to fix
          </span>
        )}
        {bones ? (
          <span className="-my-2 grid size-8 shrink-0 place-items-center max-md:size-11">
            <span className={cn(BONE, "block size-3.5 rounded-[calc(var(--aw-px)*3)]")} />
          </span>
        ) : (
          <Tip label={isOpen ? "Close" : "Open"}>
            <button type="button" aria-label={isOpen ? `Close ${title}` : `Open ${title}`} aria-expanded={isOpen} aria-controls={body} onClick={() => fold.toggle(id)} className="-my-2 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
              <IconChevronDown className={cn("size-3.5 transition-transform", isOpen && "rotate-180")} />
            </button>
          </Tip>
        )}
      </div>
      {isOpen && (
        <div id={body} className={cn("mt-1", ROWS)}>
          {children}
        </div>
      )}
    </section>
  );
}
