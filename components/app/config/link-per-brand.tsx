"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Truncate } from "@/components/app/data-table/truncate";
import { TableTip } from "@/components/app/data-table/table-tip";
import { IconChevronLeft, IconChevronRight } from "@/components/app/icons";
import { api } from "@/lib/api";
import { trackingLinkPath, type Brand, type Channel, type TrackingLink } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { CopyButton } from "./kit";

const ARROW =
  "inline-grid size-7 shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] border bg-background text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 max-md:size-10 [&_svg]:size-3.5";

/**
 * Opened channel row: "Link per brand" (brands v2 §6, owner: no card around it).
 * The brand logo + name, a small gap, the read-only link for this channel + that
 * brand (the website home page, no campaign; the server builds it), a copy
 * button, then ‹ 2 / 4 › through the ACTIVE brands. Stacked on phones.
 */
export function LinkPerBrand({ channel, brands, say, stacked }: { channel: Channel; brands: Brand[]; say: (t: string) => void; stacked?: boolean }) {
  const active = brands.filter((b) => b.active);
  const [at, setAt] = useState(0);
  const brand = active[Math.min(at, active.length - 1)] ?? null;
  // The link per brand, from the server (GET /config/tracking-link). Nothing is saved.
  const [links, setLinks] = useState<Record<string, string | null>>({});
  const key = brand ? brand.id : "";
  useEffect(() => {
    if (!brand || key in links) return;
    let gone = false;
    api<TrackingLink>(trackingLinkPath(brand.id, channel.id)).then(
      (t) => !gone && setLinks((l) => ({ ...l, [key]: t.url })),
      () => !gone && setLinks((l) => ({ ...l, [key]: null }))
    );
    return () => {
      gone = true;
    };
  }, [brand, channel.id, key, links]);

  if (!brand) {
    return (
      <p className="rounded-(--radius) border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
        No active brand yet, so there is no link to copy.{" "}
        <Link href="/configuration/brands" className="font-medium text-foreground underline-offset-2 hover:underline">
          Add or turn on a brand in Brands
        </Link>
      </p>
    );
  }
  const url = links[key];
  const n = active.length;
  return (
    <div className={cn("flex min-w-0 gap-2.5", stacked ? "flex-col items-stretch" : "items-center")}>
      <span className={cn("flex min-w-0 items-center gap-2", !stacked && "w-[calc(var(--aw-px)*180)] shrink-0")}>
        <BrandLogo brand={brand} size={22} />
        <Truncate text={brand.name} className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-semibold" />
      </span>
      <span className="flex h-8 min-w-0 flex-1 items-center gap-1 rounded-(--radius-control) border bg-muted/60 pr-1 pl-2.5 max-md:h-10">
        {url === undefined ? (
          <span className="h-2 w-2/3 animate-pulse rounded bg-muted-foreground/20 motion-reduce:animate-none" />
        ) : url === null ? (
          <span className="truncate text-xs text-muted-foreground">Could not make the link. Try again later.</span>
        ) : (
          <>
            <Truncate text={url} className="flex-1 font-mono text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground" />
            <CopyButton text={url} label="Copy link" done={`Copied the ${channel.name} link for ${brand.name}.`} say={say} />
          </>
        )}
      </span>
      <span className={cn("flex shrink-0 items-center gap-1.5", stacked && "justify-between")}>
        <TableTip label="Previous brand">
          <button type="button" aria-label="Previous brand" disabled={n < 2} onClick={() => setAt((i) => (i - 1 + n) % n)} className={ARROW}>
            <IconChevronLeft />
          </button>
        </TableTip>
        <span className="min-w-9 text-center text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {Math.min(at, n - 1) + 1} / {n}
        </span>
        <TableTip label="Next brand">
          <button type="button" aria-label="Next brand" disabled={n < 2} onClick={() => setAt((i) => (i + 1) % n)} className={ARROW}>
            <IconChevronRight />
          </button>
        </TableTip>
      </span>
    </div>
  );
}
