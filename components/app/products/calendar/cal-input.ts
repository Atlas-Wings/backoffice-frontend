"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { dayList } from "@/lib/product-calendar";

/** How the views talk to the page: click, Shift / Ctrl-click, drag, right-click, long-press. */
export type DayInput = {
  sel: Set<string>;
  picked: string | null;
  selecting: boolean;
  bind: (date: string) => {
    onClick: (e: MouseEvent<HTMLElement>) => void;
    onContextMenu: (e: MouseEvent<HTMLElement>) => void;
    onPointerDown: (e: PointerEvent<HTMLElement>) => void;
    onPointerEnter: (e: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerLeave: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  };
  /** The ⋯ button. */
  more: (date: string, el: HTMLElement) => void;
};

export type Anchor = { el: HTMLElement | null; x: number; y: number };

/**
 * - click = open the day (or toggle it while "Select days" is on)
 * - Ctrl / ⌘-click = add or remove a day · Shift-click = every day from the last one
 * - drag across days = select them · right-click / ⋯ / long-press = the day menu
 * Past days can't be selected (they can't change).
 */
export function useDayInput({ today, onOpen, onMenu }: { today: string; onOpen: (date: string) => void; onMenu: (date: string, at: Anchor, sel: Set<string>) => void }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const last = useRef<string | null>(null);
  const drag = useRef<{ start: string; base: Set<string>; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const press = useRef<{ t: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const pressed = useRef(false);

  const ok = useCallback((d: string) => d >= today, [today]);
  const span = useCallback((a: string, b: string) => dayList(a < b ? a : b, a < b ? b : a).filter(ok), [ok]);

  useEffect(() => {
    const up = () => {
      if (drag.current?.moved) dragged.current = true;
      drag.current = null;
    };
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);

  const clearPress = () => {
    if (press.current) clearTimeout(press.current.t);
    press.current = null;
  };

  const toggle = useCallback(
    (d: string) =>
      setSel((s) => {
        const n = new Set(s);
        if (n.has(d)) n.delete(d);
        else n.add(d);
        return n;
      }),
    []
  );

  const click = useCallback(
    (date: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
      if (dragged.current || pressed.current) {
        dragged.current = false;
        pressed.current = false;
        return;
      }
      if (e.shiftKey && last.current && ok(date)) {
        const add = span(last.current, date);
        setSel((s) => new Set([...s, ...add]));
      } else if ((e.ctrlKey || e.metaKey || selecting) && ok(date)) {
        toggle(date);
      } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !selecting) {
        setPicked(date);
        onOpen(date);
      }
      last.current = date;
    },
    [ok, span, selecting, toggle, onOpen]
  );

  const bind = useCallback(
    (date: string) => ({
      onClick: (e: MouseEvent<HTMLElement>) => click(date, e),
      onContextMenu: (e: MouseEvent<HTMLElement>) => {
        e.preventDefault();
        clearPress();
        // Keyboard (Shift+F10 / the menu key) has no pointer position: open at the day.
        onMenu(date, { el: e.clientX || e.clientY ? null : e.currentTarget, x: e.clientX, y: e.clientY }, sel);
      },
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        dragged.current = false;
        pressed.current = false;
        if (e.pointerType === "touch") {
          const el = e.currentTarget;
          press.current = {
            x: e.clientX,
            y: e.clientY,
            t: setTimeout(() => {
              pressed.current = true;
              press.current = null;
              onMenu(date, { el, x: 0, y: 0 }, sel);
            }, 500),
          };
          return;
        }
        if (e.button !== 0 || !ok(date)) return;
        drag.current = { start: date, base: e.ctrlKey || e.metaKey || selecting ? new Set(sel) : new Set(), moved: false };
      },
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        const g = drag.current;
        if (!g || !(e.buttons & 1) || !ok(date)) return;
        if (date !== g.start) g.moved = true;
        if (g.moved) {
          setSel(new Set([...g.base, ...span(g.start, date)]));
          last.current = date;
        }
      },
      onPointerUp: clearPress,
      onPointerLeave: clearPress,
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          click(date, e);
        }
      },
    }),
    [click, ok, onMenu, selecting, sel, span]
  );

  const more = useCallback((date: string, el: HTMLElement) => onMenu(date, { el, x: 0, y: 0 }, sel), [onMenu, sel]);

  const clear = useCallback(() => {
    setSel(new Set());
    setSelecting(false);
  }, []);

  const input: DayInput = { sel, picked, selecting, bind, more };
  return { input, sel, setSel, picked, setPicked, selecting, setSelecting, toggle, clear, ok, span };
}
