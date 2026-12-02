"use client";

import { useLayoutEffect } from "react";

// How many fill pages are shown right now (a new one mounts before the old one hides).
let shown = 0;

/**
 * Sets <html data-aw-fill-on> while this fill page is shown (see fill.css).
 * Layout effects clean up when the page unmounts or Next hides it (Activity),
 * so a hidden fill page never locks scrolling on another page.
 */
export function FillFlag() {
  useLayoutEffect(() => {
    shown += 1;
    document.documentElement.setAttribute("data-aw-fill-on", "");
    return () => {
      shown = Math.max(0, shown - 1);
      if (shown === 0) document.documentElement.removeAttribute("data-aw-fill-on");
    };
  }, []);
  return null;
}
