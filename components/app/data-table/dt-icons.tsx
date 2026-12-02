"use client";

// Icons the table needs that the app map (components/app/icons.tsx) does not
// have yet. Same set and style: Iconsax Bulk, colour = text colour.
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;
type Props = { className?: string; linear?: boolean };

function make(Icon: IconsaxIcon) {
  function DtIcon({ className, linear }: Props) {
    return <Icon variant={linear ? "Linear" : "Bulk"} color="currentColor" aria-hidden className={cn("size-4 shrink-0", className)} />;
  }
  return DtIcon;
}

export const IconLock = make(Isx.Lock as IconsaxIcon);
export const IconSortDown = make(Isx.ArrowDown as IconsaxIcon);
export const IconUp = make(Isx.ArrowUp2 as IconsaxIcon);
export const IconDown = make(Isx.ArrowDown2 as IconsaxIcon);
export const IconPrev = make(Isx.ArrowLeft2 as IconsaxIcon);
export const IconNext = make(Isx.ArrowRight2 as IconsaxIcon);
export const IconRefresh = make(Isx.Refresh as IconsaxIcon);
export const IconColumns = make(Isx.Category as IconsaxIcon);
export const IconCompact = make(Isx.RowVertical as IconsaxIcon);
export const IconComfortable = make(Isx.Grid1 as IconsaxIcon);
export const IconDone = make(Isx.TickCircle as IconsaxIcon);
export const IconKeyboard = make(Isx.Keyboard as IconsaxIcon);
export const IconRemove = make(Isx.CloseCircle as IconsaxIcon);
export const IconCalendar = make(Isx.Calendar as IconsaxIcon);
export const IconPeople = make(Isx.Profile2User as IconsaxIcon);
export const IconDocument = make(Isx.DocumentText as IconsaxIcon);
export const IconNoMatch = make(Isx.SearchStatus as IconsaxIcon);
export const IconOffline = make(Isx.CloudCross as IconsaxIcon);
export const IconSystem = make(Isx.Setting2 as IconsaxIcon);
