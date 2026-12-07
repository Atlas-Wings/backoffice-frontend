"use client";

import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/app/tip";
import { Bone } from "./parts";
import { IconNext, IconPrev } from "./dt-icons";

const numbers = new Intl.NumberFormat("fr-FR");

/** 1 2 3 … 27 around the current page. */
function pageList(page: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, 2, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  if (page <= 3) [3, 4].forEach((p) => set.add(p));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("…");
    out.push(p);
  });
  return out;
}

const PAGE_BTN =
  "inline-grid h-7 min-w-7 place-items-center rounded-(--radius-control) px-1.5 text-xs tabular-nums text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";
const ARROW_BTN =
  "inline-grid size-7 place-items-center rounded-(--radius-control) border text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:pointer-events-none aria-disabled:opacity-40 [&_svg]:size-3.5";

/**
 * "Showing 1–50 of 1 312 actions" + page buttons. Links keep a real href (new
 * tab works); a plain click goes through `onPage` so the page can show its
 * loading state.
 */
export function Pager({
  page,
  pageSize,
  total,
  noun,
  href,
  onPage,
  loading,
  extra,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun: [string, string];
  href: (page: number) => string;
  onPage: (page: number) => void;
  loading?: boolean;
  /** After the count, e.g. "11 sub-categories". */
  extra?: ReactNode;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  // Always shown (owner). Loading, empty, no results or error: the same bar, disabled.
  const off = Boolean(loading) || total === 0;
  const canPrev = !off && page > 1;
  const canNext = !off && page < pages;
  const go = (to: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onPage(to);
  };

  return (
    <nav aria-label="Pages" className="relative flex h-11 shrink-0 items-center bg-card justify-between gap-3 border-t pr-2.5 pl-3.5 text-xs text-muted-foreground">
      {/* Rows per page first: it never moves when the count and the page buttons arrive (loader rule). */}
      <span className="flex min-w-0 items-center gap-3">
      <span className="shrink-0">
        Rows per page <b className="font-semibold text-foreground tabular-nums">{pageSize}</b>
      </span>
      <span aria-hidden className="h-4 w-px bg-border" />
      <span aria-live="polite" className="truncate">
        {loading ? (
          <Bone w={130} />
        ) : (
          <>
            Showing{" "}
            <b className="font-semibold text-foreground tabular-nums">
              {total === 0 ? "0" : `${numbers.format(first)}–${numbers.format(last)}`}
            </b>{" "}
            of <b className="font-semibold text-foreground tabular-nums">{numbers.format(total)}</b> {total === 1 ? noun[0] : noun[1]}
            {extra && <> · {extra}</>}
          </>
        )}
      </span>
      </span>
      <span className="flex items-center gap-2">
        {(
          <span className="flex items-center gap-0.5">
            <Tip label="Previous page">
              <a
                href={canPrev ? href(page - 1) : undefined}
                onClick={canPrev ? go(page - 1) : undefined}
                aria-disabled={!canPrev || undefined}
                aria-label="Previous page"
                data-aw-control
                className={ARROW_BTN}
              >
                <IconPrev />
              </a>
            </Tip>
            {off ? (
              <span aria-disabled className={cn(PAGE_BTN, "pointer-events-none opacity-40")}>
                1
              </span>
            ) : pageList(page, pages).map((p, i) =>
              p === "…" ? (
                <span key={`gap-${i}`} className="inline-grid h-7 min-w-5 place-items-center" aria-hidden>
                  …
                </span>
              ) : (
                <a
                  key={p}
                  href={href(p)}
                  onClick={go(p)}
                  aria-current={p === page ? "page" : undefined}
                  aria-label={`Page ${p}`}
                  data-aw-control
                  className={cn(PAGE_BTN, p === page && "bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground")}
                >
                  {p}
                </a>
              )
            )}
            <Tip label="Next page">
              <a
                href={canNext ? href(page + 1) : undefined}
                onClick={canNext ? go(page + 1) : undefined}
                aria-disabled={!canNext || undefined}
                aria-label="Next page"
                data-aw-control
                className={ARROW_BTN}
              >
                <IconNext />
              </a>
            </Tip>
          </span>
        )}
      </span>
    </nav>
  );
}
