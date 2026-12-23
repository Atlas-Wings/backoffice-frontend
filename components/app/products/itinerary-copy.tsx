"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { IconCopy } from "./icons";
import { newKey, stopsKey, type ItineraryDraft, type OptionRow } from "./product-model";

// Owner (itinerary copy): "Copy to option…" on an option's itinerary. Pick the other options (or "All other
// options"), Copy; a target that has stops asks first ("Its 4 stops will be replaced"). The stops are copied as new
// items (no ids) in the same order, with names, activities, times and admission; the targets become unsaved changes
// and are saved with the product (no backend call here).

export const optionName = (o: OptionRow, i: number) => o.name.trim() || `Option ${i + 1}`;
const stopWord = (n: number) => `${n} ${n === 1 ? "stop" : "stops"}`;

/** A copy of an itinerary for another option: new stop keys, no ids; the route goes with it (same points). */
export function copiedItinerary(it: ItineraryDraft): ItineraryDraft {
  const stops = it.stops.map((s) => ({ ...s, key: newKey(), id: null }));
  return { stops, route: it.route, routeKey: it.route ? stopsKey(stops) : "" };
}

export function CopyItinerary({ option, options, onCopy }: { option: OptionRow; options: OptionRow[]; onCopy: (targetKeys: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const others = options.map((o, i) => ({ o, name: optionName(o, i) })).filter((x) => x.o.key !== option.key);
  if (!others.length) return null;
  const empty = option.itinerary.stops.length === 0;
  const all = picked.length === others.length;
  const toggle = (key: string, on: boolean) => setPicked((p) => (on ? [...p, key] : p.filter((k) => k !== key)));
  const replaced = others.filter((x) => picked.includes(x.o.key) && x.o.itinerary.stops.length > 0);
  const done = () => {
    onCopy(picked);
    setConfirm(false);
    setOpen(false);
  };
  const box = "size-4 shrink-0 accent-[var(--brand)] max-md:size-5";
  const button = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={empty}
      onClick={() => {
        setPicked([]);
        setOpen(true);
      }}
    >
      <IconCopy />
      Copy to option…
    </Button>
  );
  return (
    <>
      {empty ? (
        <Tip label="Add a stop first.">
          <span tabIndex={0}>{button}</span>
        </Tip>
      ) : (
        button
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Copy the itinerary</DialogTitle>
            <DialogDescription>
              {stopWord(option.itinerary.stops.length)} from <b className="font-medium text-foreground">{optionName(option, options.indexOf(option))}</b>, with their activities, times and order.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col">
            {others.length > 1 && (
              <li className="border-b pb-1">
                <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1 text-sm font-medium hover:bg-muted/40 max-md:min-h-11">
                  <input type="checkbox" className={box} checked={all} onChange={(e) => setPicked(e.target.checked ? others.map((x) => x.o.key) : [])} />
                  All other options
                </label>
              </li>
            )}
            {others.map(({ o, name }) => (
              <li key={o.key}>
                <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1 text-sm hover:bg-muted/40 max-md:min-h-11">
                  <input type="checkbox" className={box} checked={picked.includes(o.key)} onChange={(e) => toggle(o.key, e.target.checked)} />
                  <span title={name} className="min-w-0 flex-1 truncate">
                    {name}
                  </span>
                  <span className={cn("shrink-0 text-xs tabular-nums", o.itinerary.stops.length ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{o.itinerary.stops.length ? `${stopWord(o.itinerary.stops.length)} now` : "No stops"}</span>
                </label>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!picked.length} onClick={() => (replaced.length ? setConfirm(true) : done())}>
              Copy{picked.length > 1 ? ` to ${picked.length} options` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={replaced.length === 1 ? `Replace the itinerary of ${replaced[0].name}?` : `Replace ${replaced.length} itineraries?`}
        description={
          replaced.length === 1 ? (
            `Its ${stopWord(replaced[0].o.itinerary.stops.length)} will be replaced.`
          ) : (
            <>Their stops will be replaced: {replaced.map((x) => `${x.name} (${stopWord(x.o.itinerary.stops.length)})`).join(", ")}.</>
          )
        }
        confirmLabel="Replace"
        pendingLabel="Replacing…"
        destructive
        onConfirm={async () => done()}
      />
    </>
  );
}
