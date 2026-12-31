"use client";

import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FileDropOverlay, useWindowFileDrop } from "@/components/app/file-drop-overlay";
import { count } from "@/components/app/config/kit";
import { Bone } from "@/components/app/data-table/parts";
import { IconDanger, IconInfo, IconLoadError, IconRefresh, IconSuccess } from "@/components/app/icons";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Button } from "@/components/ui/button";
import { ApiError, errorMessage } from "@/lib/api";
import { IMAGES_MAX, euro, imageError, optionPath, pathText, productsApi, type Product, type ProductOptions } from "@/lib/products";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/app/tip";
import { useBookingLink } from "./booking-link";
import { IconArrowLeft, IconCalendarB, IconLink } from "./icons";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { usePrefs } from "@/components/app/preferences-provider";
import { useLoad } from "./parts";
import { SECTIONS, changedParts, emptyProduct, imageItems, problems, slotProblems, sectionOf, serverProblems, toBody, toDraft, type Draft, type ImageItem, type Problems, type SectionId } from "./product-model";
import { SECTION_ICONS, type SetDraft } from "./product-fields";
import { EditorFrame, TabsFlag, useEditorNav, useLeaveGuard, type ShellSection } from "./editor-shell";
import { FaqSection, FaqSkeleton } from "./product-faq";
import { AccessSection, AccessSkeleton } from "./product-access";
import { PerksSection } from "./product-perks";
import { AdditionalInfoSection } from "./product-additional";
import { OptionsSection } from "./product-options";
import { OptionNoticeContext, TimeSlotsContext, parseSlots } from "./time-slots";
import {
  CancelSection,
  DepositSection,
  HighlightsSection,
  ImagesPart,
  IncludedSections,
  InfoSection,
  TrustSection,
  fileItems,
} from "./product-sections";


/**
 * Product create / edit (design/products/v2, layout A, owner approved): its own page.
 * One long page of cards, a sticky section menu on the RIGHT (chips on phones).
 * Nothing saves by itself: the sticky bar "N changes not saved · Discard · Save".
 * Images go up at once (a saved product only); their order and removals wait for Save.
 * Leaving with changes asks first (links, ← Products, reload, close).
 */
/** `owner`: shows "Copy booking link" (the brands list is Owner only for now). */
export function ProductEditor({ id, loading: forceLoading, owner = false }: { id: string | null; loading?: boolean; owner?: boolean }) {
  const router = useRouter();
  const isNew = id === null;
  const options = useLoad<ProductOptions>(() => (forceLoading ? new Promise<never>(() => {}) : productsApi.options()));
  const product = useLoad<Product>(() => (forceLoading ? new Promise<never>(() => {}) : isNew ? productsApi.options().then((o) => emptyProduct(o.peopleTypes)) : productsApi.get(id)), [id]);

  if (product.loadError instanceof ApiError && product.loadError.status === 404)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-muted-foreground" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">This product does not exist</b>
        <p className="mb-2 max-w-sm text-muted-foreground">It may have been deleted.</p>
        <Button variant="outline" onClick={() => router.push("/products")}>
          <IconArrowLeft />
          Products
        </Button>
      </div>
    );
  if (product.error || options.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the product</b>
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
  return <Editor key={product.data.id || "new"} product={product.data} options={options.data} isNew={isNew} owner={owner} />;
}

/** The sections with their menu icons (the shared shell takes them). */
const SHELL_SECTIONS: readonly ShellSection<SectionId>[] = SECTIONS.map((s) => ({ id: s.id, label: s.label, icon: SECTION_ICONS[s.id] }));

function Editor({ product, options, isNew, owner }: { product: Product; options: ProductOptions; isNew: boolean; owner: boolean }) {
  // Form settings › Time slots: the start times the options may use (GET /products/options).
  const slots = useMemo(() => parseSlots(options.timeSlots), [options.timeSlots]);
  // The option's own minimum notice: shown when the server knows it; the help shows the general one.
  const noticeKnown = typeof options.minNoticeHours === "number" || product.options.some((x) => "minNoticeHours" in x);
  const notice = useMemo(() => ({ known: noticeKnown, hours: typeof options.minNoticeHours === "number" ? options.minNoticeHours : null }), [noticeKnown, options.minNoticeHours]);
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
  // + new option times outside Form settings › Time slots (the server refuses them).
  const all = useMemo(() => ({ ...slotProblems(draft, slots), ...problems(draft) }), [draft, slots]);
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
  const patchImage = useCallback((key: string, change: Partial<ImageItem>) => setDraftState((d) => ({ ...d, images: d.images.map((i) => (i.key === key ? { ...i, ...change } : i)) })), []);
  /**
   * Picked or dropped files. A saved product: they go up at once. A new product (owner): they
   * stay in the browser with a preview and go up right after the product is created.
   * `cover`: the first file replaces the cover (the old one is removed on Save).
   */
  const upload = useCallback(
    (files: File[], opts?: { cover?: boolean }) => {
      const isShown = (i: ImageItem) => i.state === "ok" || i.state === "staged";
      const old = opts?.cover ? draft.images.find(isShown) : undefined;
      const room = IMAGES_MAX - draft.images.filter((i) => i.state !== "bad").length + (old ? 1 : 0);
      const { items, good } = fileItems(files.slice(0, Math.max(0, room)), !saved.id);
      set("images", (list) => (opts?.cover ? [...items, ...list.filter((i) => i.key !== old?.key)] : [...list, ...items]));
      if (!saved.id) return;
      for (const { key, file } of good) {
        productsApi.upload(saved.id, file, (pct) => patchImage(key, { pct })).then(
          (img) => {
            patchImage(key, { id: img.id, url: img.url, state: "ok", contentType: img.contentType ?? file.type, bytes: img.sizeBytes ?? file.size });
            // It is saved on the server already: not an unsaved change.
            setSaved((p) => ({ ...p, images: [...p.images, img] }));
          },
          (err) => patchImage(key, { state: "bad", error: imageError(err) })
        );
      }
    },
    [saved.id, draft.images, set, patchImage]
  );
  // Owner: files dropped ANYWHERE on the page are added (the same overlay as Settings › General).
  const dropping = useWindowFileDrop((files) => upload(files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(f.name))));

  // Leaving with changes asks first: reload / close / typed address, and every link inside the app.
  useLeaveGuard(dirty, setLeaving);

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
      // Tabs: open the first section with a problem; long page: scroll to it.
      if (first) nav.jump(first.id);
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
      // A new product: its staged images go up now, in their order (the first is the cover).
      const staged = first ? draft.images.filter((i) => i.state === "staged" && i.file) : [];
      setSaved(next);
      setDraftState({ ...toDraft(next, options), ...(staged.length ? { images: staged.map((i) => ({ ...i, state: "uploading" as const, pct: 0 })) } : {}) });
      setTried(false);
      if (first) {
        // Same page, the product's own address now (no reload).
        window.history.replaceState(null, "", `/products/${next.id}`);
        let bad = 0;
        for (const im of staged) {
          try {
            const img = await productsApi.upload(next.id, im.file!, (pct) => patchImage(im.key, { pct }));
            patchImage(im.key, { id: img.id, url: img.url, state: "ok", file: undefined, contentType: img.contentType ?? im.contentType, bytes: img.sizeBytes ?? im.bytes });
            setSaved((p) => ({ ...p, images: [...p.images, img] }));
          } catch (err) {
            bad++;
            patchImage(im.key, { state: "bad", error: imageError(err) });
          }
        }
        // Owner 2026-12-31: a plain success is a toast (it closes by itself); images that failed stay on the page.
        if (bad) setDone(`${next.name} is created with ${staged.length - bad} of ${staged.length} images. Add the others again.`);
        else say(staged.length ? `${next.name} is created with its ${staged.length === 1 ? "image" : `${staged.length} images`}.` : `${next.name} is created. You can add its images now.`);
      } else say("Saved. The booking forms use the new settings now.");
    } catch (err) {
      const fields = serverProblems(err, draft);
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
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = (text: ReactNode) => setToast({ id: ++seq.current, text });
  const link = useBookingLink((text: ReactNode) => setToast({ id: ++seq.current, text }));
  // Settings › General › "Product page in tabs": one section at a time; the menu and the chips switch them (editor-shell.tsx).
  const editor = useEditorNav(SHELL_SECTIONS);
  const { tabs, nav, only, top } = editor;

  // The unsaved-changes bar: under the page (one-page mode) or under Previous / Next (tab mode).
  const saveBar = (n > 0 || blocked || error) && (
    <div
      role="region"
      aria-label="Unsaved changes"
      className={cn("z-20 flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[calc(var(--aw-px)*13)] shadow-lg max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:mr-0 max-md:flex-col max-md:items-stretch", tabs ? "mt-3 md:shadow-sm" : "sticky bottom-4 mt-6 mr-[calc(var(--aw-px)*264)] max-lg:mr-[calc(var(--aw-px)*224)]")}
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
  );

  return (
    // data-aw-product-tabs: the scroll box keeps the scrollbar's room (shell.css), so short and long tabs have the same width.
    // Tab mode: the page fills the screen (shell.css) and a spacer pushes the save bar to the bottom, so a short tab
    // keeps it where one-page mode has it (owner); bottom room 16px = the bar's own sticky gap.
    <div className={cn(tabs ? "flex flex-1 flex-col pb-4 md:min-h-0" : "pb-24", "max-md:pb-40")} style={{ "--sec-offset": `${top.offset}px` } as CSSProperties} data-aw-product-tabs={tabs || undefined}>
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
            {/* Owner: Booking link (icon only: opens the form) · Calendar · Save. */}
            {saved.id && owner && (
              <Tip label="Open booking form">
                <Button variant="outline" size="icon" aria-label="Open booking form" onClick={() => void link.open({ id: saved.id!, name: saved.name, active: saved.active })}>
                  <IconLink />
                </Button>
              </Tip>
            )}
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
        <p role="status" className="mb-4 flex items-center gap-2 text-[calc(var(--aw-px)*12.5)]">
          <IconSuccess className="size-4 text-emerald-600 dark:text-emerald-400" />
          {done}
        </p>
      )}
      {blocked && (
        <p role="alert" className="mb-4 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border border-destructive/40 bg-destructive/5 px-3.5 py-3 text-[calc(var(--aw-px)*13)]">
          <IconDanger className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            <b className="font-semibold">Please check {badSections.length === 1 ? "1 section" : `${badSections.length} sections`}.</b> {badSections.map((s) => s.label).join(", ")}. We kept everything you typed.
          </span>
        </p>
      )}

      {/* Tab mode, desktop + tablet (owner): a fixed frame. The header, the section menu, the full-width footer with
          Previous / Next and the save bar stay put; only the section's content scrolls (editor-shell.tsx, shell.css). */}
      <EditorFrame sections={SHELL_SECTIONS} editor={editor} bad={badBy} saveBar={saveBar}>
        {/* Owner's order: Info and images, Accessibility and fitness, Highlights, Included, FAQ, Perks, Trust signals,
            Cancellation, Options and prices (People types inside), Deposit. */}
        <div className={only("info")}>
          <InfoSection {...props} roots={roots} productId={saved.id || null} savedSlug={saved.slug ?? null} bad={badBy.info ?? 0} images={<ImagesPart {...props} upload={upload} canUpload={Boolean(saved.id)} />} />
        </div>
        <div className={only("access")}>
          <AccessSection {...props} />
        </div>
        <div className={only("highlights")}>
          <HighlightsSection {...props} />
        </div>
        <div className={only("included")}>
          <IncludedSections {...props} />
        </div>
        <div className={only("faq")}>
          <FaqSection {...props} bad={badBy.faq ?? 0} />
        </div>
        <div className={only("extras")}>
          <PerksSection {...props} bad={badBy.extras ?? 0} catalog={options.perkTypes} />
        </div>
        <div className={only("trust")}>
          <TrustSection {...props} defs={options.trustSignals} />
        </div>
        <div className={only("cancel")}>
          <CancelSection {...props} hours={options.freeCancellationHours} />
        </div>
        <div className={only("additional")}>
          <AdditionalInfoSection {...props} />
        </div>
        <div className={only("options")}>
          <TimeSlotsContext value={slots}>
            <OptionNoticeContext value={notice}>
              <OptionsSection {...props} productId={saved.id || null} bad={badBy.options ?? 0} hidden={tabs && nav.current !== "options"} />
            </OptionNoticeContext>
          </TimeSlotsContext>
        </div>
        <div className={only("deposit")}>
          <DepositSection {...props} />
        </div>
      </EditorFrame>

      {!tabs && saveBar}

      <TableToast toast={toast} onClose={() => setToast(null)} />
      {link.dialog}
      <FileDropOverlay show={dropping} title="Drop images to add them to the product" sub={`JPG, PNG or WebP · 5 MB each · ${IMAGES_MAX} at most${saved.id ? "" : " · they upload when you create the product"}`} />

      {leaving && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setLeaving(null)}
          title="Leave without saving?"
          description={n === 1 ? "1 change is not saved. It will be lost." : `${n} changes are not saved. They will be lost.`}
          confirmLabel="Leave"
          pendingLabel="Leaving…"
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
        <button type="button" onClick={onBack} className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9">
          <IconArrowLeft className="size-3.5" />
          Products
        </button>
        <h1 title={title} className="truncate text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="mt-1 flex min-w-0 items-center gap-1 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground">{meta}</p>
      </div>
      {actions && <div className="flex gap-2 max-md:w-full max-md:[&>*]:flex-1">{actions}</div>}
    </div>
  );
}

/** The loader: the same header, section menu and cards, as bones. */
export function EditorSkeleton({ isNew }: { isNew?: boolean }) {
  // Tab mode: one section (Info and images, the first tab) under the same header and menu.
  const tabs = usePrefs().prefs.productTabs;
  // No cards (owner): the title row ends in a line, like the sections.
  const title = (w: number) => (
    <span className="flex items-center gap-3">
      <span className="flex items-center gap-2">
        <Bone w={16} h={16} r={4} />
        <Bone w={w} h={13} />
      </span>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </span>
  );
  const card = (rows: number, i: number) => (
    <div key={i}>
      {title(90 + ((i * 23) % 50))}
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
    <div className="pb-24" aria-busy="true" aria-label="Loading the product" data-aw-product-tabs={tabs || undefined}>
      {tabs && <TabsFlag />}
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
      <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*200)] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-(--aw-section-gap)">
          {/* Info and images: one section, the fields left (2/3) and the images right (1/3), stacked on phones. */}
          <div>
            {title(120)}
            <div className="mt-5 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch gap-6 max-md:grid-cols-1 max-md:gap-5">
              <div className="flex flex-col gap-4">
                {/* Name, URL, Category | Labels | Destinations (one row; stacked on phones), Overview, Description. */}
                {[0, 1, 2, 3, 4].map((r) =>
                  r === 2 ? (
                    // Category | Labels | Destinations in thirds (stacked on phones), like the page.
                    <span key={r} className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
                      {[64, 48, 84].map((w, c) => (
                        <span key={c} className="flex min-w-0 flex-col gap-2">
                          <Bone w={w} h={10} />
                          <Bone w="100%" h={32} r={8} />
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span key={r} className="flex flex-col gap-2">
                      <Bone w={70 + ((r * 31) % 40)} h={10} />
                      <Bone w="100%" h={r > 2 ? 64 : 32} r={8} />
                    </span>
                  )
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Bone w={56} h={10} />
                <Bone w="85%" h={9} />
                {/* The cover card. */}
                <span className="mt-1 min-h-44 flex-1 animate-pulse rounded-[calc(var(--radius)*0.9)] border border-dashed bg-muted/30 motion-reduce:animate-none" />
              </div>
            </div>
          </div>
          {!tabs && (
            <>
              <AccessSkeleton />
              {[1, 2].map((rows, i) => card(rows, i + 1))}
              <FaqSkeleton />
            </>
          )}
        </div>
        <div className="flex flex-col max-md:hidden">
          <span className="flex h-9 items-center gap-2.5 px-1">
            <Bone w={16} h={16} r={4} />
            <Bone w={64} h={10} />
          </span>
          <div className="mt-1 ml-[calc(var(--aw-px)*9)] border-l">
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
