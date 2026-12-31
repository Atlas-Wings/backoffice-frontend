"use client";

import type { ReactNode } from "react";
import { IconChevronDown, IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { BONE, ROWS } from "../../settings/general/parts";

// Owner (31 Dec): the Transfer form tab's sections open and close like the option cards of the product
// editor (product-options.tsx): the same head row (title + one muted line cut with …, "N to fix", the
// arrow button), the same keyboard (a real button: Enter / Space), the same spacing. No card: the
// sections are rows between thin lines. A closed section shows its unsaved change and its problems.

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
    <section id={`tf-sec-${id}`} aria-labelledby={`tf-sec-${id}-title`} className="scroll-mt-4 border-b">
      <div className="flex min-h-14 items-center gap-2.5 py-2">
        <h2 id={`tf-sec-${id}-title`} className="flex min-w-0 flex-1">
          <button type="button" aria-expanded={isOpen} aria-controls={body} onClick={() => fold.toggle(id)} disabled={bones} className="flex min-w-0 flex-1 flex-col rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="truncate text-[calc(var(--aw-px)*13.5)] font-semibold">{title}</span>
            {bones ? (
              <span className="flex h-[calc(var(--aw-px)*18)] items-center">
                <span className={cn(BONE, "block h-[calc(var(--aw-px)*10)] w-[calc(var(--aw-px)*220)] max-w-full rounded-[calc(var(--aw-px)*3)]")} />
              </span>
            ) : (
              <span className="truncate text-[calc(var(--aw-px)*12)] leading-[calc(var(--aw-px)*18)] font-normal text-muted-foreground" title={summary}>
                {summary}
              </span>
            )}
          </button>
        </h2>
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
          <span className="grid size-8 shrink-0 place-items-center max-md:size-11">
            <span className={cn(BONE, "block size-3.5 rounded-[calc(var(--aw-px)*3)]")} />
          </span>
        ) : (
          <Tip label={isOpen ? "Close" : "Open"}>
            <button type="button" aria-label={isOpen ? `Close ${title}` : `Open ${title}`} aria-expanded={isOpen} aria-controls={body} onClick={() => fold.toggle(id)} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
              <IconChevronDown className={cn("size-3.5 transition-transform", isOpen && "rotate-180")} />
            </button>
          </Tip>
        )}
      </div>
      {isOpen && (
        <div id={body} className={cn("border-t pb-2", ROWS)}>
          {children}
        </div>
      )}
    </section>
  );
}
