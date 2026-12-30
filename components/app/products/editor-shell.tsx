"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { IconChevronDown, IconDanger } from "@/components/app/icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { usePrefs } from "@/components/app/preferences-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconArrowRight, IconSections } from "./icons";
import type { SectionIcon } from "./product-fields";

// The product editors' shell (day trip and transfer, owner: the same page behaviour). Sections are <Card id> blocks
// (`#sec-<id>`, data-section). Settings › General › "Product page in tabs" (prefs.productTabs):
// - on: one section at a time, kept in ?section= (a reload opens it again); a fixed frame on desktop + tablet (the
//   header, the section menu, the footer with Previous / Next and the save bar stay put; only the content scrolls:
//   shell.css, [data-aw-product-tabs] and [data-aw-tab-scroll]);
// - off: one long page, the menu follows the scroll and a click scrolls to the section.
// Phones: section chips under the top bar.

export type ShellSection<I extends string> = { id: I; label: string; icon: SectionIcon };
export type Spy<I extends string> = { current: I; jump: (id: I) => void };

// How many tab-mode editors are shown right now (a new one mounts before the old one hides).
let tabsShown = 0;

/**
 * Sets <html data-aw-tabs-on> while a tab-mode product editor (or its loader) is really shown (shell.css: the fixed
 * frame). Not a plain :has([data-aw-product-tabs]): Next keeps visited pages mounted but hidden (React Activity,
 * cacheComponents), so a hidden editor locked the scroll of the next page (owner: "Form settings gets stuck").
 * Layout effects clean up when the page unmounts or Next hides it. The same fix as fill.css / FillFlag.
 */
export function TabsFlag() {
  useLayoutEffect(() => {
    tabsShown += 1;
    document.documentElement.setAttribute("data-aw-tabs-on", "");
    return () => {
      tabsShown = Math.max(0, tabsShown - 1);
      if (tabsShown === 0) document.documentElement.removeAttribute("data-aw-tabs-on");
    };
  }, []);
  return null;
}

/** The page's scroll box (the app shell may scroll an inner box, not the window). */
export function scrollBox(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement as HTMLElement;
}

/**
 * Unsaved changes: the browser asks on reload / close / a typed address, and every link inside the app (menu,
 * breadcrumbs, ← Products) calls `onLeave(href)` instead of leaving (the page shows "Leave without saving?").
 * Not a page change: "#" links (Leaflet's map controls), in-page anchors, a link to this same page, map clicks.
 */
export function useLeaveGuard(dirty: boolean, onLeave: (href: string) => void) {
  const leave = useRef(onLeave);
  useEffect(() => {
    leave.current = onLeave;
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || a.hasAttribute("download")) return;
      const raw = a.getAttribute("href") ?? "";
      if (raw.startsWith("#") || a.closest(".leaflet-container")) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      e.preventDefault();
      e.stopPropagation();
      leave.current(a.pathname + a.search);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}

/** Space between the sticky bars and a section's top after a jump. */
const GAP = 12;

/**
 * The sticky bars over the page: the app's top bar (its real height) and, on phones, the
 * section chips under it. `offset` = where a section's top lands after a menu click.
 */
export function useTopOffset() {
  const chipsRef = useRef<HTMLElement>(null);
  const [m, setM] = useState({ header: 64, chips: 0 });
  useEffect(() => {
    const bar = () => [...document.querySelectorAll("header")].find((e) => getComputedStyle(e).position === "sticky") ?? null;
    const measure = () => {
      const h = bar();
      const header = h ? Math.round(h.getBoundingClientRect().height) : 0;
      const c = chipsRef.current;
      const chips = c && c.offsetParent ? Math.round(c.getBoundingClientRect().height) : 0;
      setM((p) => (p.header === header && p.chips === chips ? p : { header, chips }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    const h = bar();
    if (h) ro.observe(h);
    if (chipsRef.current) ro.observe(chipsRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return { ...m, offset: m.header + m.chips + GAP, chipsRef };
}

/**
 * The reading line: a section is "on screen" once its top passed it. It sits just under
 * the sticky bars (the same offset a menu click scrolls to). Near the end of the page the
 * line slides down to the bottom of the view, so the sections that can't scroll up to it
 * are still picked one by one.
 */
const lineOf = (box: HTMLElement, offset: number) => {
  const top = box === document.scrollingElement ? 0 : box.getBoundingClientRect().top;
  const h = box === document.scrollingElement ? window.innerHeight : box.clientHeight;
  const base = Math.min(offset + 24, h * 0.5);
  const room = h - base;
  const left = Math.max(0, box.scrollHeight - h - box.scrollTop);
  return top + base + Math.max(0, room - left);
};

/**
 * One long page: which section is on screen (the last one whose top passed the reading line; at the
 * bottom, the last section). A click in the menu wins until the user scrolls by hand (wheel, touch, keys).
 */
export function useSectionSpy<I extends string>(sections: readonly ShellSection<I>[], offset: number, enabled = true): Spy<I> {
  const [current, setCurrent] = useState<I>(sections[0].id);
  const pinned = useRef<I | null>(null);
  const off = useRef(offset);
  const list = useRef(sections);
  useEffect(() => {
    off.current = offset;
    list.current = sections;
  }, [offset, sections]);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) return;
      const secs = list.current;
      const els = secs.map((s) => document.getElementById(`sec-${s.id}`)).filter(Boolean) as HTMLElement[];
      if (!els.length) return;
      const box = scrollBox(els[0]);
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
      if (atEnd && box.scrollTop > 0) return setCurrent(secs[secs.length - 1].id);
      const line = lineOf(box, off.current);
      let on: I = secs[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) on = el.dataset.section as I;
      setCurrent(on);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    // The user scrolls by hand: the clicked item lets go.
    const release = () => {
      if (!pinned.current) return;
      pinned.current = null;
      onScroll();
    };
    const keys = (e: KeyboardEvent) => ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key) && release();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchstart", release, { passive: true });
    window.addEventListener("keydown", keys);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
      window.removeEventListener("keydown", keys);
    };
  }, [enabled]);
  const jump = useCallback((id: I) => {
    pinned.current = id;
    setCurrent(id);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return { current, jump };
}

/**
 * Tab mode: the current section, kept in ?section= (a reload opens it again). A switch puts the
 * content back at its top.
 */
export function useSectionTab<I extends string>(sections: readonly ShellSection<I>[]): Spy<I> {
  const first = sections[0].id;
  const [current, setCurrent] = useState<I>(() => {
    const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("section");
    return (sections.find((s) => s.id === v)?.id ?? first) as I;
  });
  const jump = useCallback(
    (id: I) => {
      setCurrent(id);
      const url = new URL(window.location.href);
      if (id === first) url.searchParams.delete("section");
      else url.searchParams.set("section", id);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      // Desktop + tablet: the tab's own scroll box (fixed frame); phones: the page.
      const box = document.querySelector<HTMLElement>("[data-aw-tab-scroll]");
      if (box && box.scrollHeight > box.clientHeight) box.scrollTo({ top: 0 });
      const el = document.getElementById(`sec-${id}`);
      if (el) scrollBox(el).scrollTo({ top: 0 });
    },
    [first]
  );
  return { current, jump };
}

/**
 * Both modes, the way the day-trip editor runs them: `tabs` (the user's setting), `nav` (the menu's spy or tab),
 * `only(id)` (the wrapper class of a section: hidden when another tab is on; sections stay mounted so nothing
 * typed is lost) and `top` (the sticky bars' size, for --sec-offset and the phone chips).
 */
export function useEditorNav<I extends string>(sections: readonly ShellSection<I>[]) {
  const top = useTopOffset();
  const tabs = usePrefs().prefs.productTabs;
  const spy = useSectionSpy(sections, top.offset, !tabs);
  const tab = useSectionTab(sections);
  const nav = tabs ? tab : spy;
  const only = (id: I) => (tabs && tab.current !== id ? "hidden" : "contents");
  return { tabs, nav, only, top };
}

/**
 * Tab mode: "← Previous" and "Next: <section> →" in a footer the FULL width of the page area (owner), under the
 * content and the section menu: Previous at the far left, Next at the far right. Owner: Next = primary (the accent
 * colour), Previous = secondary; same size, icons kept. First section: no Previous; last: no Next.
 */
export function TabSteps<I extends string>({ sections, current, jump }: { sections: readonly ShellSection<I>[]; current: I; jump: (id: I) => void }) {
  const at = sections.findIndex((x) => x.id === current);
  const prev = at > 0 ? sections[at - 1] : null;
  const next = at >= 0 && at < sections.length - 1 ? sections[at + 1] : null;
  if (!prev && !next) return null;
  return (
    <nav aria-label="Sections, one by one" className="mt-4 flex items-center justify-between gap-2 border-t pt-4">
      {prev ? (
        <Button variant="secondary" onClick={() => jump(prev.id)} aria-label={`Previous: ${prev.label}`}>
          <IconArrowLeft />
          Previous
        </Button>
      ) : (
        <span aria-hidden />
      )}
      {next ? (
        <Button onClick={() => jump(next.id)} className="max-w-full min-w-0">
          <span className="truncate">Next: {next.label}</span>
          <IconArrowRight />
        </Button>
      ) : (
        <span aria-hidden />
      )}
    </nav>
  );
}

/** The section menu (v2, owner reference): no card, a title + fold, items on a thin guide line, ⚠ N on errors. */
export function SectionNav<I extends string>({ sections, bad, spy: { current, jump }, title = "Sections" }: { sections: readonly ShellSection<I>[]; bad: Partial<Record<I, number>>; spy: Spy<I>; title?: string }) {
  const [open, setOpen] = useState(true);
  return (
    <nav aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) px-1 text-[calc(var(--aw-px)*13)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconSections className="size-4" />
        <span className="flex-1 text-left">{title}</span>
        <IconChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="mt-1 ml-[calc(var(--aw-px)*9)] border-l">
          {sections.map((s) => {
            const Icon = s.icon;
            const on = current === s.id;
            return (
              <li key={s.id} className="relative">
                {on && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-px w-0.5 rounded-full bg-foreground" />}
                <button
                  type="button"
                  onClick={() => jump(s.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) pr-1 pl-4 text-left text-[calc(var(--aw-px)*13)] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    on ? "font-medium text-foreground" : "text-muted-foreground"
                  )}
                >
                  <Icon className="size-4" strong={on} />
                  <Truncate text={s.label} className="min-w-0 flex-1" />
                  {bad[s.id] ? (
                    <span aria-label={`${bad[s.id]} to fix`} className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*12)] font-semibold text-destructive tabular-nums">
                      <IconDanger className="size-3.5" />
                      {bad[s.id]}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

/** Phones: the sections as chips under the app's top bar (the row scrolls sideways). */
export function SectionChips<I extends string>({ sections, bad, spy: { current, jump }, top, chipsRef }: { sections: readonly ShellSection<I>[]; bad: Partial<Record<I, number>>; spy: Spy<I>; top: number; chipsRef: RefObject<HTMLElement | null> }) {
  // Keep the active chip in view.
  useEffect(() => {
    const nav = chipsRef.current;
    const on = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !on || !nav.offsetParent) return;
    nav.scrollTo({ left: on.offsetLeft - 16, behavior: "smooth" });
  }, [current, chipsRef]);
  return (
    <nav ref={chipsRef} aria-label="Sections" style={{ top }} className="sticky z-10 -mx-4 mb-3 no-scrollbar flex gap-1.5 overflow-x-auto bg-background/95 px-4 py-2 backdrop-blur md:hidden">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => jump(s.id)}
          aria-current={current === s.id ? "true" : undefined}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap",
            current === s.id ? "border-foreground bg-foreground font-medium text-background" : "bg-card text-muted-foreground"
          )}
        >
          {s.label}
          {bad[s.id] ? <i aria-label="Has errors" className="size-1.5 rounded-full bg-destructive" /> : null}
        </button>
      ))}
    </nav>
  );
}

/**
 * The editor's frame under its header: phone chips, then the content (left) and the section menu (right, sticky;
 * `aside` under it), then, in tab mode, the full-width footer (Previous / Next) and the save bar.
 */
export function EditorFrame<I extends string>({
  sections,
  editor: { tabs, nav, top },
  bad,
  navTitle,
  aside,
  saveBar,
  children,
}: {
  sections: readonly ShellSection<I>[];
  editor: ReturnType<typeof useEditorNav<I>>;
  bad: Partial<Record<I, number>>;
  navTitle?: string;
  aside?: ReactNode;
  /** Shown under the footer in tab mode (one-page mode: the page puts it where it wants). */
  saveBar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      {tabs && <TabsFlag />}
      <SectionChips sections={sections} bad={bad} spy={nav} top={top.header} chipsRef={top.chipsRef} />
      <div className={cn("grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*200)] max-md:grid-cols-1", tabs && "md:min-h-0 md:flex-1 md:items-stretch")}>
        <div className={cn("flex min-w-0 flex-col", tabs && "md:min-h-0")}>
          <div
            data-aw-tab-scroll={tabs || undefined}
            className={cn("flex min-w-0 flex-col gap-(--aw-section-gap)", tabs && "md:-mt-1 md:-ml-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain md:pt-1 md:pr-3 md:pb-6 md:pl-1 md:[scrollbar-gutter:stable]")}
          >
            {children}
          </div>
        </div>
        <div className="sticky top-4 flex flex-col gap-5 self-start max-md:hidden">
          <SectionNav sections={sections} bad={bad} spy={nav} title={navTitle} />
          {aside}
        </div>
      </div>
      {tabs && <TabSteps sections={sections} current={nav.current} jump={nav.jump} />}
      {tabs && saveBar}
    </>
  );
}
