"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Root cause of "New … opens with the last one's fields" (batch-5 §1): Next keeps visited pages
 * mounted but hidden (React Activity), so going back to /…/new shows the SAME component with its old
 * state. This number changes each time the screen is HIDDEN (Activity runs the layout effect's cleanup
 * then), so the hidden copy is rebuilt empty before it is shown again: use it as a `key` (a new screen
 * starts empty, an edit screen loads its record again). Changing it on hide, not on show, matters: on
 * show Activity would first run the old tree's effects again, and some (the Leaflet maps) crash when
 * started twice on the same element.
 */
export function useFreshKey(): number {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((k) => k + 1), []);
  return key;
}

/** Wrap a new / edit screen: it starts again (empty, or the record loaded again) each time it is shown. */
export function FreshOnShow({ children }: { children: ReactNode }) {
  const key = useFreshKey();
  return <Fragment key={key}>{children}</Fragment>;
}
