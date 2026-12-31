"use client";

import { useCallback, useMemo, useState } from "react";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { JSONContent } from "@tiptap/react";
import { Bone } from "@/components/app/data-table/parts";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { OptionSelect, type SelectOption } from "@/components/app/data-table/option-select";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconLoadError, IconRefresh } from "@/components/app/icons";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { useCan } from "@/components/app/permissions";
import { useLoad } from "@/components/app/products/parts";
import { IconArrowLeft } from "@/components/app/products/icons";
import { Err } from "@/components/app/products/product-fields";
import { SlugInput } from "@/components/app/products/product-slug";
import { UnsavedBar, useLeaveWarning } from "@/components/app/unsaved-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ApiError, errorMessage } from "@/lib/api";
import { brandKey, byName, EMPTY_DOC, kindLabel, LEGAL_KINDS, LEGAL_SLUG_MIN, LEGAL_TITLE_MAX, legalApi, type LegalKind, type LegalPage } from "@/lib/legal";
import { productsApi, SLUG_MAX, SLUG_RULE, slugify, type LinkBrand } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconAllBrands } from "./icons";
import { EditorToolbarSkeleton, RichEditor, useFillHeight, useStickyTop } from "./rich-editor";

const LIST = "/configuration/legal-pages";
/** `kind` "": not chosen yet (a new page, or an older page saved before types existed). */
type Draft = { kind: LegalKind | ""; title: string; slug: string; slugTouched: boolean; brandId: string; active: boolean; content: JSONContent };
const ALL = "";
/** Editor left, settings panel right (290px; 260px on medium screens); one column on phones. */
const SIDE_GRID = "grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*290)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*260)] max-md:grid-cols-1 max-md:gap-4";
const dayTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const toDraft = (p: LegalPage | null): Draft =>
  p
    ? { kind: p.kind ?? "", title: p.title, slug: p.slug, slugTouched: true, brandId: brandKey(p.brand), active: p.active, content: editable(p.content) }
    : { kind: "", title: "", slug: "", slugTouched: false, brandId: ALL, active: true, content: EMPTY_DOC };
const KIND_OPTIONS: SelectOption[] = LEGAL_KINDS.map((k) => ({ value: k.value, label: k.label }));

/**
 * The document the editor can type in. The backend stores an empty page as
 * {"type":"doc","content":[]} (LegalContent.empty / clean drops nothing else): a doc with
 * no block has no place for the cursor in ProseMirror, so nothing can be typed. Give it
 * one empty paragraph (the same document; saved unchanged if nothing is typed).
 */
function editable(doc: JSONContent | null | undefined): JSONContent {
  if (!doc || doc.type !== "doc" || !Array.isArray(doc.content) || doc.content.length === 0) return EMPTY_DOC;
  return doc;
}

/**
 * Configuration › Legal pages › a page (design/legal-pages): Title, URL (the product URL box),
 * Type + Active on one row, Applies to (All brands or one active brand), then the Word-like editor, full width.
 * Save = live (no draft). The floating bar: N changes not saved · Discard · Save changes.
 */
export function LegalEditor({ id, loading: forceLoading }: { id: string | null; loading?: boolean }) {
  const router = useRouter();
  const page = useLoad<LegalPage | null>(() => (forceLoading ? new Promise<never>(() => {}) : id ? legalApi.get(id) : Promise.resolve(null)), [id]);
  // Active brands for "Applies to" (Brands: Owner, or managers with brands.view). Without it: All brands only.
  const brands = useLoad<LinkBrand[]>(() => (forceLoading ? new Promise<never>(() => {}) : productsApi.brands().catch(() => [])));

  if (page.loadError instanceof ApiError && page.loadError.status === 404)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-muted-foreground" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">This legal page does not exist</b>
        <p className="mb-2 max-w-sm text-muted-foreground">It may have been deleted.</p>
        <Button variant="outline" onClick={() => router.push(LIST)}>
          <IconArrowLeft />
          Legal pages
        </Button>
      </div>
    );
  if (page.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the legal page</b>
        <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer.</p>
        <Button variant="outline" onClick={page.reload}>
          <IconRefresh />
          Try again
        </Button>
      </div>
    );
  if (page.loading || brands.loading) return <LegalEditorSkeleton isNew={!id} />;
  return <Editor key={page.data?.id ?? "new"} initial={page.data} brands={brands.data ?? []} />;
}

function Editor({ initial, brands }: { initial: LegalPage | null; brands: LinkBrand[] }) {
  const canSave = useCan(initial ? "legal.edit" : "legal.create");
  const stickyTop = useStickyTop();
  const [saved, setSaved] = useState<LegalPage | null>(initial);
  const savedDraft = useMemo(() => toDraft(saved), [saved]);
  const [draft, setDraft] = useState<Draft>(savedDraft);
  // Discard / a save loads the document again into the editor.
  const [docKey, setDocKey] = useState(0);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [server, setServer] = useState<Record<string, string>>({});
  /** Owner (31 Dec): "Saved." is a toast that closes by itself (the old line stayed until a reload). */
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const changes = useMemo(() => {
    const n: string[] = [];
    if (draft.kind !== savedDraft.kind) n.push("kind");
    if (draft.title.trim() !== savedDraft.title) n.push("title");
    if (draft.slug.trim() !== savedDraft.slug) n.push("slug");
    if (draft.brandId !== savedDraft.brandId) n.push("brand");
    if (draft.active !== savedDraft.active) n.push("active");
    if (JSON.stringify(draft.content) !== JSON.stringify(savedDraft.content)) n.push("content");
    return n;
  }, [draft, savedDraft]);
  const dirty = changes.length > 0 || !saved;
  useLeaveWarning(changes.length > 0);
  usePageCrumbs(saved ? [{ label: saved.title }] : null);

  const title = draft.title.trim();
  const slug = draft.slug.trim();
  const problems: Record<string, string> = {};
  // Owner: the type is required when creating (an older page without one can still be saved as it is).
  if (!draft.kind && !saved) problems.kind = "Choose a type.";
  if (!title) problems.title = "Enter a title.";
  else if (title.length > LEGAL_TITLE_MAX) problems.title = `Use ${LEGAL_TITLE_MAX} characters or fewer.`;
  if (!slug) problems.slug = "Enter a URL.";
  else if (slug.length < LEGAL_SLUG_MIN || slug.length > SLUG_MAX || !SLUG_RULE.test(slug)) problems.slug = `Use a-z, 0-9 and single hyphens, ${LEGAL_SLUG_MIN} to ${SLUG_MAX} characters.`;
  const shown = { ...(tried ? problems : {}), ...server };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setError(null);
    setServer((s) => (Object.keys(s).length ? {} : s));
  };

  async function save() {
    if (pending) return;
    setTried(true);
    if (Object.keys(problems).length) return;
    setPending(true);
    setError(null);
    try {
      const next = await legalApi.save(saved?.id ?? null, { ...(draft.kind ? { kind: draft.kind } : {}), title, slug, brandId: draft.brandId || null, active: draft.active, content: draft.content });
      const first = !saved;
      setSaved(next);
      setDraft(toDraft(next));
      setDocKey((k) => k + 1);
      setTried(false);
      if (first) window.history.replaceState(null, "", `${LIST}/${encodeURIComponent(next.id)}`);
      setToast({ id: Date.now(), text: first ? `${next.title} is created and live.` : "Saved. The websites show the new text now." });
    } catch (err) {
      const reasons = err instanceof ApiError && Array.isArray(err.data?.reasons) ? (err.data.reasons as string[]) : [];
      const out: Record<string, string> = {};
      for (const r of reasons) {
        const [path, ...rest] = String(r).split(": ");
        const text = rest.join(": ") || path;
        const key = path.startsWith("kind") ? "kind" : path.startsWith("title") ? "title" : path.startsWith("slug") ? "slug" : path.startsWith("brandId") ? "brand" : "content";
        // 400 invalid_legal_page "kind: required" / "kind: unknown" → under Type, in plain words.
        const plain = key === "kind" ? (/required/.test(text) ? "Choose a type." : "Choose a type from the list.") : text.replace(/^./, (c) => c.toUpperCase());
        out[key] ??= plain;
      }
      if (err instanceof ApiError && /slug/.test(err.code) && !out.slug) out.slug = "Already used for this brand. Pick another URL.";
      setServer(out);
      setError(Object.keys(out).length ? "Fix the fields in red." : errorMessage(err));
    }
    setPending(false);
  }
  const discard = () => {
    setDraft(savedDraft);
    setDocKey((k) => k + 1);
    setTried(false);
    setError(null);
    setServer({});
  };

  // The save bar: the page keeps room for it at the bottom (and the editor stops above it).
  const barShown = canSave && dirty && (changes.length > 0 || Boolean(error));
  const isBrand = (b: LinkBrand, key: string) => b.publicId === key || b.id === key;
  const brandName = draft.brandId ? (brands.find((b) => isBrand(b, draft.brandId))?.name ?? saved?.brand?.name ?? "A brand that is off") : "All brands";
  // Logos like the Bookings brand filter; "All brands" gets a neutral icon.
  const options: SelectOption[] = [
    { value: ALL, label: "All brands", icon: <IconAllBrands className="size-4 text-muted-foreground" /> },
    ...brands.map((b) => ({ value: b.publicId, label: b.name, icon: <BrandLogo brand={{ id: b.id, name: b.name }} size={16} /> })),
  ];
  // A brand that is off now keeps its place in the list (the page still applies to it).
  if (draft.brandId && !brands.some((b) => isBrand(b, draft.brandId)))
    options.push({ value: draft.brandId, label: saved?.brand?.name ? `${saved.brand.name} (off)` : "A brand that is off", icon: <BrandLogo brand={{ id: saved?.brand?.id ?? "", name: saved?.brand?.name ?? "" }} size={16} /> });

  return (
    <div data-fill-page className={barShown ? "pb-28" : "pb-6"}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={LIST} className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:text-[calc(var(--aw-px)*14)]">
            <IconArrowLeft className="size-3.5" />
            Legal pages
          </Link>
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight">
            <Truncate text={saved?.title || "New legal page"} />
          </h1>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
            {saved ? (
              <>
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <span className={cn("size-2 rounded-full", saved.active ? "bg-emerald-500" : "bg-muted-foreground/50")} />
                  {saved.active ? "Live" : "Off"}
                </span>
                {saved.kind && <span>· {kindLabel(saved.kind)}</span>}
                <span>· {saved.brand ? saved.brand.name : "All brands"}</span>
                {saved.updatedAt && (
                  <span>
                    · Saved {dayTime.format(new Date(saved.updatedAt))}
                    {byName(saved.updatedBy) ? ` by ${byName(saved.updatedBy)}` : ""}
                  </span>
                )}
              </>
            ) : (
              <span>Not saved yet. Saving makes it live.</span>
            )}
          </p>
        </div>
        {canSave && (
          <Button onClick={save} disabled={pending || (saved !== null && changes.length === 0)} className="max-md:w-full">
            {pending ? "Saving…" : saved ? "Save" : "Create page"}
          </Button>
        )}
      </div>

      <TableToast toast={toast} onClose={closeToast} />

      {/* Owner: the editor on the left (most of the width), the page settings in a narrow
          panel on the right, sticky under the top bar. Phones: the panel on top, full width. */}
      <div className={SIDE_GRID}>
      <section
        aria-label="Page settings"
        style={{ top: stickyTop + 12 }}
        className="flex min-w-0 flex-col gap-4 rounded-[calc(var(--radius)*1.2)] border bg-card p-4 md:sticky md:order-2"
      >
        <h2 className="text-[calc(var(--aw-px)*13)] font-semibold">Page settings</h2>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="lp-title" className="text-[calc(var(--aw-px)*13)] font-medium">
            Title
          </label>
          <Input
            id="lp-title"
            value={draft.title}
            maxLength={LEGAL_TITLE_MAX + 20}
            placeholder="e.g. Privacy policy"
            onChange={(e) => {
              set("title", e.target.value);
              // A new page's URL follows the title until it is edited by hand (like a product).
              if (!draft.slugTouched && !saved) setDraft((d) => ({ ...d, title: e.target.value, slug: slugify(e.target.value) }));
            }}
            aria-invalid={shown.title ? true : undefined}
            aria-describedby={shown.title ? "lp-title-error" : undefined}
          />
          {shown.title && <Err id="lp-title-error" text={shown.title} />}
        </div>
        <SlugInput
          id="lp-slug"
          value={draft.slug}
          onType={(next) => setDraft((d) => ({ ...d, slug: next, slugTouched: Boolean(next) || Boolean(saved) }))}
          onClean={(next) => set("slug", next)}
          check={(s) => legalApi.slugAvailable(s, draft.brandId || null, saved?.id ?? null)}
          checkKey={draft.brandId}
          savedSlug={saved && draft.brandId === savedDraft.brandId ? saved.slug : null}
          min={LEGAL_SLUG_MIN}
          takenText={`Already used for ${draft.brandId ? brandName : "All brands"}. Pick another URL.`}
          help="The page's web address on the websites."
          serverError={shown.slug}
          placeholder="e.g. privacy-policy"
        />
        {/* Owner: after Title and URL, Type (takes the space) and Active on one row; they stack only if the row is too narrow. */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-4">
            <div className="flex min-w-[calc(var(--aw-px)*150)] flex-1 flex-col gap-1.5">
              <label htmlFor="lp-kind" className="text-[calc(var(--aw-px)*13)] font-medium">
                Type
              </label>
              <OptionSelect
                id="lp-kind"
                value={draft.kind}
                placeholder="Choose a type"
                onChange={(v) => {
                  const kind = v as LegalKind;
                  set("kind", kind);
                  // A new page with no title yet: the type's name as the title (and its URL), easy to change.
                  if (!saved && !draft.title.trim() && kind !== "OTHER") setDraft((d) => ({ ...d, kind, title: kindLabel(kind), slug: d.slugTouched ? d.slug : slugify(kindLabel(kind)) }));
                }}
                options={KIND_OPTIONS}
                label="Type"
                className="w-full"
                invalid={Boolean(shown.kind)}
              />
              {shown.kind && <Err text={shown.kind} />}
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <span className="text-[calc(var(--aw-px)*13)] font-medium">Active</span>
              <label className="flex h-8 items-center gap-2 text-[calc(var(--aw-px)*13)] max-md:h-11">
                <Switch checked={draft.active} onCheckedChange={(on) => set("active", on)} aria-label="Active" />
                {draft.active ? "On" : "Off"}
              </label>
            </div>
          </div>
          <p className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground">Active off hides the page on the websites.</p>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="lp-brand" className="text-[calc(var(--aw-px)*13)] font-medium">
            Applies to
          </label>
          <OptionSelect id="lp-brand" value={draft.brandId} onChange={(v) => set("brandId", v)} options={options} label="Applies to" className="w-full" invalid={Boolean(shown.brand)} />
          {shown.brand ? (
            <Err text={shown.brand} />
          ) : (
            <p className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground">One brand&apos;s own page wins over the All brands page.</p>
          )}
        </div>
      </section>

      <div className="min-w-0 md:order-1">
        <RichEditor key={docKey} initial={draft.content} onChange={(doc) => set("content", doc)} label={`${draft.title || "Legal page"}: text`} invalid={Boolean(shown.content)} fillGapRem={barShown ? 7 : 1.5} />
        {shown.content && (
          <span className="mt-2 block">
            <Err text={shown.content} />
          </span>
        )}
      </div>
      </div>

      {barShown && (
        <UnsavedBar pending={pending} error={error} onDiscard={discard} onSave={save}>
          <b className="font-semibold">{changes.length === 1 ? "1 change" : `${changes.length} changes`}</b> not saved
        </UnsavedBar>
      )}
    </div>
  );
}

/** The editor page while it loads: the same header, settings row and editor card. */
export function LegalEditorSkeleton({ isNew }: { isNew?: boolean }) {
  // The same full height as the editor card.
  const [fillNode, fillMinH] = useFillHeight(1.5);
  const field = (w: number, i: number) => (
    <span key={i} className="flex flex-col gap-2">
      <Bone w={w} h={10} />
      <Bone w="100%" h={32} r={8} />
      <Bone w="70%" h={8} />
    </span>
  );
  return (
    <div data-fill-page className="pb-6" aria-busy="true" aria-label="Loading the legal page">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Bone w={84} h={10} />
          <Bone w={isNew ? 190 : 240} h={22} />
          <Bone w={300} h={10} />
        </div>
        <Bone w={isNew ? 104 : 64} h={32} r={8} className="max-md:w-full!" />
      </div>
      <div className={SIDE_GRID}>
        <div className="flex flex-col gap-4 rounded-[calc(var(--radius)*1.2)] border bg-card p-4 md:order-2">
          <Bone w={96} h={12} />
          {/* Title, URL, then Type and Active on one row, then Applies to. */}
          {[44, 32].map(field)}
          <span className="flex flex-col gap-2">
            <span className="flex items-end gap-3">
              <span className="flex flex-1 flex-col gap-2">
                <Bone w={36} h={10} />
                <Bone w="100%" h={32} r={8} />
              </span>
              <span className="flex flex-col gap-2">
                <Bone w={44} h={10} />
                <Bone w={64} h={20} r={10} className="my-1.5" />
              </span>
            </span>
            <Bone w={170} h={8} />
          </span>
          {[70].map(field)}
        </div>
        <div ref={fillNode} style={{ minHeight: fillMinH }} className="overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card md:order-1">
          <EditorToolbarSkeleton />
          <div className="mx-auto flex max-w-[calc(var(--aw-px)*760)] flex-col gap-3 px-12 py-10 max-md:px-4 max-md:py-5">
            <Bone w="55%" h={26} />
            <Bone w="100%" h={10} />
            <Bone w="92%" h={10} />
            <Bone w="40%" h={18} className="mt-4" />
            <Bone w="100%" h={10} />
            <Bone w="85%" h={10} />
          </div>
        </div>
      </div>
    </div>
  );
}
