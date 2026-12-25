"use client";

import { Bone } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { CarFit } from "./car-backdrop";
import { CarImage } from "./car-panel";

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;
/** See-through parts show as a light checkerboard (like an image editor). */
const CHECKER = "bg-[conic-gradient(#f1f1f3_25%,#fff_0_50%,#f1f1f3_0_75%,#fff_0)] bg-[length:16px_16px] dark:bg-[conic-gradient(#27272a_25%,#18181b_0_50%,#27272a_0_75%,#18181b_0)]";

/**
 * Before a car image goes up: the car as it will be saved (plain, fitted in the box) on the panel
 * the back office draws behind every car (the Form settings accent). `results` null = still
 * preparing. Cancel adds nothing.
 */
export function CarPreviewDialog({ count, results, onCancel, onAdd }: { count: number; results: CarFit[] | null; onCancel: () => void; onAdd: () => void }) {
  const n = results?.length ?? count;
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{n === 1 ? "Add this car image?" : `Add these ${n} car images?`}</DialogTitle>
          <DialogDescription>The car is saved on its own. The panel behind it comes from your accent colour in Form settings, so it always matches. This is how it will look.</DialogDescription>
        </DialogHeader>
        <ul className={cn("grid gap-3", n > 1 && "sm:grid-cols-2")} aria-busy={!results || undefined}>
          {(results ?? Array.from({ length: count }, () => null)).map((r, i) => (
            <li key={i} className="flex min-w-0 flex-col gap-1.5">
              <div className={cn("aspect-[3/2] overflow-hidden rounded-[calc(var(--radius)*1.05)] border", CHECKER)}>
                {r ? (
                  <CarImage url={r.url} className="size-full" img={{ alt: `Preview of ${r.file.name}` }} />
                ) : (
                  <Bone w="100%" h={400} r={0} className="size-full!" />
                )}
              </div>
              {r && <span className={cn("truncate text-muted-foreground", T(11.5))}>{r.file.name}</span>}
              {r && !r.failed && !r.hadPanel && !r.transparent && (
                <p className={cn("rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground", T(12))}>Use a PNG with a transparent background so the panel shows behind the car.</p>
              )}
              {r?.hadPanel && <p className={cn("rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground", T(12))}>This image has a panel painted in. It goes up as it is. For a new car, use a PNG of the car only.</p>}
              {r?.failed && <p className={cn("rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground", T(12))}>Could not read this file here. It goes up as it is.</p>}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={!results} onClick={onAdd}>
            {!results ? "Preparing…" : n === 1 ? "Add image" : `Add ${n} images`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
