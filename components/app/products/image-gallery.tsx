"use client";

import { useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { IconDanger } from "@/components/app/icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconArrowRight, IconGalleryAdd, IconMenu, IconPlus, IconStar, IconTrash } from "./icons";
import { NOTE, useReorder } from "./product-fields";
import { badFile, newKey, type ImageItem } from "./product-model";
import { CarPanel } from "./car-panel";

// The image gallery (owner): the dashed COVER card (like the workspace icon in Settings ›
// General), then the other images in a row and "+ Add". Products and vehicle classes use it.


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

/** "JPG", "PNG", "WEBP" from a content type or a file name / URL. */
const kindOf = (im: ImageItem) => {
  const t = im.contentType ?? im.file?.type ?? "";
  const ext = t ? t.split("/")[1] : (im.fileName ?? im.url).split("?")[0].split(".").pop() ?? "";
  return ext.replace("jpeg", "jpg").toUpperCase();
};
const kb = (n: number | undefined) => (n == null ? null : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export type GalleryUpload = (files: File[], opts?: { cover?: boolean }) => void;
export type SetImages = (next: ImageItem[] | ((list: ImageItem[]) => ImageItem[])) => void;

/**
 * Images (owner): the dashed card is the COVER card, like the workspace icon in Settings ›
 * General. Empty: "drop or click". With a cover: its preview, a bin to remove it, and a line
 * "JPG · 1200 × 800 px · 240 KB" + "Drop or click to replace". The other images follow in a row
 * (drag or arrows to change the order; ★ makes one the cover). Files dropped anywhere on the page
 * are added (the editor's full-page drop). A new product keeps them here until it is created.
 */
export function ImageGallery({
  list,
  setList,
  upload,
  changed = false,
  canUpload,
  max,
  createWord = "the product",
  stagedSub,
  hideTitle = false,
  wrapSub = false,
  className,
  car = false,
}: {
  list: ImageItem[];
  setList: SetImages;
  upload: GalleryUpload;
  changed?: boolean;
  /** false: a new item (not saved): images are staged and go up after it is created. */
  canUpload: boolean;
  max: number;
  /** "the product", "the class" (the staged note). */
  createWord?: string;
  /** The line under the title while images are staged (default: "They upload when you create …"). */
  stagedSub?: string;
  /** Inside a sheet section already called "Images". */
  hideTitle?: boolean;
  /** The line under the title on up to two lines (else one line cut with "…"). */
  wrapSub?: boolean;
  /** On the root, e.g. flex-1 to fill a column. */
  className?: string;
  /** Vehicle class images: 3:2 boxes with the panel drawn behind each car (car-panel.tsx), the car contained. */
  car?: boolean;
}) {
  const add = useRef<HTMLInputElement>(null);
  const replace = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);
  const [dims, setDims] = useState<{ key: string; w: number; h: number } | null>(null);
  const fine = useFinePointer();
  const order = useReorder(list, (next) => setList(next));
  const shown = (i: ImageItem) => i.state === "ok" || i.state === "staged";
  const remove = (key: string) => setList((l) => l.filter((i) => i.key !== key));
  const makeMain = (key: string) => setList((l) => [...l.filter((i) => i.key === key), ...l.filter((i) => i.key !== key)]);
  /** Swap with the previous / next shown image. */
  const move = (key: string, by: -1 | 1) =>
    setList((l) => {
      const ok = l.map((x, i) => (shown(x) ? i : -1)).filter((i) => i >= 0);
      const at = ok.indexOf(l.findIndex((x) => x.key === key));
      const to = ok[at + by];
      if (at < 0 || to === undefined) return l;
      const next = [...l];
      [next[ok[at]], next[to]] = [next[to], next[ok[at]]];
      return next;
    });
  const okKeys = list.filter(shown).map((i) => i.key);
  const cover = list.find(shown) ?? null;
  const full = list.filter((i) => i.state !== "bad").length >= max;
  const isFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  // Dropping ON the cover card replaces the cover (the page-wide drop adds).
  const coverDrop = {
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
      e.stopPropagation();
      setHover(false);
      upload([...e.dataTransfer.files], { cover: Boolean(cover) });
    },
  };
  const info = cover ? [kindOf(cover), dims?.key === cover.key ? `${dims.w} × ${dims.h} px` : null, kb(cover.bytes ?? cover.file?.size)].filter(Boolean).join(" · ") : "";
  const sub = canUpload ? `The cover first. JPG, PNG or WebP, 5 MB, ${max} at most.` : (stagedSub ?? `They upload when you create ${createWord}. JPG, PNG or WebP, 5 MB.`);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {!hideTitle && <span className="text-[calc(var(--aw-px)*13)] font-medium">Images</span>}
      <p className={cn(NOTE, "-mt-0.5 mb-1 min-w-0")}>
        {wrapSub ? <span className="line-clamp-2">{sub}</span> : <Truncate text={sub} />}
      </p>
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col rounded-[calc(var(--radius)*0.9)]", changed && "ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {/* The cover card. */}
        <div className="group/cover relative flex min-h-44 flex-1">
          <button
            type="button"
            {...coverDrop}
            onClick={() => (cover ? replace : add).current?.click()}
            aria-label={cover ? "Replace the cover image" : "Add images"}
            className={cn(
              "relative flex min-h-44 w-full flex-1 flex-col items-center justify-center gap-2 overflow-hidden rounded-[calc(var(--radius)*0.9)] border border-dashed bg-muted/30 p-5 text-center text-muted-foreground transition-colors outline-none hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              hover && "border-primary bg-primary-soft text-primary"
            )}
          >
            {cover ? (
              <>
                {/* Owner: like the workspace icon card (Settings › General): a contained preview of a fixed
                    size, centred, in a small rounded frame; then what the file is and how to replace it. */}
                <span className={cn("relative grid h-48 w-72 max-w-full shrink-0 place-items-center overflow-hidden rounded-2xl border bg-background max-md:aspect-[3/2] max-md:h-auto max-md:w-full max-md:rounded-xl", car && "aspect-[3/2] h-auto")}>
                  {car && <CarPanel />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.url}
                    alt=""
                    draggable={false}
                    onLoad={(e) => setDims({ key: cover.key, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                    className={cn("size-full object-contain", car && "relative")}
                  />
                </span>
                <span className="flex max-w-full flex-col items-center gap-0.5 px-1 max-md:gap-0">
                  <span className="max-w-full truncate text-xs font-medium text-foreground tabular-nums max-md:text-[calc(var(--aw-px)*11)] max-md:leading-tight">{info || "\u00a0"}</span>
                  <span className="max-w-full truncate text-[calc(var(--aw-px)*11)] text-muted-foreground">Drop or click to replace</span>
                </span>
                <span className="absolute top-2 left-2 rounded-md bg-foreground px-1.5 py-0.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-background">Cover</span>
                {cover.state === "staged" && <span className="absolute top-2 left-16 rounded-md bg-amber-500 px-1.5 py-0.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-black">Not uploaded yet</span>}
                {/* Hover / focus / a file over it: how to replace it (the same as the icon card). */}
                <span className={cn("absolute inset-0 grid place-items-center bg-background/85 p-3 text-center text-xs font-medium text-foreground opacity-0 transition-opacity group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 motion-reduce:transition-none", hover && "text-primary opacity-100")}>
                  <span className="flex flex-col items-center gap-1.5">
                    <IconGalleryAdd className="size-5 text-primary" />
                    {hover ? "Drop to replace the cover" : "Drop or click to replace"}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                  <IconGalleryAdd className="size-6" />
                </span>
                <span className="text-sm leading-snug font-medium text-foreground">{hover ? "Drop to add" : "Drop images here"}</span>
                <span className="text-[calc(var(--aw-px)*11)]">
                  or <span className="font-medium text-primary">click to browse</span> · or anywhere on this page
                </span>
              </>
            )}
          </button>
          {cover && (
            <Tip label="Remove the cover">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove the cover image"
                onClick={() => remove(cover.key)}
                className="absolute top-1.5 right-1.5 z-10 size-7 bg-background/80 text-muted-foreground hover:bg-destructive/10 hover:text-destructive max-md:size-9"
              >
                <IconTrash className="size-4" />
              </Button>
            </Tip>
          )}
        </div>
        {/* The other images: a row after the cover (side scroll when there are many), then "Add". */}
        {cover && (
          <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pt-1 pb-1.5">
            {list.map((im, i) => {
              if (!shown(im) || im.key === cover.key) return null;
              const at = okKeys.indexOf(im.key);
              return (
                <ImageTile
                  key={im.key}
                  im={im}
                  main={false}
                  over={order.over === i}
                  drag={fine ? order.handlers(i) : undefined}
                  onRemove={() => remove(im.key)}
                  onMain={() => makeMain(im.key)}
                  onMove={fine ? undefined : (by) => move(im.key, by)}
                  first={at <= 1}
                  last={at === okKeys.length - 1}
                  car={car}
                />
              );
            })}
            {!full && (
              <button
                type="button"
                onClick={() => add.current?.click()}
                aria-label="Add images"
                className={cn("grid w-28 shrink-0 place-items-center rounded-[calc(var(--radius)*0.8)] border border-dashed text-muted-foreground outline-none hover:border-foreground/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:w-32", car ? "aspect-[3/2]" : "aspect-4/3")}
              >
                <span className="flex flex-col items-center gap-1 text-xs">
                  <IconPlus className="size-4" />
                  Add
                </span>
              </button>
            )}
          </div>
        )}
        {/* Uploads in progress and refused files: full-width lines. */}
        {list.some((im) => im.state === "uploading" || im.state === "bad") && (
          <div className="mt-2 flex flex-col gap-1.5">
            {list.map((im) =>
              im.state === "uploading" || im.state === "bad" ? <ImageTile key={im.key} im={im} main={false} over={false} onRemove={() => remove(im.key)} onMain={() => {}} first last /> : null
            )}
          </div>
        )}
        <input
          ref={add}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) upload([...e.target.files]);
            e.target.value = "";
          }}
        />
        <input
          ref={replace}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) upload([...e.target.files], { cover: true });
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

const TILE_BTN = "grid size-6 place-items-center rounded-md bg-background/90 text-foreground shadow-sm hover:bg-background disabled:opacity-40 max-md:size-8";

/** Every image the same size; the first (the cover) has an outline and a "Cover" tag. Upload / refused: a full-width line. */
function ImageTile({ im, main, over, drag, onRemove, onMain, onMove, first, last, car = false }: { im: ImageItem; main: boolean; over: boolean; drag?: object; onRemove: () => void; onMain: () => void; onMove?: (by: -1 | 1) => void; first: boolean; last: boolean; car?: boolean }) {
  if (im.state === "bad")
    return (
      <div className="flex min-w-0 items-center gap-2 rounded-[calc(var(--radius)*0.8)] border border-destructive/50 bg-destructive/5 py-1.5 pr-1 pl-2.5 text-[calc(var(--aw-px)*11.5)]">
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
        <span className="flex justify-between gap-2 text-[calc(var(--aw-px)*11.5)] text-muted-foreground">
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
      data-drag-row
      {...drag}
      className={cn(
        "group/img relative w-28 shrink-0 overflow-hidden rounded-[calc(var(--radius)*0.8)] border bg-muted max-md:w-32",
        drag && "cursor-grab active:cursor-grabbing",
        car ? "aspect-[3/2] bg-background" : "aspect-4/3",
        main && "outline-2 outline-offset-2 outline-foreground",
        over && "ring-3 ring-primary/60"
      )}
    >
      {car && <CarPanel />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={im.url} alt="" draggable={false} className={car ? "relative size-full object-contain" : "size-full object-cover"} />
      {main && <span className="absolute top-2 left-2 rounded-md bg-foreground px-1.5 py-0.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-background">Cover</span>}
      {im.state === "staged" && (
        <span title="Uploads when you create the product" className="absolute bottom-1.5 left-1.5 rounded-md bg-amber-500 px-1 py-px text-[calc(var(--aw-px)*10)] font-semibold text-black">
          New
        </span>
      )}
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

/** `staged`: a new product keeps good files in the browser (a preview) until it is created. */
export function fileItems(files: File[], staged = false): { items: ImageItem[]; good: { key: string; file: File }[] } {
  const items: ImageItem[] = [];
  const good: { key: string; file: File }[] = [];
  for (const f of files) {
    const key = newKey();
    const why = badFile(f);
    if (why) items.push({ key, id: null, url: "", state: "bad", fileName: f.name, error: why });
    else {
      items.push(
        staged
          ? { key, id: null, url: URL.createObjectURL(f), state: "staged", fileName: f.name, file: f, contentType: f.type, bytes: f.size }
          : { key, id: null, url: "", state: "uploading", pct: 0, fileName: f.name, contentType: f.type, bytes: f.size }
      );
      good.push({ key, file: f });
    }
  }
  return { items, good };
}

