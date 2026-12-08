"use client";

import { useRef, useState, type ReactNode } from "react";
import { IconDanger } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import { bookingLink, productsApi, type LinkBrand } from "@/lib/products";
import { IconLink } from "./icons";

// "Copy booking link" (owner): the public form's link for one product, for a brand's website
// (its Book button). One active brand: copied at once. Several: a small picker first.

type LinkProduct = { id: string; name: string; active: boolean };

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
export function useBookingLink(say: (text: ReactNode) => void) {
  const brands = useRef<Promise<LinkBrand[]> | null>(null);
  const [pick, setPick] = useState<{
    product: LinkProduct;
    brands: LinkBrand[];
  } | null>(null);
  const [problem, setProblem] = useState<{ text: string; url?: string } | null>(
    null,
  );

  const done = async (
    product: LinkProduct,
    brand: LinkBrand,
    many: boolean,
  ) => {
    const url = bookingLink(brand.publicId, product.id);
    try {
      await writeClipboard(url);
    } catch {
      setProblem({
        text: "The browser did not let us copy. Select the link and copy it (Ctrl+C).",
        url,
      });
      return;
    }
    const forBrand = many ? ` for ${brand.name}` : "";
    say(
      product.active ? (
        `Link copied${forBrand}.`
      ) : (
        <>
          Link copied{forBrand}. {product.name} is off: the form says &ldquo;not
          available&rdquo; until you turn it on.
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

  const dialog = (
    <>
      <Dialog
        open={problem !== null}
        onOpenChange={(o) => !o && setProblem(null)}
      >
        <DialogContent className="gap-3 sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <IconDanger className="size-4 text-destructive" />
              {problem?.url ? "Copy the link" : "Can't copy the link"}
            </DialogTitle>
            <DialogDescription>{problem?.text}</DialogDescription>
          </DialogHeader>
          {problem?.url && (
            <input
              readOnly
              value={problem.url}
              aria-label="Booking link"
              onFocus={(e) => e.currentTarget.select()}
              autoFocus
              className="h-9 w-full min-w-0 rounded-lg border border-input bg-muted/40 px-2.5 font-mono text-[12px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProblem(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={pick !== null} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent className="gap-3 sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Copy booking link</DialogTitle>
            <DialogDescription>
              Which brand&apos;s website is the link for? The form shows that
              brand.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1.5">
            {pick?.brands.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => {
                    const p = pick.product;
                    setPick(null);
                    void done(p, b, true);
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-(--radius-control) border px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <IconLink className="size-4 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-[13.5px] font-medium">
                      {b.name}
                    </span>
                    <span className="truncate text-[12px] text-muted-foreground">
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
            <p className="text-[12px] text-muted-foreground">
              {pick.product.name} is off: the form says &ldquo;not
              available&rdquo; until you turn it on.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  return { copy, dialog };
}
