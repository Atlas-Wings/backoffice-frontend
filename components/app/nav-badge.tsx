import { cn } from "@/lib/utils";

export type NavBadgeTone = "brand" | "orange" | "green";

/** A count shown next to a menu item ("3"), or "99+" above 99. */
export type NavBadgeInfo = { count: number; tone: NavBadgeTone; label: string };

const TONES: Record<NavBadgeTone, { badge: string; dot: string }> = {
  // The accent colour of Settings › General.
  brand: { badge: "bg-brand text-brand-foreground", dot: "bg-brand" },
  orange: {
    badge: "bg-[#F9B99A] text-[#5C2410] dark:bg-[#F9B99A]/20 dark:text-[#F9B99A]",
    dot: "bg-[#F28C5E] dark:bg-[#F9B99A]",
  },
  green: {
    badge: "bg-[#A8E6C4] text-[#0E4429] dark:bg-[#A8E6C4]/20 dark:text-[#A8E6C4]",
    dot: "bg-[#4CC283] dark:bg-[#A8E6C4]",
  },
};

/**
 * Number badge at the right of a menu item, in the chevron's place: a small
 * pastel rounded square. Fades out with the label when the sidebar folds
 * (it is a direct <span> of the menu button); see NavBadgeDot for that state.
 */
export function NavBadge({ badge, className }: { badge: NavBadgeInfo; className?: string }) {
  return (
    <span
      data-slot="nav-badge"
      className={cn(
        // Settings › General › "Show counters in the sidebar" off: hidden (desktop, folded, phone).
        "ml-auto inline-flex h-[calc(var(--aw-px)*22)] min-w-[calc(var(--aw-px)*22)] shrink-0 items-center justify-center rounded-[calc(var(--radius)*0.65)] px-1.5 text-xs leading-none font-semibold tabular-nums [html[data-nav-counts=off]_&]:hidden",
        TONES[badge.tone].badge,
        className
      )}
    >
      {badge.count > 99 ? "99+" : badge.count}
      <span className="sr-only"> {badge.label}</span>
    </span>
  );
}

/** Folded sidebar: a small dot on the item's icon instead of the number. */
export function NavBadgeDot({ badge }: { badge: NavBadgeInfo }) {
  return (
    <i
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-[calc(var(--aw-px)*7)] left-[calc(var(--aw-px)*22)] size-2 rounded-full opacity-0 ring-2 ring-sidebar transition-opacity duration-200 ease-out group-data-[collapsible=icon]:opacity-100 [html[data-nav-counts=off]_&]:hidden",
        TONES[badge.tone].dot
      )}
    />
  );
}
