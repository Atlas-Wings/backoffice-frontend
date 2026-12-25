"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";

/** The workspace appearance (owner only): design/workspace-appearance/api-contract.md. */
const APPEARANCE_PATH = "/settings/appearance";

/** The only page that changes preferences (staged there). */
const GENERAL_PATH = "/settings/general";
import {
  applyPrefs,
  rememberAccent,
  DEFAULT_PREFS,
  LEGACY_THEME_KEY,
  normalizePrefs,
  PREFS_CHANNEL,
  knowsCustomAccents,
  knowsProductTabs,
  knowsOptionsAccordion,
  knowsSubMenuHover,
  knowsNavCountModules,
  toRequest,
  writePrefsCookie,
  type PrefKey,
  type Preferences,
} from "@/lib/preferences";

/** The page sections, for the "Saved" / error line next to the right title. */
export type PrefSection = "colour" | "layout" | "text" | "comfort";

type AnyKey = PrefKey | "accent" | "customAccents" | "reduceMotion" | "activeMarker" | "menuOpenOnHover" | "subMenuOpenOnHover" | "productTabs" | "optionsAccordion" | "stickyHeaders" | "showTooltips" | "showNavCounts" | "navCountModules";

const SECTION_OF: Record<AnyKey, PrefSection> = {
  theme: "colour",
  template: "colour",
  accent: "colour",
  customAccents: "colour",
  shape: "layout",
  sidebar: "layout",
  font: "text",
  textSize: "text",
  density: "comfort",
  reduceMotion: "comfort",
  activeMarker: "comfort",
  menuOpenOnHover: "comfort",
  subMenuOpenOnHover: "comfort",
  productTabs: "comfort",
  optionsAccordion: "comfort",
  stickyHeaders: "comfort",
  showTooltips: "comfort",
  showNavCounts: "comfort",
  navCountModules: "comfort",
};

export type SaveStatus = { section: PrefSection; state: "saved" | "error" } | null;

/** Every field the page can change (for the "N changes not saved" list). */
export type PrefField = AnyKey;
export const PREF_FIELDS = Object.keys(SECTION_OF) as PrefField[];

type PrefsContext = {
  /** The account's SAVED values: what the whole app uses (theme, accent, menu…). */
  prefs: Preferences;
  /** Settings › General's selections (saved values + changes not saved yet). Not applied to the app. */
  draft: Preferences;
  /** Fields whose selection differs from the saved value (compared as values, not clicks). */
  changed: PrefField[];
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  /** Several fields at once (e.g. a template resets the accent to "auto"). */
  setPrefs: (patch: Partial<Preferences>) => void;
  /** "Reset to defaults": selections only, like any change. */
  reset: () => void;
  /** Selections back to the saved values. */
  discard: () => void;
  /** ONE PUT with the selections, then the app takes them; throws on error (the page shows it). */
  commit: () => Promise<void>;
  status: SaveStatus;
  /** The backend stores "Open sub-menus on hover" (it sends the field back); else the switch is off and locked. */
  subMenuHoverKnown: boolean;
  /** The backend stores the per-item counters (it sends navCountModules back); else the boxes are locked. */
  navCountsKnown: boolean;
  /** The backend stores "Product page in tabs" (it sends productTabs back); else the switch is off and locked. */
  productTabsKnown: boolean;
  /** The backend stores "One option open at a time" (it sends optionsAccordion back); else the switch shows the default and is locked. */
  optionsAccordionKnown: boolean;
};

/** One shape for comparing: normalized, saved colours as a set (order and doubles don't count). */
const canonical = (p: Preferences) => {
  const n = normalizePrefs(p);
  return { ...n, customAccents: [...n.customAccents].sort() };
};
const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Outside the app (login pages): the defaults, nothing to save.
const Context = createContext<PrefsContext>({
  prefs: DEFAULT_PREFS,
  draft: DEFAULT_PREFS,
  changed: [],
  setPref: () => {},
  setPrefs: () => {},
  reset: () => {},
  discard: () => {},
  commit: async () => {},
  status: null,
  subMenuHoverKnown: false,
  navCountsKnown: false,
  productTabsKnown: false,
  optionsAccordionKnown: false,
});

export const usePrefs = () => useContext(Context);

/**
 * Holds the account's preferences. Owner (Settings › General): picking an option
 * only changes the page's SELECTION (draft); the app keeps the saved look (no
 * live preview) until commit() — the page's "Save changes" — sends ONE PUT and
 * applies it (this tab, the cookie copy, the other tabs). discard() resets the
 * selections.
 */
export function PreferencesProvider({
  initial,
  customAccentsKnown = true,
  subMenuHoverKnown = false,
  navCountsKnown = false,
  productTabsKnown = false,
  optionsAccordionKnown = false,
  children,
}: {
  initial: Preferences;
  /** The backend sends customAccents (saved colours); an older one refuses the field, so it is not sent. */
  customAccentsKnown?: boolean;
  /** The backend sends subMenuOpenOnHover; an older one refuses the field, so it is not sent. */
  subMenuHoverKnown?: boolean;
  /** The backend sends navCountModules; an older one refuses the field, so it is not sent. */
  navCountsKnown?: boolean;
  /** The backend sends productTabs; an older one refuses the field, so it is not sent. */
  productTabsKnown?: boolean;
  /** The backend sends optionsAccordion; an older one refuses the field, so it is not sent. */
  optionsAccordionKnown?: boolean;
  children: ReactNode;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraftState] = useState(initial);
  const withCustom = useRef(customAccentsKnown);
  const [withSubHover, setWithSubHover] = useState(subMenuHoverKnown);
  const withSubHoverRef = useRef(subMenuHoverKnown);
  const [withNavCounts, setWithNavCounts] = useState(navCountsKnown);
  const withNavCountsRef = useRef(navCountsKnown);
  const [withProductTabs, setWithProductTabs] = useState(productTabsKnown);
  const withProductTabsRef = useRef(productTabsKnown);
  const [withOptionsAccordion, setWithOptionsAccordion] = useState(optionsAccordionKnown);
  const withOptionsAccordionRef = useRef(optionsAccordionKnown);
  const latest = useRef(initial);
  const savedRef = useRef(initial);
  const channel = useRef<BroadcastChannel | null>(null);

  // Server truth wins on every load: the account's workspace look is applied before paint
  // (even if this browser's cookie copy is old or missing), then the cookie copy follows.
  useLayoutEffect(() => {
    applyPrefs(initial);
  }, [initial]);
  useEffect(() => {
    writePrefsCookie(initial);
    rememberAccent(initial.accent);
    try {
      localStorage.removeItem(LEGACY_THEME_KEY);
    } catch {
      // No storage: nothing to clean.
    }
  }, [initial]);

  // Another tab saved something: follow it (ThemeSync already repainted).
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const ch = new BroadcastChannel(PREFS_CHANNEL);
    channel.current = ch;
    ch.onmessage = (event) => {
      const next = normalizePrefs(event.data);
      rememberAccent(next.accent);
      savedRef.current = next;
      latest.current = next;
      setSaved(next);
      setDraftState(next);
    };
    return () => {
      ch.close();
      channel.current = null;
    };
  }, []);

  /** A selection only (the app does not change). */
  const select = useCallback((next: Preferences) => {
    latest.current = next;
    setDraftState(next);
  }, []);

  const setPref = useCallback<PrefsContext["setPref"]>((key, value) => select({ ...latest.current, [key]: value }), [select]);
  const setPrefs = useCallback<PrefsContext["setPrefs"]>((patch) => select({ ...latest.current, ...patch }), [select]);
  const reset = useCallback(() => select({ ...DEFAULT_PREFS, customAccents: latest.current.customAccents }), [select]);
  const discard = useCallback(() => select(savedRef.current), [select]);

  const commit = useCallback(async () => {
    const body = latest.current;
    const raw = await api<Record<string, unknown>>(APPEARANCE_PATH, { method: "PUT", body: toRequest(body, withCustom.current, withSubHoverRef.current, withNavCountsRef.current, withProductTabsRef.current, withOptionsAccordionRef.current) });
    withCustom.current = knowsCustomAccents(raw);
    withSubHoverRef.current = knowsSubMenuHover(raw);
    setWithSubHover(withSubHoverRef.current);
    withNavCountsRef.current = knowsNavCountModules(raw);
    setWithNavCounts(withNavCountsRef.current);
    withProductTabsRef.current = knowsProductTabs(raw);
    setWithProductTabs(withProductTabsRef.current);
    withOptionsAccordionRef.current = knowsOptionsAccordion(raw);
    setWithOptionsAccordion(withOptionsAccordionRef.current);
    const next = normalizePrefs(raw);
    savedRef.current = next;
    setSaved(next);
    // Now the app takes it: this tab, the cookie copy (first paint), the other tabs.
    applyPrefs(next);
    writePrefsCookie(next);
    rememberAccent(next.accent);
    channel.current?.postMessage(next);
    // A newer selection made while saving stays; otherwise show what the server kept.
    if (sameValue(latest.current, body)) select(next);
  }, [select]);

  // Leaving Settings › General (any way, e.g. a menu link) drops the selections.
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== GENERAL_PATH && !sameValue(latest.current, savedRef.current)) select(savedRef.current);
  }, [pathname, select]);

  const changed = useMemo(() => {
    const a = canonical(draft);
    const b = canonical(saved);
    return PREF_FIELDS.filter((k) => !sameValue(a[k], b[k]));
  }, [draft, saved]);

  const value = useMemo(
    () => ({ prefs: saved, draft, changed, setPref, setPrefs, reset, discard, commit, status: null, subMenuHoverKnown: withSubHover, navCountsKnown: withNavCounts, productTabsKnown: withProductTabs, optionsAccordionKnown: withOptionsAccordion }),
    [saved, draft, changed, setPref, setPrefs, reset, discard, commit, withSubHover, withNavCounts, withProductTabs, withOptionsAccordion]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
