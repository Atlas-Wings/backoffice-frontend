"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { count } from "@/components/app/config/kit";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconChevronDown, IconDanger, IconInfo, IconLoadError, IconRefresh, IconSuccess } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { ApiError, errorMessage } from "@/lib/api";
import { IMAGES_MAX, euro, imageError, optionPath, pathText, productsApi, type Product, type ProductOptions } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconAddSquare, IconArrowLeft, IconBadge, IconCalendarB, IconCard, IconChart, IconDocument, IconGallery, IconLayer, IconPeople, IconSections, IconShield, IconStar, IconTickSquare } from "./icons";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { useLoad } from "./parts";
import { SECTIONS, changedParts, emptyProduct, imageItems, problems, sectionOf, serverProblems, toBody, toDraft, type Draft, type ImageItem, type Problems, type SectionId } from "./product-model";
import { type SetDraft } from "./product-fields";
import { OptionsSection } from "./product-options";
import {
  CancelPickupSection,
  CapacitySection,
  DepositSection,
  ExtrasSection,
  HighlightsSection,
  ImagesSection,
  IncludedSections,
  InfoSection,
  KnowSection,
  PeopleSection,
  TrustSection,
  fileItems,
} from "./product-sections";

const SECTION_ICONS: Record<SectionId, typeof IconGallery> = {
  info: IconGallery,
  highlights: IconStar,
  options: IconLayer,
  people: IconPeople,
  included: IconTickSquare,
  know: IconDocument,
  trust: IconBadge,
  cancel: IconShield,
  capacity: IconChart,
  deposit: IconCard,
  extras: IconAddSquare,
};

/**
 * Product create / edit (design/products/v2, layout A, owner approved): its own page.
 * One long page of cards, a sticky section menu on the RIGHT (chips on phones).
 * Nothing saves by itself: the sticky bar "N changes not saved · Discard · Save".
 * Images go up at once (a saved product only); their order and removals wait for Save.
 * Leaving with changes asks first (links, ← Products, reload, close).
 */
export function ProductEditor({ id, loading: forceLoading }: { id: string | null; loading?: boolean }) {
  const router = useRouter();
  const isNew = id === null;
  const options = useLoad<ProductOptions>(() => (forceLoading ? new Promise<never>(() => {}) : productsApi.options()));
  const product = useLoad<Product>(() => (forceLoading ? new Promise<never>(() => {}) : isNew ? productsApi.options().then((o) => emptyProduct(o.peopleTypes)) : productsApi.get(id)), [id]);

  if (product.loadError instanceof ApiError && product.loadError.status === 404)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[12.5px]">
        <IconLoadError className="mb-1 size-10 text-muted-foreground" />
        <b className="text-[13.5px] font-semibold">This product does not exist</b>
        <p className="mb-2 max-w-sm text-muted-foreground">It may have been deleted.</p>
        <Button variant="outline" onClick={() => router.push("/products")}>
          <IconArrowLeft />
          Products
        </Button>
      </div>
    );
  if (product.error || options.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[12.5px]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[13.5px] font-semibold">Could not load the product</b>
        <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer.</p>
        <Button
          variant="outline"
          onClick={() => {
            product.reload();
            options.reload();
          }}
        >
          <IconRefresh />
          Try again
        </Button>
      </div>
    );
  if (!product.data || !options.data) return <EditorSkeleton isNew={isNew} />;
  return <Editor key={product.data.id || "new"} product={product.data} options={options.data} isNew={isNew} />;
}

function Editor({ product, options, isNew }: { product: Product; options: ProductOptions; isNew: boolean }) {
  const router = useRouter();
  const defs = options.peopleTypes;
  const roots = options.categories;
  const [saved, setSaved] = useState<Product>(product);
  const savedDraft = useMemo(() => toDraft(saved, options), [saved, options]);
  const [draft, setDraftState] = useState<Draft>(savedDraft);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [server, setServer] = useState<Problems>({});
  const [done, setDone] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);

  const changed = useMemo(() => new Set(changedParts(draft, savedDraft)), [draft, savedDraft]);
  const n = changed.size;
  const dirty = n > 0;
  const all = useMemo(() => problems(draft, defs), [draft, defs]);
  const shown = useMemo(() => ({ ...server, ...(tried ? all : {}) }), [server, tried, all]);
  const badBy = useMemo(() => {
    const out: Partial<Record<SectionId, number>> = {};
    for (const k of Object.keys(shown)) {
      const s = sectionOf(k);
      out[s] = (out[s] ?? 0) + 1;
    }
    return out;
  }, [shown]);
  const badSections = SECTIONS.filter((s) => badBy[s.id]);
  const uploading = draft.images.some((i) => i.state === "uploading");

  const set: SetDraft = useCallback((key, value) => {
    setDraftState((d) => ({ ...d, [key]: typeof value === "function" ? (value as (v: Draft[typeof key]) => Draft[typeof key])(d[key]) : value }));
    setDone(null);
    setError(null);
    // A server reason goes away when its section changes.
    setServer((s) => (Object.keys(s).length ? {} : s));
  }, []);

  // Uploads go up at once: each file gets a tile with its progress (or the reason it was refused).
  const upload = useCallback(
    (files: File[]) => {
      if (!saved.id) return;
      const room = IMAGES_MAX - draft.images.filter((i) => i.state !== "bad").length;
      const { items, good } = fileItems(files.slice(0, Math.max(0, room)));
      set("images", (list) => [...list, ...items]);
      const patchImage = (key: string, change: Partial<ImageItem>) => setDraftState((d) => ({ ...d, images: d.images.map((i) => (i.key === key ? { ...i, ...change } : i)) }));
      for (const { key, file } of good) {
        productsApi.upload(saved.id, file, (pct) => patchImage(key, { pct })).then(
          (img) => {
            patchImage(key, { id: img.id, url: img.url, state: "ok" });
            // It is saved on the server already: not an unsaved change.
            setSaved((p) => ({ ...p, images: [...p.images, img] }));
          },
          (err) => patchImage(key, { state: "bad", error: imageError(err) })
        );
      }
    },
    [saved.id, draft.images, set]
  );

  // Leaving with changes asks first: reload / close / typed address…
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  // …and every link inside the app (menu, breadcrumbs, ← Products).
  useEffect(() => {
    if (!dirty) return;
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || a.hasAttribute("download")) return;
      if (a.pathname === location.pathname && a.hash) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving(a.pathname + a.search);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [dirty]);

  const go = (href: string) => (dirty ? setLeaving(href) : router.push(href));
  // The breadcrumb shows the product's name ("Workspace › Products › Ourika valley day trip").
  usePageCrumbs(saved.id ? [{ label: saved.name }] : null);

  async function save() {
    if (pending) return;
    setTried(true);
    setDone(null);
    setServer({});
    if (Object.keys(all).length) {
      const first = SECTIONS.find((s) => Object.keys(all).some((k) => sectionOf(k) === s.id));
      if (first) document.getElementById(`sec-${first.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (uploading) return;
    setPending(true);
    setError(null);
    try {
      const first = !saved.id;
      let next = await productsApi.save(saved.id || null, { ...toBody(draft, saved, defs), ...(first ? { active: true } : {}) });
      // Images: removed ones, then the new order (first = main).
      const keep = draft.images.filter((i) => i.state === "ok" && i.id).map((i) => i.id!);
      const gone = saved.images.filter((i) => !keep.includes(i.id));
      if (!first && (gone.length || JSON.stringify(keep) !== JSON.stringify(imageItems(saved.images).map((i) => i.id)))) {
        for (const im of gone) await productsApi.removeImage(next.id, im.id);
        const images = keep.length ? await productsApi.orderImages(next.id, keep) : [];
        next = { ...next, images };
      }
      setSaved(next);
      setDraftState(toDraft(next, options));
      setTried(false);
      if (first) {
        // Same page, the product's own address now (no reload: add the images next).
        window.history.replaceState(null, "", `/products/${next.id}`);
        setDone(`${next.name} is created. You can add its images now.`);
      } else setDone("Saved. The booking forms use the new settings now.");
    } catch (err) {
      const fields = serverProblems(err, draft, defs);
      setServer(fields);
      setError(Object.keys(fields).length ? "Fix the fields in red." : errorMessage(err));
    }
    setPending(false);
  }
  function discard() {
    setDraftState(savedDraft);
    setTried(false);
    setError(null);
    setServer({});
  }

  const title = saved.id ? saved.name : "New product";
  const path = saved.categoryPath.length ? saved.categoryPath.map((c) => c.name) : optionPath(roots, saved.categoryId);
  const blocked = (tried && Object.keys(all).length > 0) || Object.keys(server).length > 0;
  const props = { draft, set, issues: shown, changed };
  const spy = useSectionSpy();

  return (
    <div className="pb-24 max-md:pb-40">
      <EditorHeader
        title={title}
        meta={
          saved.id ? (
            <>
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <span className={cn("size-2 rounded-full", saved.active ? "bg-emerald-500" : "bg-muted-foreground/50")} />
                {saved.active ? "Active" : "Off"}
              </span>
              <span className="min-w-0 truncate">· {path.length ? pathText(path) : "No category"}</span>
              <span className="shrink-0">
                · {saved.options.length} {saved.options.length === 1 ? "option" : "options"}
                {saved.priceFrom != null && ` · from ${euro(saved.priceFrom)}`}
              </span>
              <span className="shrink-0">
                · {count(saved.requestCount)} {saved.requestCount === 1 ? "request" : "requests"}
              </span>
            </>
          ) : (
            <span>Not saved yet</span>
          )
        }
        onBack={() => go("/products")}
        actions={
          <>
            {saved.id && (
              <Button variant="outline" onClick={() => go(`/products/${saved.id}/calendar`)}>
                <IconCalendarB />
                Calendar
              </Button>
            )}
            <Button onClick={save} disabled={pending || (!isNew && n === 0) || uploading}>
              {pending ? (saved.id ? "Saving…" : "Creating…") : saved.id ? "Save" : "Create product"}
            </Button>
          </>
        }
      />

      {done && n === 0 && (
        <p role="status" className="mb-4 flex items-center gap-2 text-[12.5px]">
          <IconSuccess className="size-4 text-emerald-600 dark:text-emerald-400" />
          {done}
        </p>
      )}
      {blocked && (
        <p role="alert" className="mb-4 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border border-destructive/40 bg-destructive/5 px-3.5 py-3 text-[13px]">
          <IconDanger className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            <b className="font-semibold">Please check {badSections.length === 1 ? "1 section" : `${badSections.length} sections`}.</b> {badSections.map((s) => s.label).join(", ")}. We kept everything you typed.
          </span>
        </p>
      )}

      <SectionChips bad={badBy} spy={spy} />
      <div className="grid grid-cols-[minmax(0,1fr)_240px] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_200px] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Owner: one "Info and images" block, the two cards stacked at the same width. */}
          <div id="sec-info" data-section="info" className="flex scroll-mt-4 flex-col gap-4 max-md:scroll-mt-16">
            <InfoSection {...props} roots={roots} bad={badBy.info ?? 0} />
            <ImagesSection {...props} upload={upload} canUpload={Boolean(saved.id)} />
          </div>
          <HighlightsSection {...props} />
          <OptionsSection {...props} bad={badBy.options ?? 0} defs={defs} />
          <PeopleSection {...props} bad={badBy.people ?? 0} defs={defs} infantsCount={options.infantsCountTowardMax} />
          <IncludedSections {...props} />
          <KnowSection {...props} />
          <TrustSection {...props} defs={options.trustSignals} />
          <CancelPickupSection {...props} hours={options.freeCancellationHours} />
          <CapacitySection {...props} bad={badBy.capacity ?? 0} />
          <DepositSection error={shown["section:deposit"]} />
          <ExtrasSection {...props} bad={badBy.extras ?? 0} defs={defs} />
          <SpyRoom />
        </div>
        <SectionNav bad={badBy} spy={spy} />
      </div>

      {(n > 0 || blocked || error) && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 mt-6 mr-[264px] flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[13px] shadow-lg max-lg:mr-[224px] max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:mr-0 max-md:flex-col max-md:items-stretch"
        >
          <span className="inline-flex items-center gap-2">
            {error || blocked ? <IconDanger className="size-4 flex-none text-destructive" /> : <IconInfo className="size-4 flex-none text-amber-500" />}
            {error ? (
              <span className="text-destructive">Not saved. {error}</span>
            ) : blocked ? (
              <span>
                <b className="font-semibold">{badSections.length === 1 ? "1 section" : `${badSections.length} sections`} to fix</b> before saving
              </span>
            ) : uploading ? (
              <span>Wait for the images to finish uploading.</span>
            ) : (
              <span>
                <b className="font-semibold">{n === 1 ? "1 change" : `${n} changes`}</b> not saved
              </span>
            )}
          </span>
          <span className="flex gap-1.5 max-md:[&>*]:flex-1">
            <Button variant="ghost" size="sm" onClick={discard} disabled={pending}>
              Discard
            </Button>
            <Button size="sm" onClick={save} disabled={pending || blocked || uploading}>
              {pending ? "Saving…" : saved.id ? "Save changes" : "Create product"}
            </Button>
          </span>
        </div>
      )}

      {leaving && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setLeaving(null)}
          title="Leave without saving?"
          description={`You have ${n === 1 ? "1 change" : `${n} changes`} that are not saved. They will be lost.`}
          confirmLabel="Leave"
          pendingLabel="Leaving…"
          cancelLabel="Stay here"
          destructive
          onConfirm={async () => {
            const to = leaving;
            setLeaving(null);
            setDraftState(savedDraft);
            setTimeout(() => router.push(to), 0);
          }}
        />
      )}
    </div>
  );
}
function EditorHeader({ title, meta, onBack, actions }: { title: string; meta: ReactNode; onBack: () => void; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onBack} className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[12.5px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9">
          <IconArrowLeft className="size-3.5" />
          Products
        </button>
        <h1 title={title} className="truncate text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="mt-1 flex min-w-0 items-center gap-1 text-[12.5px] whitespace-nowrap text-muted-foreground">{meta}</p>
      </div>
      {actions && <div className="flex gap-2 max-md:w-full max-md:[&>*]:flex-1">{actions}</div>}
    </div>
  );
}

/** The page's scroll box (the app shell may scroll an inner box, not the window). */
function scrollBox(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement as HTMLElement;
}
/** The reading line: a section is "on screen" once its top passed it. */
const lineOf = (box: HTMLElement) => {
  const top = box === document.scrollingElement ? 0 : box.getBoundingClientRect().top;
  const h = box === document.scrollingElement ? window.innerHeight : box.clientHeight;
  return top + Math.min(160, h * 0.3);
};

type Spy = { current: SectionId; jump: (id: SectionId) => void };

/**
 * Which section is on screen: the last one whose top passed the reading line; at the
 * bottom of the page, the last section. A click in the menu wins until the user scrolls
 * by hand (wheel, touch, keys), so the short last sections can be picked too.
 */
function useSectionSpy(): Spy {
  const [current, setCurrent] = useState<SectionId>(SECTIONS[0].id);
  const pinned = useRef<SectionId | null>(null);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) return;
      const els = SECTIONS.map((s) => document.getElementById(`sec-${s.id}`)).filter(Boolean) as HTMLElement[];
      if (!els.length) return;
      const box = scrollBox(els[0]);
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
      if (atEnd && box.scrollTop > 0) return setCurrent(SECTIONS[SECTIONS.length - 1].id);
      const line = lineOf(box);
      let on: SectionId = SECTIONS[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) on = el.dataset.section as SectionId;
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
  }, []);
  const jump = useCallback((id: SectionId) => {
    pinned.current = id;
    setCurrent(id);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return { current, jump };
}

/**
 * Room under the last section, so a click on Capacity, Deposit or Extras can bring its
 * top up to the reading line (the page is too short for that otherwise).
 */
function SpyRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const fit = () => {
      const el = ref.current;
      const last = document.getElementById(`sec-${SECTIONS[SECTIONS.length - 1].id}`);
      if (!el || !last) return;
      const box = scrollBox(el);
      const view = box === document.scrollingElement ? window.innerHeight : box.clientHeight;
      // The last section's top can reach 16px from the top of the view.
      setH(Math.max(0, Math.round(view - last.offsetHeight - 16 - 96)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    const last = document.getElementById(`sec-${SECTIONS[SECTIONS.length - 1].id}`);
    if (last) ro.observe(last);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return <div ref={ref} aria-hidden style={{ height: h }} className="-mt-4 shrink-0" />;
}

/** The section menu (v2, owner reference): no card, "Sections" + fold, items on a thin guide line, ⚠ N on errors. */
function SectionNav({ bad, spy: { current, jump } }: { bad: Partial<Record<SectionId, number>>; spy: Spy }) {
  const [open, setOpen] = useState(true);
  return (
    <nav aria-label="Sections" className="sticky top-4 max-md:hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) px-1 text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconSections className="size-4" />
        <span className="flex-1 text-left">Sections</span>
        <IconChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="mt-1 ml-[9px] border-l">
          {SECTIONS.map((s) => {
            const Icon = SECTION_ICONS[s.id];
            const on = current === s.id;
            return (
              <li key={s.id} className="relative">
                {on && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-px w-0.5 rounded-full bg-foreground" />}
                <button
                  type="button"
                  onClick={() => jump(s.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) pr-1 pl-4 text-left text-[13px] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    on ? "font-medium text-foreground" : "text-muted-foreground"
                  )}
                >
                  <Icon className="size-4" strong={on} />
                  <Truncate text={s.label} className="min-w-0 flex-1" />
                  {bad[s.id] ? (
                    <span aria-label={`${bad[s.id]} to fix`} className="inline-flex items-center gap-1 text-[12px] font-semibold text-destructive tabular-nums">
                      <IconDanger className="size-3.5" />
                      {bad[s.id]}
                    </span>
                  ) : s.id === "deposit" ? (
                    <span className="rounded-md border bg-muted/60 px-1.5 py-px font-mono text-[9.5px] tracking-wide text-muted-foreground uppercase">Coming soon</span>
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

function SectionChips({ bad, spy: { current, jump } }: { bad: Partial<Record<SectionId, number>>; spy: Spy }) {
  return (
    <nav aria-label="Sections" className="sticky top-0 z-10 -mx-4 mb-3 flex gap-1.5 overflow-x-auto bg-background/95 px-4 py-2 backdrop-blur md:hidden">
      {SECTIONS.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => jump(s.id)}
          aria-current={current === s.id ? "true" : undefined}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] whitespace-nowrap",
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

/** The loader: the same header, section menu and cards, as bones. */
export function EditorSkeleton({ isNew }: { isNew?: boolean }) {
  const card = (rows: number, i: number) => (
    <div key={i} className="rounded-[calc(var(--radius)*1.2)] border bg-card p-5 max-md:p-4">
      <Bone w={90 + ((i * 23) % 50)} h={13} />
      <div className="mt-5 flex flex-col gap-4">
        {Array.from({ length: rows }, (_, r) => (
          <span key={r} className="flex flex-col gap-2">
            <Bone w={70 + ((r * 31) % 40)} h={10} />
            <Bone w="100%" h={32} r={8} />
          </span>
        ))}
      </div>
    </div>
  );
  return (
    <div className="pb-24" aria-busy="true" aria-label="Loading the product">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Bone w={70} h={10} />
          <Bone w={isNew ? 160 : 260} h={22} />
          <Bone w={300} h={10} />
        </div>
        <span className="flex gap-2 max-md:hidden">
          {!isNew && <Bone w={100} h={32} r={8} />}
          <Bone w={64} h={32} r={8} />
        </span>
      </div>
      <div className="-mx-4 mb-3 flex gap-1.5 overflow-hidden px-4 py-2 md:hidden">
        {[60, 70, 76, 96].map((w, i) => (
          <Bone key={i} w={w} h={36} r={18} />
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_240px] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_200px] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          {card(4, 0)}
          <div className="rounded-[calc(var(--radius)*1.2)] border bg-card p-5 max-md:p-4">
            <Bone w={70} h={13} />
            <Bone w="60%" h={9} className="mt-2.5" />
            <span className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
              {[0, 1, 2, 3].map((i) => (
                <Bone key={i} w="100%" className="aspect-4/3" r={8} style={{ height: "auto" }} />
              ))}
            </span>
          </div>
          {[1, 2].map((rows, i) => card(rows, i + 1))}
        </div>
        <div className="flex flex-col max-md:hidden">
          <span className="flex h-9 items-center gap-2.5 px-1">
            <Bone w={16} h={16} r={4} />
            <Bone w={64} h={10} />
          </span>
          <div className="mt-1 ml-[9px] border-l">
            {SECTIONS.map((s, i) => (
              <span key={s.id} className="flex h-9 items-center gap-2.5 pl-4">
                <Bone w={16} h={16} r={4} />
                <Bone w={60 + ((i * 29) % 70)} h={10} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
