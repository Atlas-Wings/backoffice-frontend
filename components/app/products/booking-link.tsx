"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconCopy, IconDanger, IconSuccess } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import { bookingLink, productsApi, type LinkBrand } from "@/lib/products";
import { IconLink } from "./icons";

// "Copy booking link" (owner): the public form's link for one product, for a brand's website
// (its Book button). One active brand: copied at once. Several: a small picker first. No active brand: said so.
// Day trips: the booking form (bookingLink). Transfers pass `link` (the Transfer form with the slug and the brand).

export type LinkProduct = { id: string; name: string; active: boolean; /** The form's URL for a brand (default: the day-trip booking form). */ link?: (brandPublicId: string) => string; /** Why the form says "not available" while `active` is false (default: "… is off …"). */ offNote?: string };
const offNote = (p: LinkProduct) => p.offNote ?? `${p.name} is off: the form says “not available” until you turn it on.`;
const urlOf = (p: LinkProduct, brandPublicId: string) => (p.link ? p.link(brandPublicId) : bookingLink(brandPublicId, p.id));

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Old browsers / no permission: a hidden text box and the copy command.
    const t = document.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (!ok) throw new Error("copy");
  }
}

/**
 * `copy(product)` copies the link (or opens the brand picker); `say` shows the "copied"
 * toast. Problems (no brand, brands not loaded, copy refused) show in a small dialog, with
 * the link to copy by hand. Render `dialog` once in the page.
 */
export function useBookingLink(say: (text: ReactNode) => void, opts: { preload?: boolean } = {}) {
  const brands = useRef<Promise<LinkBrand[]> | null>(null);
  // The brands once loaded (the "Open booking form" button opens in the same click: no wait, no popup block).
  const [known, setKnown] = useState<LinkBrand[] | null>(null);
  const [pick, setPick] = useState<{
    product: LinkProduct;
    brands: LinkBrand[];
    /** "open": the picked brand's form opens in a new tab; else the link is copied. */
    mode?: "open";
  } | null>(null);
  useEffect(() => {
    if (!opts.preload) return;
    let live = true;
    brands.current ??= productsApi.brands();
    brands.current.then(
      (l) => live && setKnown(l),
      () => {
        brands.current = null;
      }
    );
    return () => {
      live = false;
    };
  }, [opts.preload]);
  // `copy`: the Copy button next to the link: not tried yet, worked, or failed.
  const [problem, setProblem] = useState<{ text: string; url?: string; copy?: "idle" | "ok" | "failed" } | null>(
    null,
  );

  const done = async (
    product: LinkProduct,
    brand: LinkBrand,
    many: boolean,
  ) => {
    const url = urlOf(product, brand.publicId);
    try {
      await writeClipboard(url);
    } catch {
      // The first try (without a click) was refused: offer the Copy button. The
      // "did not let us copy" text shows only if that button fails too.
      setProblem({ text: "Use the copy button next to the link.", url, copy: "idle" });
      return;
    }
    const forBrand = many ? ` for ${brand.name}` : "";
    say(
      product.active ? (
        `Link copied${forBrand}.`
      ) : (
        <>
          Link copied{forBrand}. {offNote(product)}
        </>
      ),
    );
  };

  const copy = async (product: LinkProduct) => {
    let list: LinkBrand[];
    try {
      brands.current ??= productsApi.brands();
      list = await brands.current;
    } catch (e) {
      brands.current = null;
      setProblem({ text: `Could not load the brands. ${errorMessage(e)}` });
      return;
    }
    if (!list.length)
      return setProblem({
        text: "No active brand. Add a brand (or turn one on) in Configuration › Brands first.",
      });
    if (list.length === 1) return done(product, list[0], false);
    setPick({ product, brands: list });
  };

  /** The form's URL when there is one active brand (the tooltip, the link card); null = not loaded, none or several. */
  const urlFor = (product: LinkProduct) => (known?.length === 1 ? urlOf(product, known[0].publicId) : null);
  /** The brands once loaded (null = not yet): the link card says "no active brand" or "pick one". */
  const brandCount = known?.length ?? null;
  /** Owner: open the public booking form for the product in a new tab (several brands: pick one). */
  const open = async (product: LinkProduct) => {
    let list = known;
    if (!list) {
      try {
        brands.current ??= productsApi.brands();
        list = await brands.current;
        setKnown(list);
      } catch (e) {
        brands.current = null;
        setProblem({ text: `Could not load the brands. ${errorMessage(e)}` });
        return;
      }
    }
    if (!list.length) return setProblem({ text: "No active brand. Add a brand (or turn one on) in Configuration › Brands first." });
    if (list.length === 1) {
      window.open(urlOf(product, list[0].publicId), "_blank", "noopener,noreferrer");
      return;
    }
    setPick({ product, brands: list, mode: "open" });
  };

  const dialog = (
    <>
      <Dialog
        open={problem !== null}
        onOpenChange={(o) => !o && setProblem(null)}
      >
        <DialogContent size="md" className="gap-3">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {problem?.url ? (
                problem.copy === "ok" ? (
                  <>
                    <IconSuccess className="size-4 text-emerald-600 dark:text-emerald-400" />
                    Link copied
                  </>
                ) : (
                  <>
                    {problem.copy === "failed" ? <IconDanger className="size-4 text-destructive" /> : <IconLink className="size-4 text-muted-foreground" />}
                    Copy the link
                  </>
                )
              ) : (
                <>
                  <IconDanger className="size-4 text-destructive" />
                  Can&apos;t copy the link
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {problem?.copy === "ok"
                ? "Paste it where you need it."
                : problem?.copy === "failed"
                  ? "The browser did not let us copy. Select the link and copy it (Ctrl+C)."
                  : problem?.text}
            </DialogDescription>
          </DialogHeader>
          {problem?.url && <CopyRow url={problem.url} onResult={(ok) => setProblem((p) => p && { ...p, copy: ok ? "ok" : "failed" })} />}
        </DialogContent>
      </Dialog>
      <Dialog open={pick !== null} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent size="md" className="gap-3">
          <DialogHeader>
            <DialogTitle>{pick?.mode === "open" ? "Open booking form" : "Copy booking link"}</DialogTitle>
            <DialogDescription>
              {pick?.mode === "open" ? "Which brand's form?" : "Which brand's website is the link for?"}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1.5">
            {pick?.brands.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => {
                    const p = pick.product;
                    const mode = pick.mode;
                    setPick(null);
                    if (mode === "open") window.open(urlOf(p, b.publicId), "_blank", "noopener,noreferrer");
                    else void done(p, b, true);
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-(--radius-control) border px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <IconLink className="size-4 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-[calc(var(--aw-px)*13.5)] font-medium">
                      {b.name}
                    </span>
                    <span className="truncate text-[calc(var(--aw-px)*12)] text-muted-foreground">
                      {b.websiteUrl
                        .replace(/^https?:\/\//, "")
                        .replace(/\/+$/, "")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {pick && !pick.product.active && (
            <p className="text-[calc(var(--aw-px)*12)] text-muted-foreground">{offNote(pick.product)}</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  return { copy, open, urlFor, brandCount, dialog };
}

/**
 * The link + a Copy button (icon only, outside the input, same row). The button
 * is a new click, so the browser often allows the copy now; if not, the old
 * select-and-copy way is tried. "Copied" shows for a moment.
 */
function CopyRow({ url, onResult }: { url: string; onResult: (ok: boolean) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  async function copy() {
    const input = inputRef.current;
    input?.select();
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      ok = document.execCommand?.("copy") ?? false;
    }
    onResult(ok);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <input
        ref={inputRef}
        readOnly
        value={url}
        aria-label="Booking link"
        onFocus={(e) => e.currentTarget.select()}
        autoFocus
        className="h-9 w-full min-w-0 flex-1 rounded-lg border border-input bg-muted/40 px-2.5 font-mono text-[calc(var(--aw-px)*12)] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <Tip label={copied ? "Copied" : "Copy"}>
        <Button type="button" variant="outline" size="icon" aria-label={copied ? "Copied" : "Copy"} onClick={() => void copy()} className="shrink-0">
          {copied ? <IconSuccess className="text-emerald-600 dark:text-emerald-400" /> : <IconCopy />}
        </Button>
      </Tip>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}
