import * as Flags from "country-flag-icons/react/3x2";
import { cn } from "@/lib/utils";

type FlagCode = keyof typeof Flags;

/** A real flag (SVG, country-flag-icons): Windows shows emoji flags as two letters. */
export function Flag({ iso, className }: { iso: string; className?: string }) {
  const Svg = Flags[iso.toUpperCase() as FlagCode];
  return (
    <span aria-hidden className={cn("inline-flex h-3.5 w-[calc(var(--aw-px)*21)] flex-none overflow-hidden rounded-[calc(var(--aw-px)*3)] bg-muted shadow-[0_0_0_1px_var(--border)]", className)}>
      {Svg && <Svg className="size-full object-cover" />}
    </span>
  );
}
