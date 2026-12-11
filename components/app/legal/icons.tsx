"use client";

// Legal pages icons: Iconsax in the text colour (Bulk for the menu, Linear for the editor toolbar).
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;

function make(Icon: unknown, linear = false) {
  const C = Icon as IconsaxIcon;
  function LegalIcon({ className, strong }: AppIconProps) {
    return <C className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={linear ? "Linear" : strong ? "Bold" : "Bulk"} color="currentColor" />;
  }
  return LegalIcon;
}

// Menu
export const IconLegal = make(Isx.Judge);
/** "All brands" in Applies to (a neutral icon). */
export const IconAllBrands = make(Isx.Element3);
// Toolbar
export const IconBold = make(Isx.TextBold, true);
export const IconItalic = make(Isx.TextItalic, true);
export const IconUnderline = make(Isx.TextUnderline, true);
export const IconLinkB = make(Isx.Link1, true);
export const IconUndo = make(Isx.ArrowRotateLeft, true);
export const IconRedo = make(Isx.ArrowRotateRight, true);
export const IconDivider = make(Isx.Minus, true);
export const IconDocument = make(Isx.DocumentText1);
