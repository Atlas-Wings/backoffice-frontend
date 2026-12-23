"use client";

// Products › Promo codes: the menu icon (Iconsax Bulk in the text colour, Bold when strong).
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;
const C = Isx.TicketDiscount as unknown as IconsaxIcon;

export function IconPromo({ className, strong }: AppIconProps) {
  return <C className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={strong ? "Bold" : "Bulk"} color="currentColor" />;
}
