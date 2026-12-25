"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ToolbarPopover } from "./popover";

/** One filter chip in the row. `active` = it has a value (kept in view before the empty ones). */
export type ChipRowItem = { key: string; node: ReactNode; active: boolean };

const GAP = 6;
/** Room kept for the "+N" chip while measuring. */
const MORE_W = 46;

/**
 * The toolbar's filters on ONE line (owner): `head` (the search), the chips that fit, then "+N" and
 * `tail` (Clear all). Never wraps and never pushes the table's right-side buttons down: it takes the
 * free space (flex-1, basis 0) and moves the chips that do not fit into the "+N" popover, empty ones
 * first, then the last active ones. The hidden chips work the same inside the popover (pick, remove).
 * `sig` changes when a chip's value changes: the row is measured again (also on every resize).
 */
export function ChipRow({
  head,
  items,
  tail,
  sig,
  onClearAll,
}: {
  head?: ReactNode;
  items: ChipRowItem[];
  tail?: ReactNode;
  sig: string;
  onClearAll?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const tailRef = useRef<HTMLSpanElement>(null);
  const refs = useRef(new Map<string, HTMLSpanElement>());
  // null = measuring: every chip in the row for one layout pass (before paint), then the ones to hide.
  const [hidden, setHidden] = useState<string[] | null>(null);
  // Very tight: the tail (Clear all) leaves the row; the "+N" popover has it too.
  const [tailOff, setTailOff] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const keys = items.map((i) => `${i.key}:${i.active ? 1 : 0}`).join(",");

  // A value or the chip list changed: measure again.
  const [lastSig, setLastSig] = useState(`${sig}|${keys}`);
  if (lastSig !== `${sig}|${keys}`) {
    setLastSig(`${sig}|${keys}`);
    setHidden(null);
  }

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        setHidden(null);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (hidden !== null || !box.current) return;
    const room = box.current.clientWidth;
    const headW = headRef.current?.offsetWidth ?? 0;
    const tailW = tailRef.current?.offsetWidth ? tailRef.current.offsetWidth + GAP : 0;
    const width = (k: string) => (refs.current.get(k)?.offsetWidth ?? 0) + GAP;
    const all = items.reduce((s, i) => s + width(i.key), 0);
    setTailOff(false);
    if (headW + tailW + all <= room) return setHidden([]);
    // Empty chips go first (from the end), then the active ones (from the end).
    const order = [
      ...items.filter((i) => !i.active).reverse(),
      ...items.filter((i) => i.active).reverse(),
    ];
    const fit = (start: number) => {
      let used = start;
      const out: string[] = [];
      for (const i of order) {
        if (used + MORE_W + GAP <= room) break;
        out.push(i.key);
        used -= width(i.key);
      }
      return { out, used };
    };
    let r = fit(headW + tailW + all);
    // Still too wide (tablets, many filters): Clear all leaves the row (it is in the "+N" popover too).
    if (r.used + MORE_W + GAP > room && tailW) {
      setTailOff(true);
      r = fit(headW + all);
    }
    setHidden(r.out);
  }, [hidden, items]);

  const shown =
    hidden === null ? items : items.filter((i) => !hidden.includes(i.key));
  const rest =
    hidden === null ? [] : items.filter((i) => hidden.includes(i.key));
  const restActive = rest.filter((i) => i.active).length;
  return (
    <div
      ref={box}
      className="flex min-w-0 flex-1 basis-0 items-center gap-1.5 overflow-hidden"
    >
      {head && (
        <span ref={headRef} className="flex shrink-0 items-center">
          {head}
        </span>
      )}
      {shown.map((i) => (
        <span
          key={i.key}
          ref={(el) => {
            if (el) refs.current.set(i.key, el);
            else refs.current.delete(i.key);
          }}
          className="flex shrink-0 items-center"
        >
          {i.node}
        </span>
      ))}
      {rest.length > 0 && (
        <span className="flex shrink-0 items-center">
          <ToolbarPopover
            label="More filters"
            open={moreOpen}
            onOpenChange={setMoreOpen}
            className="w-[calc(var(--aw-px)*300)]"
            trigger={
              <button
                type="button"
                aria-label={`${rest.length} more filters${restActive ? `, ${restActive} on` : ""}`}
                className={
                  restActive
                    ? "inline-flex h-[calc(var(--aw-px)*30)] items-center rounded-(--radius-control) border border-primary/45 bg-primary-soft px-2.5 text-xs font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    : "inline-flex h-[calc(var(--aw-px)*30)] items-center rounded-(--radius-control) border border-dashed border-foreground/22 px-2.5 text-xs text-muted-foreground tabular-nums outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                }
              >
                +{rest.length}
              </button>
            }
          >
            <div className="flex flex-wrap gap-1.5 p-1">
              {rest.map((i) => (
                <span
                  key={i.key}
                  className="flex max-w-full min-w-0 items-center"
                >
                  {i.node}
                </span>
              ))}
            </div>
            {onClearAll && (
              <div className="mt-1 border-t px-1 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onClearAll();
                  }}
                  className="h-7 w-full rounded-md px-2 text-left text-xs font-medium text-primary outline-none hover:bg-muted focus-visible:bg-muted"
                >
                  Clear all
                </button>
              </div>
            )}
          </ToolbarPopover>
        </span>
      )}
      {tail && !(tailOff && hidden !== null && rest.length > 0) && (
        <span ref={tailRef} className="flex shrink-0 items-center">
          {tail}
        </span>
      )}
    </div>
  );
}
