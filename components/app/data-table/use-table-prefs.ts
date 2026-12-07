"use client";

import { useCallback, useSyncExternalStore } from "react";
import { normalizeHidden, normalizeOrder } from "./order";
import type { Density } from "./types";

/**
 * Column order, hidden columns and density, per table, in this browser's
 * localStorage only (owner): key "aw-table:<tableId>". Nothing goes to the
 * server. `ready` is false on the server and while the page hydrates, because
 * the server cannot read localStorage: the table waits for it, so the columns
 * never show in the default order first and then jump.
 */
type Stored = { order?: string[]; hidden?: string[]; density?: Density; version?: number };

const keyOf = (tableId: string) => `aw-table:${tableId}`;
const CHANGE = "aw-table-prefs";
const SERVER = "\u0000server";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

function read(tableId: string): string {
  try {
    return window.localStorage.getItem(keyOf(tableId)) ?? "";
  } catch {
    return "";
  }
}

function write(tableId: string, value: Stored | null): boolean {
  try {
    if (value) window.localStorage.setItem(keyOf(tableId), JSON.stringify(value));
    else window.localStorage.removeItem(keyOf(tableId));
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch {
    // Private mode or full storage: the change stays for this visit only.
    return false;
  }
}

export function useTablePrefs(tableId: string, defaults: string[], defaultHidden: string[] = []) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(tableId),
    () => SERVER
  );
  const ready = raw !== SERVER;
  let stored: Stored = {};
  if (ready && raw) {
    try {
      stored = JSON.parse(raw) as Stored;
    } catch {
      stored = {};
    }
  }
  const order = normalizeOrder(stored.order, defaults);
  // Nothing saved yet: the columns hidden by default. A saved list (even empty) wins.
  const hidden = normalizeHidden(stored.hidden ?? defaultHidden, defaults);
  const density = stored.density === "compact" || stored.density === "comfortable" ? stored.density : null;

  /** Saves at once. Resolves false only if the browser refused to store it. */
  const update = useCallback(
    (patch: Partial<Pick<Stored, "order" | "hidden" | "density">>) => {
      let current: Stored = {};
      try {
        current = JSON.parse(read(tableId) || "{}") as Stored;
      } catch {
        current = {};
      }
      return Promise.resolve(write(tableId, { ...current, ...patch, version: 1 }));
    },
    [tableId]
  );

  /** "Reset order": the table goes back to its defaults (order, hidden, density). */
  const reset = useCallback(() => void write(tableId, null), [tableId]);

  return { ready, order, hidden, density, update, reset };
}
