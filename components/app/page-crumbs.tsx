"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Crumb } from "@/lib/nav";

// A page can name its own last breadcrumbs (e.g. a product's name, known only after
// it loads): "Workspace › Products › Ourika valley day trip › Calendar". The top bar
// shows them in place of the fixed words ("Product") while that page is open.

type State = { path: string; tail: Crumb[] } | null;
let state: State = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** In a page: the crumbs after the menu entry (null = the usual ones). */
export function usePageCrumbs(tail: Crumb[] | null) {
  const key = JSON.stringify(tail);
  useEffect(() => {
    if (!tail) return;
    const mine = { path: window.location.pathname, tail };
    state = mine;
    emit();
    return () => {
      if (state === mine) {
        state = null;
        emit();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** In the top bar: this page's own crumbs, if it set them. */
export function usePageCrumbTail(pathname: string): Crumb[] | null {
  const s = useSyncExternalStore(subscribe, () => state, () => null);
  return s && s.path === pathname ? s.tail : null;
}
