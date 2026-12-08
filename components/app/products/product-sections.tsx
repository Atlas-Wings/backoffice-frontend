"use client";

import { useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { Bone } from "@/components/app/data-table/parts";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DESCRIPTION_MAX, IMAGES_MAX, OVERVIEW_MAX, PICKUP_NOTE_MAX, type CategoryOption, type ExtraType, type PeopleTypeDef, type ProductOptions } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconArrowRight, IconCloseSquare, IconCross, IconGalleryAdd, IconInfoCircle, IconLocation, IconLock, IconMenu, IconPlus, IconStar, IconTick, IconTickSquare, IconTrash } from "./icons";
import { CategoryPicker } from "./parts";
import { AREA, CHANGED, Card, Err, Field, ListEditor, MoneyBox, NOTE, NumberBox, useReorder, type SectionProps } from "./product-fields";
import { KNOW, badFile, enabledTypes, mealPerPerson, newKey, type ExtraRow, type ImageItem, type PeopleCell } from "./product-model";

// The product page's sections (design/products/v2). Options and prices: product-options.tsx.

// ---------------- Info ----------------

/**
 * Info and images: one section (owner). Desktop and medium: the fields on the left (2/3),
 * the images on the right (1/3) at the same height. Phones: the fields, then the images.
 */
export function InfoSection({ draft, set, issues, changed, roots, bad, images }: SectionProps & { roots: CategoryOption[] | null; bad: number; images: ReactNode }) {
  return (
    <Card id="info" title="Info and images" bad={bad} error={issues["section:info"]}>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch gap-6 max-md:grid-cols-1 max-md:gap-5">
      <div className="flex min-w-0 flex-col gap-4">
      <Field id="p-name" label="Name" error={issues.name}>
        <Input
          id="p-name"
          value={draft.name}
          maxLength={160}
          placeholder="e.g. Ourika valley day trip"
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={issues.name ? true : undefined}
          aria-describedby={issues.name ? "p-name-error" : undefined}
          className={cn(changed.has("name") && !issues.name && CHANGED)}
        />
      </Field>
      <Field id="p-category" label="Category" help="One category, at any level." error={issues.category}>
        {roots ? (
          <CategoryPicker
            id="p-category"
            roots={roots}
            value={draft.categoryId}
            onChange={(v) => set("categoryId", v)}
            invalid={Boolean(issues.category)}
            describedBy={issues.category ? "p-category-error" : "p-category-help"}
            changed={changed.has("category") && !issues.category}
          />
        ) : (
          <Bone w="100%" h={32} r={8} />
        )}
      </Field>
      <Field id="p-overview" label="Overview" help={`One or two lines, shown at the top of the form. ${OVERVIEW_MAX} characters at most.`} error={issues.overview}>
        <span className="relative block">
          <textarea
            id="p-overview"
            rows={2}
            value={draft.overview}
            maxLength={OVERVIEW_MAX + 40}
            placeholder="One or two lines about the trip, e.g. A day in the Atlas Mountains with lunch in a Berber village."
            onChange={(e) => set("overview", e.target.value.replace(/\n/g, " "))}
            aria-invalid={issues.overview ? true : undefined}
            className={cn(AREA, "resize-none pr-16 max-md:min-h-28", changed.has("overview") && !issues.overview && CHANGED)}
          />
          <span className={cn("absolute right-2.5 bottom-2 text-[11px] tabular-nums", draft.overview.trim().length > OVERVIEW_MAX ? "text-destructive" : "text-muted-foreground")}>
            {draft.overview.trim().length}/{OVERVIEW_MAX}
          </span>
        </span>
      </Field>
      <Field id="p-description" label="Description" optional error={issues.description}>
        <textarea
          id="p-description"
          rows={5}
          value={draft.description}
          maxLength={DESCRIPTION_MAX + 100}
          placeholder="Full details: the program, the stops, what the client will see and do."
          onChange={(e) => set("description", e.target.value)}
          aria-invalid={issues.description ? true : undefined}
          className={cn(AREA, "min-h-28 resize-y", changed.has("description") && CHANGED)}
        />
      </Field>
      </div>
      {images}
      </div>
    </Card>
  );
}

// ---------------- Images ----------------

/** A mouse or a pen (drag works); false on touch screens (the arrows move the images). */
const finePointer = () => window.matchMedia("(pointer: fine)").matches;
function useFinePointer() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia("(pointer: fine)");
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    finePointer,
    () => true
  );
}

/**
 * The images part of "Info and images" (owner): about one third of the width. A dashed drop
 * zone that fills the height next to the fields, the previews in ONE row under it (side
 * scroll when there are many). Drop files anywhere here to upload them;
 * drag an image onto another to move it there (the first = the cover). Touch screens: no
 * drag, the ‹ › buttons move an image.
 */
export function ImagesPart({ draft, set, upload, changed, canUpload }: SectionProps & { upload: (files: File[]) => void; canUpload: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);
  const fine = useFinePointer();
  const list = draft.images;
  const order = useReorder(list, (next) => set("images", next));
  const remove = (key: string) => set("images", (l) => l.filter((i) => i.key !== key));
  const makeMain = (key: string) => set("images", (l) => [...l.filter((i) => i.key === key), ...l.filter((i) => i.key !== key)]);
  /** Swap with the previous / next ready image. */
  const move = (key: string, by: -1 | 1) =>
    set("images", (l) => {
      const ok = l.map((x, i) => (x.state === "ok" ? i : -1)).filter((i) => i >= 0);
      const at = ok.indexOf(l.findIndex((x) => x.key === key));
      const to = ok[at + by];
      if (at < 0 || to === undefined) return l;
      const next = [...l];
      [next[ok[at]], next[to]] = [next[to], next[ok[at]]];
      return next;
    });
  const okKeys = list.filter((i) => i.state === "ok").map((i) => i.key);
  const empty = list.length === 0;
  const full = list.filter((i) => i.state !== "bad").length >= IMAGES_MAX;
  const pick = () => input.current?.click();
  const isFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  // The whole part takes dropped files.
  const drop =
    canUpload && !full
      ? {
          onDragEnter: (e: DragEvent) => isFiles(e) && setHover(true),
          onDragOver: (e: DragEvent) => {
            if (!isFiles(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            setHover(true);
          },
          onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setHover(false),
          onDrop: (e: DragEvent) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            setHover(false);
            upload([...e.dataTransfer.files]);
          },
        }
      : {};
  const sub = fine
    ? `Drag an image to change the order: the first is the cover. JPG, PNG or WebP, 5 MB, ${IMAGES_MAX} at most.`
    : `The first is the cover. Use the arrows to change the order. JPG, PNG or WebP, 5 MB, ${IMAGES_MAX} at most.`;
  const zone = (
    <div
      className={cn(
        "flex min-h-44 flex-1 flex-col items-center justify-center gap-2 rounded-[calc(var(--radius)*0.9)] border border-dashed p-5 text-center text-muted-foreground transition-colors",
        !empty && "min-h-28",
        hover && "border-primary bg-primary/5 text-primary"
      )}
    >
      <IconGalleryAdd className="size-7" />
      {!canUpload ? (
        <small className="text-[12.5px] leading-snug">Create the product first, then add its images.</small>
      ) : hover ? (
        <small className="text-[12.5px] font-medium">Drop to upload</small>
      ) : (
        <>
          {fine && <small className="text-[12.5px]">Drop images here, or</small>}
          <Button type="button" variant="outline" size="sm" onClick={pick}>
            Choose files
          </Button>
        </>
      )}
    </div>
  );
  const showZone = empty || (canUpload && !full);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] font-medium">Images</span>
      <p className={cn(NOTE, "-mt-0.5 mb-1")}>{sub}</p>
      <div {...drop} className={cn("flex min-h-0 min-w-0 flex-1 flex-col rounded-[calc(var(--radius)*0.9)]", changed.has("images") && "ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {showZone && zone}
        {/* The ready images: one row under the zone, side scroll when there are many. */}
        {okKeys.length > 0 && (
          <div className={cn("-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-1.5 [scrollbar-width:thin]", showZone && "mt-2")}>
            {list.map((im, i) => {
              if (im.state !== "ok") return null;
              const at = okKeys.indexOf(im.key);
              return (
                <ImageTile
                  key={im.key}
                  im={im}
                  main={at === 0}
                  over={order.over === i}
                  drag={fine ? order.handlers(i) : undefined}
                  onRemove={() => remove(im.key)}
                  onMain={() => makeMain(im.key)}
                  onMove={fine ? undefined : (by) => move(im.key, by)}
                  first={at <= 0}
                  last={at === okKeys.length - 1}
                />
              );
            })}
          </div>
        )}
        {/* Uploads in progress and refused files: full-width lines under the row. */}
        {list.some((im) => im.state !== "ok") && (
          <div className="mt-2 flex flex-col gap-1.5">
            {list.map((im) =>
              im.state === "ok" ? null : (
                <ImageTile key={im.key} im={im} main={false} over={false} onRemove={() => remove(im.key)} onMain={() => {}} first last />
              )
            )}
          </div>
        )}
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) upload([...e.target.files]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

const TILE_BTN = "grid size-6 place-items-center rounded-md bg-background/90 text-foreground shadow-sm hover:bg-background disabled:opacity-40 max-md:size-8";

/** Every image the same size; the first (the cover) has an outline and a "Cover" tag. Upload / refused: a full-width line. */
function ImageTile({ im, main, over, drag, onRemove, onMain, onMove, first, last }: { im: ImageItem; main: boolean; over: boolean; drag?: object; onRemove: () => void; onMain: () => void; onMove?: (by: -1 | 1) => void; first: boolean; last: boolean }) {
  if (im.state === "bad")
    return (
      <div className="flex min-w-0 items-center gap-2 rounded-[calc(var(--radius)*0.8)] border border-destructive/50 bg-destructive/5 py-1.5 pr-1 pl-2.5 text-[11.5px]">
        <IconDanger className="size-4 shrink-0 text-destructive" />
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate">{im.fileName}</span>
          <span className="font-medium text-destructive">{im.error}</span>
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          Remove
        </Button>
      </div>
    );
  if (im.state === "uploading")
    return (
      <div className="flex flex-col gap-1.5 rounded-[calc(var(--radius)*0.8)] border bg-muted/50 px-2.5 py-2">
        <span className="flex justify-between gap-2 text-[11.5px] text-muted-foreground">
          <span className="truncate">{im.fileName}</span>
          <span className="tabular-nums">{im.pct ?? 0}%</span>
        </span>
        <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <i className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${im.pct ?? 0}%` }} />
        </span>
      </div>
    );
  return (
    <div
      {...drag}
      className={cn(
        "group/img relative w-28 shrink-0 overflow-hidden rounded-[calc(var(--radius)*0.8)] border bg-muted max-md:w-32",
        drag && "cursor-grab active:cursor-grabbing",
        "aspect-4/3",
        main && "outline-2 outline-offset-2 outline-foreground",
        over && "ring-3 ring-primary/60"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={im.url} alt="" draggable={false} className="size-full object-cover" />
      {main && <span className="absolute top-2 left-2 rounded-md bg-foreground px-1.5 py-0.5 text-[10.5px] font-semibold text-background">Cover</span>}
      <span className={cn("absolute flex gap-1", onMove ? "opacity-100" : "opacity-0 group-hover/img:opacity-100 focus-within:opacity-100", main ? "top-1.5 right-1.5" : "top-1 right-1")}>
        {!main && (
          <Tip label="Make it the cover">
            <button type="button" aria-label="Make it the cover" onClick={onMain} className={TILE_BTN}>
              <IconStar className="size-3.5" />
            </button>
          </Tip>
        )}
        <Tip label="Remove">
          <button type="button" aria-label="Remove the image" onClick={onRemove} className={TILE_BTN}>
            <IconTrash className="size-3.5" />
          </button>
        </Tip>
      </span>
      {onMove && (
        <span className="absolute inset-x-1 bottom-1 flex justify-between">
          <button type="button" aria-label="Move left" disabled={first} onClick={() => onMove(-1)} className={TILE_BTN}>
            <IconArrowLeft className="size-4" />
          </button>
          <button type="button" aria-label="Move right" disabled={last} onClick={() => onMove(1)} className={TILE_BTN}>
            <IconArrowRight className="size-4" />
          </button>
        </span>
      )}
      {drag && <IconMenu aria-hidden className="absolute bottom-2 left-2 size-3.5 text-white/80 drop-shadow" />}
    </div>
  );
}

export function fileItems(files: File[]): { items: ImageItem[]; good: { key: string; file: File }[] } {
  const items: ImageItem[] = [];
  const good: { key: string; file: File }[] = [];
  for (const f of files) {
    const key = newKey();
    const why = badFile(f);
    if (why) items.push({ key, id: null, url: "", state: "bad", fileName: f.name, error: why });
    else {
      items.push({ key, id: null, url: "", state: "uploading", pct: 0, fileName: f.name });
      good.push({ key, file: f });
    }
  }
  return { items, good };
}

// ---------------- Highlights ----------------

export function HighlightsSection({ draft, set, issues, changed }: SectionProps) {
  return (
    <Card id="highlights" title="Highlights" sub="3 to 6 short lines. The form shows them as a list near the top." error={issues["section:highlights"]}>
      <ListEditor
        label="Highlights"
        items={draft.highlights}
        onChange={(v) => set("highlights", v)}
        placeholder="Add a highlight"
        icon={<IconStar className="size-4 text-amber-500" />}
        changed={changed.has("highlights")}
      />
    </Card>
  );
}

// ---------------- Included / Not included (every option) ----------------

export function IncludedSections({ draft, set, changed, issues }: SectionProps) {
  return (
    <div id="sec-included" data-section="included" className="grid scroll-mt-(--sec-offset) grid-cols-2 gap-x-8 gap-y-(--aw-section-gap) max-lg:grid-cols-1">
      <Card title="Included" icon={IconTickSquare} sub="For every option. Each option can add its own.">
        <ListEditor
          label="Included"
          items={draft.included}
          onChange={(v) => set("included", v)}
          placeholder="Add an item, e.g. Bottled water"
          icon={<IconTick className="size-4 text-emerald-600 dark:text-emerald-400" />}
          changed={changed.has("included")}
        />
      </Card>
      <Card title="Not included" icon={IconCloseSquare} sub="For every option. Each option can add its own." error={issues["section:included"]}>
        <ListEditor
          label="Not included"
          items={draft.notIncluded}
          onChange={(v) => set("notIncluded", v)}
          placeholder="Add an item, e.g. Camel ride"
          icon={<IconCross className="size-4 text-destructive" />}
          changed={changed.has("notIncluded")}
        />
      </Card>
    </div>
  );
}

// ---------------- Need to know (4 lists) ----------------

export function KnowSection({ draft, set, changed, issues }: SectionProps) {
  return (
    <Card id="know" title="Need to know" sub="Four short lists, shown at the bottom of the form. Leave a list empty to hide it." error={issues["section:know"]}>
      <div className={cn("grid grid-cols-2 gap-4 max-md:grid-cols-1", changed.has("know") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {KNOW.map((k) => (
          <Field key={k.key} label={k.label}>
            <ListEditor
              label={k.label}
              items={draft.know[k.key]}
              onChange={(v) => set("know", (all) => ({ ...all, [k.key]: v }))}
              placeholder={k.placeholder}
              icon={null}
            />
          </Field>
        ))}
      </div>
    </Card>
  );
}

// ---------------- Trust signals (predefined, ON / OFF) ----------------

/** The owner's predefined badges: each one on or off (the art director's final look comes later). */
export function TrustSection({ draft, set, changed, issues, defs }: SectionProps & { defs: ProductOptions["trustSignals"] }) {
  return (
    <Card id="trust" title="Trust signals" sub="Short badges near the price. Turn on the ones that are true for this product." error={issues["section:trust"]}>
      <ul className={cn("grid grid-cols-2 gap-x-6 max-md:grid-cols-1", changed.has("trust") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {defs.map((t) => {
          const on = draft.trust.includes(t.code);
          return (
            <li key={t.code} className="flex min-h-11 items-center justify-between gap-3 border-b text-[13px] last:border-b-0 md:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
              <span className={cn("flex min-w-0 items-center gap-2", !on && "text-muted-foreground")}>
                <IconTick className={cn("size-4", on ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground/50")} />
                <span className="truncate">{t.label}</span>
              </span>
              <Switch
                checked={on}
                aria-label={`Show “${t.label}”`}
                onCheckedChange={(v) => set("trust", (l) => (v ? defs.map((d) => d.code).filter((c) => c === t.code || l.includes(c)) : l.filter((c) => c !== t.code)))}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------------- People types (predefined, ON / OFF) ----------------

/**
 * The server's types (Adult, Child, Infant…), each on or off for this product. Ages and
 * min / max per booking only when on. Prices per type live in each option.
 */
export function PeopleSection({ draft, set, issues, changed, bad, defs, infantsCount }: SectionProps & { bad: number; defs: PeopleTypeDef[]; infantsCount: boolean | null }) {
  const edit = (code: string, change: Partial<PeopleCell>) => set("people", (p) => ({ ...p, [code]: { ...p[code], ...change } }));
  const GRID = "grid grid-cols-[minmax(0,1fr)_120px_120px_90px_90px] gap-2";
  return (
    <Card id="people" title="People types" sub="Turn on the types this product takes. Min and max are per booking." bad={bad} error={issues["section:people"]}>
      <div className={cn("flex flex-col gap-2", changed.has("people") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className={cn(GRID, "text-[12px] text-muted-foreground max-md:hidden")}>
          <span>Type</span>
          <span>From age</span>
          <span>To age</span>
          <span>Min</span>
          <span>Max</span>
        </div>
        {defs.map((t) => {
          const v = draft.people[t.code];
          if (!v) return null;
          const e = (f: string) => issues[`people:${t.code}:${f}`];
          const digits = (s: string) => s.replace(/\D/g, "").slice(0, 3);
          return (
            <div key={t.code} className={cn(GRID, "items-start max-md:grid-cols-2 max-md:rounded-lg max-md:border max-md:p-2.5", !v.enabled && "max-md:pb-2.5")}>
              <label className="flex h-8 items-center gap-2.5 text-[13px] font-medium max-md:col-span-2 max-md:h-11">
                <Switch checked={v.enabled} onCheckedChange={(on) => edit(t.code, { enabled: on })} aria-label={`Offer ${t.label}`} />
                <span className={cn(!v.enabled && "text-muted-foreground")}>{t.label}</span>
                {t.infant && <span className="text-[11px] font-normal text-muted-foreground">· infants</span>}
              </label>
              {v.enabled ? (
                <>
                  <span>
                    <NumberBox value={v.minAge} unit="years" label={`${t.label} from age`} onChange={(x) => edit(t.code, { minAge: digits(x) })} invalid={Boolean(e("minAge"))} />
                    {e("minAge") && <Err text={e("minAge")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.maxAge} unit="years" label={`${t.label} to age`} onChange={(x) => edit(t.code, { maxAge: digits(x) })} invalid={Boolean(e("maxAge"))} />
                    {e("maxAge") && <Err text={e("maxAge")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.minCount} label={`${t.label} min per booking`} placeholder="0" onChange={(x) => edit(t.code, { minCount: digits(x) })} invalid={Boolean(e("minCount"))} />
                    {e("minCount") && <Err text={e("minCount")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.maxCount} label={`${t.label} max per booking`} placeholder="No limit" onChange={(x) => edit(t.code, { maxCount: digits(x) })} invalid={Boolean(e("maxCount"))} />
                    {e("maxCount") && <Err text={e("maxCount")!} />}
                  </span>
                </>
              ) : (
                <span className="col-span-4 flex h-8 items-center text-[12.5px] text-muted-foreground max-md:col-span-2 max-md:h-auto">Not offered</span>
              )}
            </div>
          );
        })}
        <p className={cn(NOTE, "flex items-center gap-1.5 pt-1")}>
          <IconInfoCircle className="size-3.5 shrink-0" />
          <span>
            Prices for each type are set in every option. Empty max = no limit.
            {infantsCount !== null && (
              <>
                {" "}
                Infants count toward the seats: <b className="font-medium text-foreground">{infantsCount ? "On" : "Off"}</b> (
                <Link href="/configuration/form-settings" className="font-medium text-foreground underline-offset-2 hover:underline">
                  Form settings
                </Link>
                ).
              </>
            )}
          </span>
        </p>
      </div>
    </Card>
  );
}

// ---------------- Cancellation and pickup (with what the form shows) ----------------

function Preview({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[calc(var(--radius)*0.9)] bg-muted/60 px-3.5 py-3 text-[12.5px]">
      <p className="mb-1.5 text-muted-foreground">The form shows</p>
      {children}
    </div>
  );
}

export function CancelPickupSection({ draft, set, issues, changed, hours }: SectionProps & { hours: number[] }) {
  return (
    <Card id="cancel" title="Cancellation and pickup" error={issues["section:cancel"]}>
      <div className={cn("grid grid-cols-2 gap-5 max-md:grid-cols-1", changed.has("cancel") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center gap-2.5 text-[13px] font-semibold">
            <Switch checked={draft.cancelOn} onCheckedChange={(on) => set("cancelOn", on)} aria-label="Free cancellation" />
            Free cancellation
          </label>
          {draft.cancelOn && (
            <span className="flex flex-wrap items-center gap-2 text-[13px]">
              Cancel for free up to
              <OptionSelect value={draft.cancelHours} onChange={(v) => set("cancelHours", v)} options={hours.map((h) => ({ value: String(h), label: String(h) }))} label="Hours before the start" className="w-20" />
              hours before the start.
            </span>
          )}
          <p className={NOTE}>When off, the form shows “No free cancellation”.</p>
        </div>
        <Preview>
          {draft.cancelOn ? (
            <span className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <IconTick className="size-4" />
              Free cancellation up to {draft.cancelHours} hours before
            </span>
          ) : (
            <span className="font-medium">No free cancellation</span>
          )}
        </Preview>
      </div>
      <div className="border-t border-dashed" />
      <div className={cn("grid grid-cols-2 gap-5 max-md:grid-cols-1", changed.has("pickup") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center gap-2.5 text-[13px] font-semibold">
            <Switch checked={draft.pickupOn} onCheckedChange={(on) => set("pickupOn", on)} aria-label="Pickup available" />
            Pickup available
          </label>
          <p className={NOTE}>When on, the form asks for the hotel or pickup address.</p>
          {draft.pickupOn && (
            <Field id="p-pickup-note" label="Pickup note" optional error={issues.pickupNote} help={`${PICKUP_NOTE_MAX} characters at most.`}>
              <Input id="p-pickup-note" value={draft.pickupNote} maxLength={PICKUP_NOTE_MAX + 20} placeholder="e.g. Hotels and riads in Marrakech" onChange={(e) => set("pickupNote", e.target.value)} aria-invalid={issues.pickupNote ? true : undefined} />
            </Field>
          )}
        </div>
        <Preview>
          {draft.pickupOn ? (
            <span className="flex flex-col gap-1.5">
              <span className="font-medium">
                Hotel or pickup address <span className="text-destructive">*</span>
              </span>
              <span className="flex h-9 items-center gap-2 rounded-md border bg-background px-2.5 text-muted-foreground">
                <IconLocation className="size-3.5" />
                e.g. Riad Yasmine, Medina
              </span>
              {draft.pickupNote.trim() && <span className="text-[11.5px] text-muted-foreground">{draft.pickupNote.trim()}</span>}
            </span>
          ) : (
            <span className="text-muted-foreground">No pickup field.</span>
          )}
        </Preview>
      </div>
    </Card>
  );
}

// ---------------- Capacity ----------------

export function CapacitySection({ draft, set, issues, changed, bad }: SectionProps & { bad: number }) {
  const box = (key: "minPeople" | "maxPeople" | "seatsPerDay", part: string, id: string, label: string, help: string) => (
    <Field id={id} label={label} help={help} error={issues[part]}>
      <NumberBox id={id} value={draft[key]} onChange={(v) => set(key, v.replace(/\D/g, "").slice(0, 5))} invalid={Boolean(issues[part])} changed={changed.has(part)} />
    </Field>
  );
  return (
    <Card id="capacity" title="Capacity" sub="The product calendar uses the seats limit to mark full days." bad={bad} error={issues["section:capacity"]}>
      <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
        {box("seatsPerDay", "seats", "p-seats", "Seats limit", "Places per day, all bookings together.")}
        {box("minPeople", "minPeople", "p-min", "Min people per booking", "All types together.")}
        {box("maxPeople", "maxPeople", "p-max", "Max people per booking", "All types together.")}
      </div>
    </Card>
  );
}

// ---------------- Deposit (coming soon) ----------------

function Segment({ options, on }: { options: string[]; on: number }) {
  return (
    <span className="inline-flex rounded-lg border bg-muted/50 p-0.5 opacity-60" aria-disabled>
      {options.map((o, i) => (
        <span key={o} className={cn("rounded-md px-3 py-1.5 text-[12.5px]", i === on ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
          {o}
        </span>
      ))}
    </span>
  );
}

export function DepositSection({ error }: { error?: string }) {
  return (
    <Card id="deposit" title="Deposit" soon sub="Online payment comes later. Today the customer pays the driver." error={error}>
      <div className="flex flex-col gap-4" aria-disabled>
        <Segment options={["Deposit", "Full payment only"]} on={0} />
        <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
          <Field label="Deposit type">
            <Segment options={["Fixed amount", "Percentage"]} on={0} />
          </Field>
          <Field label="Deposit">
            <MoneyBox value="20" onChange={() => {}} disabled label="Deposit" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground opacity-70">
          <input type="checkbox" checked disabled readOnly className="size-4" />
          Allow the customer to pay the full price now
        </label>
      </div>
    </Card>
  );
}

// ---------------- Extras ----------------

const TYPES = [
  { value: "other", label: "Other" },
  { value: "guide", label: "Guide" },
  { value: "meal", label: "Meal" },
];
const PRICING = [
  { value: "perPerson", label: "Per person" },
  { value: "perGroup", label: "Per group" },
];

export function ExtrasSection({ draft, set, issues, changed, bad, defs }: SectionProps & { bad: number; defs: PeopleTypeDef[] }) {
  const edit = (key: string, change: Partial<ExtraRow>) => set("extras", (list) => list.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const types = enabledTypes(draft, defs);
  const GRID = "grid grid-cols-[minmax(0,1fr)_112px_130px_minmax(0,1.2fr)_36px] gap-2";
  return (
    <Card id="extras" title="Extras" sub="Things the customer can add on the form. The total includes them." bad={bad} error={issues["section:extras"]}>
      <div className={cn("flex flex-col gap-2", changed.has("extras") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {draft.extras.length > 0 && (
          <div className={cn(GRID, "text-[12px] text-muted-foreground max-md:hidden")}>
            <span>Extra</span>
            <span>Type</span>
            <span>Pricing</span>
            <span>Price</span>
            <span />
          </div>
        )}
        {draft.extras.map((x) => {
          const guide = x.type === "guide";
          const perType = mealPerPerson(x);
          const e = (f: string) => issues[`extra:${x.key}:${f}`];
          return (
            <div key={x.key} className={cn(GRID, "items-start border-b pb-2 last:border-b-0 max-md:grid-cols-2 max-md:rounded-lg max-md:border max-md:p-2.5")}>
              <span className="max-md:col-span-2">
                <Input value={x.name} maxLength={60} placeholder="e.g. Camel ride" aria-label="Extra name" onChange={(ev) => edit(x.key, { name: ev.target.value })} aria-invalid={e("name") ? true : undefined} />
                {e("name") && <Err text={e("name")!} />}
              </span>
              <OptionSelect value={x.type} onChange={(v) => edit(x.key, { type: v as ExtraType, ...(v === "guide" ? { pricing: "perGroup" as const } : {}) })} options={TYPES} label={`${x.name || "Extra"} type`} className="w-full" />
              {guide ? (
                <Tip label="A guide is always per group.">
                  <span className="flex h-8 items-center justify-between gap-2 rounded-lg border bg-muted/50 px-2.5 text-[13px] max-md:h-11">
                    Per group
                    <IconLock className="size-3.5 text-muted-foreground" />
                  </span>
                </Tip>
              ) : (
                <OptionSelect value={x.pricing} onChange={(v) => edit(x.key, { pricing: v as ExtraRow["pricing"] })} options={PRICING} label={`${x.name || "Extra"} pricing`} className="w-full" />
              )}
              {perType ? (
                <span className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-1.5 max-md:col-span-2">
                  {types.map((t) => (
                    <span key={t.code} className="flex min-w-0 flex-col gap-0.5">
                      <small className="truncate text-[11px] text-muted-foreground">{t.label}</small>
                      <MoneyBox value={x.byType[t.code] ?? ""} onChange={(v) => edit(x.key, { byType: { ...x.byType, [t.code]: v } })} placeholder="0" label={`${x.name} price for ${t.label}`} invalid={Boolean(e("prices")) && !(x.byType[t.code] ?? "").trim()} />
                    </span>
                  ))}
                </span>
              ) : (
                <span className="max-md:col-span-2">
                  <MoneyBox value={x.price} onChange={(v) => edit(x.key, { price: v })} placeholder="0" label={`${x.name || "Extra"} price`} invalid={Boolean(e("price"))} />
                  {e("price") && <Err text={e("price")!} />}
                </span>
              )}
              <Tip label={`Remove ${x.name || "this extra"}`}>
                <button
                  type="button"
                  aria-label={`Remove ${x.name || "this extra"}`}
                  onClick={() => set("extras", (list) => list.filter((y) => y.key !== x.key))}
                  className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:col-span-2 max-md:h-11 max-md:w-full max-md:border"
                >
                  <IconTrash className="size-4" />
                </button>
              </Tip>
              {guide && <small className={cn(NOTE, "col-span-full")}>A guide is always per group.</small>}
              {perType && <small className={cn(NOTE, "col-span-full")}>A meal per person has a price for each people type.</small>}
              {e("prices") && (
                <span className="col-span-full">
                  <Err text={e("prices")!} />
                </span>
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          disabled={draft.extras.length >= 20}
          onClick={() => set("extras", (list) => [...list, { key: newKey(), id: null, name: "", type: "other", pricing: "perPerson", price: "", byType: {} }])}
        >
          <IconPlus />
          Add an extra
        </Button>
      </div>
    </Card>
  );
}
