"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

/** The track's size and corner (also used by loader bones of a switch). */
const SWITCH_SHAPE =
  "relative inline-flex h-[18px] w-9 shrink-0 rounded-(--sw-r) [--sw-r:6px] supports-[corner-shape:squircle]:[--sw-r:10px] supports-[corner-shape:squircle]:[corner-shape:squircle]";

/**
 * Switch, Cloudflare (Kumo) look recreated with our tokens (design/general/SPEC-v3.md §8),
 * with the owner's fix: the knob sits 2px inside the track on every side and its
 * corner = the track's corner − 2px, so both are the same shape and the knob never
 * touches the edge. Track 36 × 18, knob 14 × 14. On = --primary (accent / template).
 * The 1px edge is drawn outside the track, so it never meets the knob.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // Size and corner. --sw-r is the track corner; Pill shape rounds it fully (globals.css).
        "group/switch cursor-pointer outline-none [--sw-i:2px]",
        SWITCH_SHAPE,
        // Off.
        "bg-[oklch(0.922_0_0)] shadow-[0_0_0_1px_oklch(0.87_0_0)] dark:bg-[oklch(0.371_0_0)] dark:shadow-[0_0_0_1px_oklch(0.439_0_0)]",
        // On.
        "data-checked:bg-primary dark:data-checked:bg-primary data-checked:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_85%,black)] dark:data-checked:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_85%,white)]",
        // Focus: a 2px --primary ring with a 2px gap.
        "focus-visible:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_85%,black),0_0_0_3px_var(--background),0_0_0_5px_var(--primary)]",
        "dark:focus-visible:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_85%,white),0_0_0_3px_var(--background),0_0_0_5px_var(--primary)]",
        "data-disabled:cursor-not-allowed data-disabled:opacity-50",
        "transition-[background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none absolute top-(--sw-i) left-(--sw-i) size-3.5 rounded-[calc(var(--sw-r)-var(--sw-i))]",
          "supports-[corner-shape:squircle]:[corner-shape:squircle]",
          "bg-white shadow-[0_0_1px_0.5px_oklch(0_0_0/.12),0_1px_2px_oklch(0_0_0/.08)]",
          "dark:bg-[oklch(0.237_0_0)] dark:shadow-[0_0_1px_0.5px_oklch(1_0_0/.10),0_1px_2px_oklch(0_0_0/.30)]",
          "dark:data-checked:bg-[color-mix(in_oklab,var(--primary)_35%,white)]",
          // On: 36 − 2 − 14 = 20px from the left.
          "data-checked:left-[20px] transition-[left,background-color] duration-150 ease-out motion-reduce:transition-none"
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch, SWITCH_SHAPE };
