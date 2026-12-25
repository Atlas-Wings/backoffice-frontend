"use client";

import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";

/** Drop any text selection: a press inside a selection would make the browser drag the selected text (its picture
 *  is a see-through copy of the page) instead of our row. */
export function clearSelection() {
  const s = typeof window === "undefined" ? null : window.getSelection();
  if (s && !s.isCollapsed) s.removeAllRanges();
}

/** For pointer-drag handles: never let the browser start its own drag (of the page's selected text) from here. */
export const stopNativeDrag = (e: DragEvent) => e.preventDefault();

/**
 * Drag a row of a vertical list by its handle (mouse or finger), or move it with ↑ ↓ on the handle. `move(key, to)`
 * gets the new index. `over` = the row being dragged and where it would land (for the drop line).
 */
export function useRowDrag<K extends string>(keys: K[], move: (key: K, to: number) => void) {
  const listRef = useRef<HTMLUListElement>(null);
  const drag = useRef<{ key: K; pointerId: number; startY: number; active: boolean; mids: number[] } | null>(null);
  const [over, setOver] = useState<{ key: K; to: number } | null>(null);
  const stop = () => {
    drag.current = null;
    setOver(null);
  };
  const handle = (key: K, i: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !listRef.current) return;
      clearSelection();
      e.currentTarget.setPointerCapture(e.pointerId);
      const mids = [...listRef.current.querySelectorAll<HTMLElement>(":scope > [data-drag-row]")].map((li) => {
        const b = li.getBoundingClientRect();
        return (b.top + b.bottom) / 2;
      });
      drag.current = { key, pointerId: e.pointerId, startY: e.clientY, active: false, mids };
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const d = drag.current;
      if (!d || d.pointerId !== e.pointerId) return;
      if (!d.active && Math.abs(e.clientY - d.startY) < 4) return;
      d.active = true;
      const from = keys.indexOf(d.key);
      const k = d.mids.filter((m) => m < e.clientY).length;
      setOver({ key: d.key, to: k > from ? k - 1 : k });
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      const d = drag.current;
      const v = over;
      stop();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      if (d?.active && v) move(key, Math.max(0, Math.min(keys.length - 1, v.to)));
    },
    onPointerCancel: stop,
    onDragStart: stopNativeDrag,
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === "Escape") return stop();
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const to = i + (e.key === "ArrowUp" ? -1 : 1);
      if (to >= 0 && to < keys.length) move(key, to);
    },
  });
  return { listRef, over, handle };
}

/** The list with `key` moved to index `to`. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from === to) return list;
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

export const HANDLE_CLASS =
  "-ml-1 grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground/60 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing max-md:h-10 max-md:w-7";
export const DROP_LINE = "shadow-[inset_0_calc(var(--aw-px)*2)_0_var(--primary)]";
