"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import {
  applyPrefs,
  DEFAULT_PREFS,
  LEGACY_THEME_KEY,
  normalizePrefs,
  PREFS_CHANNEL,
  toRequest,
  writePrefsCookie,
  type PrefKey,
  type Preferences,
} from "@/lib/preferences";

/** The page sections, for the "Saved" / error line next to the right title. */
export type PrefSection = "colour" | "layout" | "text" | "comfort";

type AnyKey = PrefKey | "reduceMotion" | "activeMarker" | "menuOpenOnHover" | "stickyHeaders" | "showTooltips" | "showNavCounts";

const SECTION_OF: Record<AnyKey, PrefSection> = {
  theme: "colour",
  template: "colour",
  accent: "colour",
  shape: "layout",
  sidebar: "layout",
  font: "text",
  textSize: "text",
  density: "comfort",
  reduceMotion: "comfort",
  activeMarker: "comfort",
  menuOpenOnHover: "comfort",
  stickyHeaders: "comfort",
  showTooltips: "comfort",
  showNavCounts: "comfort",
};

export type SaveStatus = { section: PrefSection; state: "saved" | "error" } | null;

type PrefsContext = {
  prefs: Preferences;
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  /** Several fields in one save (e.g. a template resets the accent to "auto"). */
  setPrefs: (patch: Partial<Preferences>) => void;
  /** "Reset to defaults" (after the confirm dialog). */
  reset: () => void;
  status: SaveStatus;
};

// Outside the app (login pages): the defaults, nothing to save.
const Context = createContext<PrefsContext>({
  prefs: DEFAULT_PREFS,
  setPref: () => {},
  setPrefs: () => {},
  reset: () => {},
  status: null,
});

export const usePrefs = () => useContext(Context);

const SAVE_DELAY_MS = 400;
const SAVED_HINT_MS = 2000;

/**
 * Holds the account's preferences. A change applies at once (page, cookie,
 * other tabs), then ONE PUT goes out after 400ms of calm. Only the newest
 * answer counts. On error everything goes back to the last saved state.
 */
export function PreferencesProvider({ initial, children }: { initial: Preferences; children: ReactNode }) {
  const [prefs, setPrefsState] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>(null);
  const confirmed = useRef(initial);
  const latest = useRef(initial);
  const pending = useRef<Preferences | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hint = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);

  // Server truth on load: keep the cookie copy in step, retire the old per-browser theme.
  useEffect(() => {
    writePrefsCookie(initial);
    try {
      localStorage.removeItem(LEGACY_THEME_KEY);
    } catch {
      // No storage: nothing to clean.
    }
  }, [initial]);

  // Another tab changed something: follow it (ThemeSync already repainted).
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const ch = new BroadcastChannel(PREFS_CHANNEL);
    channel.current = ch;
    ch.onmessage = (event) => {
      const next = normalizePrefs(event.data);
      confirmed.current = next;
      latest.current = next;
      setPrefsState(next);
    };
    return () => {
      ch.close();
      channel.current = null;
    };
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (hint.current) clearTimeout(hint.current);
    },
    []
  );

  const show = useCallback((next: Preferences) => {
    latest.current = next;
    setPrefsState(next);
    applyPrefs(next);
    writePrefsCookie(next);
    channel.current?.postMessage(next);
  }, []);

  const save = useCallback(
    (next: Preferences, section: PrefSection) => {
      show(next);
      setStatus(null);
      if (hint.current) clearTimeout(hint.current);
      pending.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        const body = pending.current;
        if (!body) return;
        const mine = ++seq.current;
        try {
          const raw = await api<Record<string, unknown>>("/me/preferences", {
            method: "PUT",
            body: toRequest(body),
          });
          const saved = normalizePrefs(raw);
          if (mine !== seq.current) return; // a newer change is on its way
          confirmed.current = saved;
          writePrefsCookie(saved);
          setStatus({ section, state: "saved" });
          hint.current = setTimeout(() => setStatus(null), SAVED_HINT_MS);
        } catch {
          if (mine !== seq.current) return;
          show(confirmed.current);
          setStatus({ section, state: "error" });
        }
      }, SAVE_DELAY_MS);
    },
    [show]
  );

  const setPref = useCallback<PrefsContext["setPref"]>(
    (key, value) => save({ ...latest.current, [key]: value }, SECTION_OF[key as AnyKey] ?? "colour"),
    [save]
  );

  const setPrefs = useCallback<PrefsContext["setPrefs"]>(
    (patch) => {
      const first = Object.keys(patch)[0] as AnyKey | undefined;
      save({ ...latest.current, ...patch }, (first && SECTION_OF[first]) ?? "colour");
    },
    [save]
  );

  const reset = useCallback(() => save(DEFAULT_PREFS, "comfort"), [save]);

  const value = useMemo(() => ({ prefs, setPref, setPrefs, reset, status }), [prefs, setPref, setPrefs, reset, status]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
