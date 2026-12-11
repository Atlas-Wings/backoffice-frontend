"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Isx from "iconsax-react";
import { IconDanger } from "@/components/app/icons";
import { LogoTile, useWorkspaceIcon } from "@/components/app/workspace-icon";
import { IconUpload } from "@/components/app/config/kit";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/app/tip";
import { checkFaviconFile, FAVICON_ACCEPT, faviconError, removeFavicon, uploadFavicon } from "@/lib/favicon";
import { cn } from "@/lib/utils";
import { DROP_BOX, FAVICON_COPY, FAVICON_ROW, HELP_LINE, PREVIEW_SIZES, Row, Section } from "./parts";

/** A change waiting for Save: a new file (shown from the browser), or removing the icon. */
type Draft = null | { kind: "file"; file: File; preview: string } | { kind: "remove" };

/**
 * The favicon's staged change, kept by the General page so its one "not saved"
 * bar covers it too: a dropped or chosen file only shows in the previews; Remove
 * only marks it. save() uploads or removes (the page's "Save changes").
 */
export function useFaviconDraft() {
  const { url: savedUrl, setUrl } = useWorkspaceIcon();
  const [draft, setDraftState] = useState<Draft>(null);
  /** Saving: the upload progress (0–100); a removal stays at 0. */
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One object URL at a time for the staged file; freed when replaced, and on leaving.
  const setDraft = useCallback(
    (next: Draft) =>
      setDraftState((old) => {
        if (old?.kind === "file") URL.revokeObjectURL(old.preview);
        return next;
      }),
    []
  );
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  useEffect(
    () => () => {
      if (draftRef.current?.kind === "file") URL.revokeObjectURL(draftRef.current.preview);
    },
    []
  );

  const saving = pct !== null;
  const shownUrl = draft?.kind === "file" ? draft.preview : draft?.kind === "remove" ? null : savedUrl;

  /** A picked or dropped file: checked here, then only staged. */
  function stage(picked: File | undefined) {
    if (!picked || saving) return;
    const wrong = checkFaviconFile(picked);
    if (wrong) {
      setError(wrong);
      return;
    }
    setError(null);
    setDraft({ kind: "file", file: picked, preview: URL.createObjectURL(picked) });
  }
  function stageRemove() {
    setError(null);
    // A staged file on top of no saved icon: removing it is just going back.
    setDraft(savedUrl ? { kind: "remove" } : null);
  }
  function discard() {
    setError(null);
    setDraft(null);
  }
  /** Sends the staged change (if any). Throws a readable message on error. */
  async function save() {
    if (!draft) return;
    setPct(0);
    try {
      if (draft.kind === "file") {
        const res = await uploadFavicon(draft.file, setPct);
        setUrl(res.url);
      } else {
        await removeFavicon();
        setUrl(null);
      }
      setDraft(null);
    } catch (err) {
      throw new Error(faviconError(err));
    } finally {
      setPct(null);
    }
  }
  return { draft, savedUrl, shownUrl, saving, pct, error, stage, stageRemove, discard, save };
}

export type FaviconDraft = ReturnType<typeof useFaviconDraft>;

const TYPE_NAMES: Record<string, string> = {
  "image/png": "PNG",
  "image/svg+xml": "SVG",
  "image/x-icon": "ICO",
  "image/vnd.microsoft.icon": "ICO",
  "image/webp": "WebP",
};

/** "PNG · 256 × 256 · 18 KB" for the saved icon: type and weight from the file, size in px from the image. */
function useIconInfo(url: string | null): string | null {
  const [info, setInfo] = useState<{ url: string; text: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    void (async () => {
      try {
        const blob = await (await fetch(url)).blob();
        const dims = await new Promise<string | null>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img.naturalWidth > 0 ? `${img.naturalWidth}\u00a0×\u00a0${img.naturalHeight}\u00a0px` : null);
          img.onerror = () => resolve(null);
          img.src = url;
        });
        const kb = Math.max(1, Math.round(blob.size / 1024));
        const parts = [TYPE_NAMES[blob.type] ?? "Image", dims, `${kb}\u00a0KB`].filter(Boolean);
        if (live) setInfo({ url, text: parts.join(" · ") });
      } catch {
        // No details: the line stays empty.
      }
    })();
    return () => {
      live = false;
    };
  }, [url]);
  return info && info.url === url ? info.text : null;
}

/**
 * Settings › General, first section (owner only): the workspace favicon
 * (design/favicon/api-contract.md). A square drop box (click or drop; a file
 * dragged anywhere on the page shows a full-page drop target), the preview at
 * three sizes next to it, Remove on the description's row. All staged: the
 * page's "not saved" bar saves it with the rest.
 */
export function FaviconSection({ fav }: { fav: FaviconDraft }) {
  const { draft, shownUrl, saving, pct, error, stage, stageRemove } = fav;
  const info = useIconInfo(draft?.kind === "file" ? null : shownUrl);
  const [dropping, setDropping] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // Owner: dragging a file ANYWHERE over the page shows a full-page drop target;
  // dropping anywhere stages it. Only drags that carry files count; Esc hides it.
  const latestStage = useRef(stage);
  useEffect(() => {
    latestStage.current = stage;
  });
  useEffect(() => {
    const hasFiles = (e: globalThis.DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    let depth = 0;
    const enter = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDropping(true);
    };
    const over = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // allow the drop (else the browser opens the file)
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0 || e.relatedTarget === null) {
        depth = 0;
        setDropping(false);
      }
    };
    const drop = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDropping(false);
      latestStage.current(e.dataTransfer?.files?.[0]);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        depth = 0;
        setDropping(false);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("keydown", esc);
    };
  }, []);

  // A staged removal still shows the previews, with the default icon.
  const showPreview = shownUrl !== null || draft?.kind === "remove";

  return (
    <Section id="favicon" title={FAVICON_COPY.section}>
      <Row
        label={FAVICON_COPY.label}
        help={FAVICON_COPY.help}
        changed={draft !== null}
        below={
          <>
            <div aria-busy={saving || undefined} className={FAVICON_ROW}>
              {/* The square drop box (owner): drop or click. With an icon it shows it (hover: "Drop or
                  click to replace"), and a small trash in its top-right corner stages the removal. */}
              <div className="group/drop relative shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => file.current?.click()}
                  aria-label={shownUrl ? "Replace the workspace icon" : undefined}
                  className={cn(
                    DROP_BOX,
                    "relative overflow-hidden",
                    "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                    dropping && "border-primary bg-primary-soft",
                    error && "border-destructive"
                  )}
                >
                  {saving ? (
                    <>
                      <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-muted-foreground motion-reduce:animate-none" />
                      <span className="text-xs font-medium">{draft?.kind === "file" ? `Uploading… ${pct}%` : "Removing…"}</span>
                      {draft?.kind === "file" && (
                        <span className="block h-1 w-[calc(var(--aw-px)*96)] overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                          <span className="block h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${pct}%` }} />
                        </span>
                      )}
                    </>
                  ) : shownUrl ? (
                    <>
                      <LogoTile url={shownUrl} className="size-24 rounded-2xl border max-md:size-16 max-md:rounded-xl" iconClassName="size-12" />
                      {/* Owner: what the file is (type · size in px · weight), then how to replace it. */}
                      <span className="flex max-w-full flex-col items-center gap-0.5 px-1 max-md:gap-0">
                        <span className="max-w-full truncate text-xs font-medium text-foreground max-md:text-center max-md:text-[calc(var(--aw-px)*11)] max-md:leading-tight max-md:whitespace-normal">
                          {draft?.kind === "file" ? FAVICON_COPY.pendingInfo : (info ?? "\u00a0")}
                        </span>
                        <span className="max-w-full truncate text-[calc(var(--aw-px)*11)] text-muted-foreground">{FAVICON_COPY.replaceHint}</span>
                      </span>
                      {/* Hover / focus: how to replace it. */}
                      <span className="absolute inset-0 grid place-items-center bg-background/85 p-3 text-center text-xs font-medium opacity-0 transition-opacity group-hover/drop:opacity-100 group-focus-visible/drop:opacity-100 motion-reduce:transition-none">
                        <span className="flex flex-col items-center gap-1.5">
                          <IconUpload className="size-5 text-primary" />
                          {FAVICON_COPY.replaceHint}
                        </span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary max-md:size-9 max-md:rounded-lg">
                        <IconUpload className="size-6 max-md:size-5" />
                      </span>
                      <span className="text-sm leading-snug font-medium max-md:text-xs">{FAVICON_COPY.dropTitle}</span>
                      <span className="text-[calc(var(--aw-px)*11)] text-muted-foreground">
                        or <span className="font-medium text-primary">click to browse</span>
                      </span>
                    </>
                  )}
                </button>
                {shownUrl && !saving && (
                  <Tip label="Remove icon">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove icon"
                      onClick={stageRemove}
                      className="absolute top-1.5 right-1.5 z-10 size-7 bg-background/80 text-muted-foreground hover:bg-destructive/10 hover:text-destructive max-md:size-9"
                    >
                      <Isx.Trash variant="Bulk" color="currentColor" className="size-4" aria-hidden />
                    </Button>
                  </Tip>
                )}
              </div>
              {showPreview ? (
                // The preview: big / medium / small on one bottom line, ending on the box's bottom edge
                // (each tile shows a bone of its size while the image loads). Not saved: the dot after the row's title.
                <div className="min-w-0">
                  <div className="flex items-end gap-8 max-md:gap-6">
                    {PREVIEW_SIZES.map((p) => (
                      <figure key={p.label} className="relative flex flex-col items-center gap-1.5">
                        <LogoTile url={shownUrl} className={cn("border", p.tile)} iconClassName={p.icon} />
                        {/* Owner: a small column, centred: the size (96 × 96), then the name (muted). Phones: phone sizes. */}
                        <figcaption className="flex flex-col items-center text-xs leading-tight whitespace-nowrap">
                          <span className="text-foreground tabular-nums">
                            <span className="max-md:hidden">
                              {p.px} × {p.px} px
                            </span>
                            <span className="md:hidden">
                              {p.pxPhone} × {p.pxPhone} px
                            </span>
                          </span>
                          <span className="text-[calc(var(--aw-px)*11)] text-muted-foreground">{p.label}</span>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ) : (
                <p className={cn(HELP_LINE, "max-w-[calc(var(--aw-px)*220)] self-center")}>{FAVICON_COPY.dropTypes}. Or drag a file anywhere on this page.</p>
              )}
            </div>
            <input
              ref={file}
              type="file"
              accept={FAVICON_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                stage(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {error && (
              <p role="alert" className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-destructive">
                <IconDanger className="size-4 shrink-0" />
                {error}
              </p>
            )}
            {/* On <body>, above the menu too: the whole window is the drop target. */}
            {dropping &&
              createPortal(
                <div aria-hidden className="pointer-events-none fixed inset-0 z-[200] bg-background/75 p-4 backdrop-blur-[calc(var(--aw-px)*2)] md:p-6">
                  <div className="flex size-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-primary-soft text-center">
                    <span className="grid size-14 place-items-center rounded-2xl bg-background text-primary shadow-sm">
                      <IconUpload className="size-7" />
                    </span>
                    <p className="text-base font-semibold">{FAVICON_COPY.overlayTitle}</p>
                    <p className="text-xs text-muted-foreground">{FAVICON_COPY.dropTypes}</p>
                  </div>
                </div>,
                document.body
              )}
          </>
        }
      />
    </Section>
  );
}
