// Batch 19: the fixed icon of each Safety item (Booster seat, Child seat), in the text colour.
// Iconsax has no car seats: two small line drawings at the same 24px grid and weight.
import type { SafetyKind } from "@/lib/bookings";
import { cn } from "@/lib/utils";

export function SafetyIcon({ kind, className }: { kind: SafetyKind; className?: string }) {
  const cls = cn("size-4 shrink-0", className);
  if (kind === "booster")
    return (
      <svg aria-hidden viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {/* A low cushion with two arm rests. */}
        <path d="M4 14.5c0-1.4 1.1-2.5 2.5-2.5h11c1.4 0 2.5 1.1 2.5 2.5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5Z" />
        <path d="M6 12V9.5A1.5 1.5 0 0 1 7.5 8h0A1.5 1.5 0 0 1 9 9.5V12M15 12V9.5A1.5 1.5 0 0 1 16.5 8h0A1.5 1.5 0 0 1 18 9.5V12" />
        <path d="M8 15.5h8" opacity=".5" />
      </svg>
    );
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {/* A tall seat with a head rest and a harness. */}
      <path d="M8 4.5A2.5 2.5 0 0 1 10.5 2h3A2.5 2.5 0 0 1 16 4.5V13" />
      <path d="M6 13h12a1 1 0 0 1 1 1v3a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-3a1 1 0 0 1 1-1Z" />
      <path d="M10 7v6M14 7v6M10 10.5h4" />
    </svg>
  );
}
