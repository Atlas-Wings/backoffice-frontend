"use client";

import { Bone } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { CarBackdrop } from "./car-backdrop";

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;
/** See-through parts show as a light checkerboard (like an image editor). */
const CHECKER = "bg-[conic-gradient(#f1f1f3_25%,#fff_0_50%,#f1f1f3_0_75%,#fff_0)] bg-[length:16px_16px] dark:bg-[conic-gradient(#27272a_25%,#18181b_0_50%,#27272a_0_75%,#18181b_0)]";

/**
 * Before a car image goes up: the picture as it will be saved (the green panel added behind the
 * car, like every live image). `results` null = still drawing. Cancel adds nothing.
 */
export function CarPreviewDialog({ count, results, onCancel, onAdd }: { count: number; results: CarBackdrop[] | null; onCancel: () => void; onAdd: () => void }) {
  const n = results?.length ?? count;
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{n === 1 ? "Add this car image?" : `Add these ${n} car images?`}</DialogTitle>
          <DialogDescription>The panel in your accent colour is added behind the car, so it matches the other vehicle images. This is how it will look.</DialogDescription>
        </DialogHeader>
        <ul className={cn("grid gap-3", n > 1 && "sm:grid-cols-2")} aria-busy={!results || undefined}>
          {(results ?? Array.from({ length: count }, () => null)).map((r, i) => (
            <li key={i} className="flex min-w-0 flex-col gap-1.5">
              <div className={cn("aspect-[3/2] overflow-hidden rounded-[calc(var(--radius)*1.05)] border", CHECKER)}>
                {r ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
                  <img src={r.url} alt={`Preview of ${r.file.name}`} className="size-full object-contain" />
                ) : (
                  <Bone w="100%" h={400} r={0} className="size-full!" />
                )}
              </div>
              {r && <span className={cn("truncate text-muted-foreground", T(11.5))}>{r.file.name}</span>}
              {r && !r.failed && !r.hadPanel && !r.transparent && (
                <p className={cn("rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground", T(12))}>Use a PNG with a transparent background so the panel shows behind the car.</p>
              )}
              {r?.hadPanel && <p className={cn("rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground", T(12))}>This image already has the panel, so it goes up as it is.</p>}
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
