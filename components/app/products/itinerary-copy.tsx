"use client";

import { useState } from "react";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconChevronDown } from "@/components/app/icons";
import { IconCopy } from "./icons";
import { newKey, stopsKey, type ItineraryDraft, type OptionRow } from "./product-model";

// Owner (itinerary copy, simpler): "Copy to option…" opens a menu of the other options (+ "All other options" at the
// end); picking one copies right away. Only a target that already has stops asks first, inline ("Replace the 4 stops
// of …?" Replace / Cancel). The stops are copied as new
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
  // The picked targets waiting for "Replace" (some already have stops); null = nothing to confirm.
  const [ask, setAsk] = useState<string[] | null>(null);
  const others = options.map((o, i) => ({ o, name: optionName(o, i) })).filter((x) => x.o.key !== option.key);
  if (!others.length) return null;
  const empty = option.itinerary.stops.length === 0;
  const pick = (keys: string[]) => {
    const full = others.filter((x) => keys.includes(x.o.key) && x.o.itinerary.stops.length > 0);
    if (full.length) setAsk(keys);
    else onCopy(keys);
  };
  const full = ask ? others.filter((x) => ask.includes(x.o.key) && x.o.itinerary.stops.length > 0) : [];
  const trigger = "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-muted disabled:pointer-events-none disabled:opacity-50 max-md:h-9 [&_svg]:size-3.5";
  return (
    <>
      {empty ? (
        <Tip label="Add a stop first.">
          <span tabIndex={0}>
            <button type="button" disabled className={trigger}>
              <IconCopy />
              Copy to option…
            </button>
          </span>
        </Tip>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger className={trigger}>
            <IconCopy />
            Copy to option…
            <IconChevronDown className="text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-w-[calc(var(--aw-px)*280)] min-w-52">
            {others.map(({ o, name }) => (
              <DropdownMenuItem key={o.key} onClick={() => pick([o.key])}>
                <span title={name} className="min-w-0 flex-1 truncate">
                  {name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{o.itinerary.stops.length ? stopWord(o.itinerary.stops.length) : "No stops"}</span>
              </DropdownMenuItem>
            ))}
            {others.length > 1 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => pick(others.map((x) => x.o.key))}>All other options</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {ask && full.length > 0 && (
        // Owner: the one safety step, inline under the title (no dialog).
        <span role="alert" className="flex basis-full flex-wrap items-center justify-end gap-2 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-xs">
          <span className="min-w-0 flex-1">
            {full.length === 1 ? (
              <>
                Replace the {stopWord(full[0].o.itinerary.stops.length)} of <b className="font-medium">{full[0].name}</b>?
              </>
            ) : (
              <>Replace the stops of {full.map((x) => x.name).join(" and ")}?</>
            )}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => setAsk(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => {
              onCopy(ask);
              setAsk(null);
            }}
          >
            Replace
          </Button>
        </span>
      )}
    </>
  );
}
