"use client";

// Settings › Integrations icons: Iconsax in the text colour (Bulk, Linear for the small line icons).
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;

function make(Icon: unknown, variant: "Bulk" | "Bold" | "Linear" = "Bulk") {
  const C = Icon as IconsaxIcon;
  function IntegrationIcon({ className, strong }: AppIconProps) {
    return <C className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={strong ? "Bold" : variant} color="currentColor" />;
  }
  return IntegrationIcon;
}

/** The menu item (Settings › Integrations). */
export const IconIntegrations = make(Isx.Link21);
export const IconKey = make(Isx.Key);
export const IconTest = make(Isx.Flash);
export const IconReplace = make(Isx.Refresh2);
export const IconRename = make(Isx.Edit2);
export const IconTrash = make(Isx.Trash);
export const IconShield = make(Isx.ShieldTick);
export const IconInfo = make(Isx.InfoCircle);
export const IconDanger = make(Isx.Danger);
export const IconOk = make(Isx.TickCircle, "Bold");
export const IconNotSet = make(Isx.Slash);
export const IconAddLine = make(Isx.Add, "Linear");
export const IconLockB = make(Isx.Lock1);
export const IconDragHandle = make(Isx.Menu, "Linear");
export const IconMoveUp = make(Isx.ArrowUp2, "Linear");
export const IconMoveDown = make(Isx.ArrowDown2, "Linear");
export const IconChevron = make(Isx.ArrowDown2, "Linear");
export const IconClock = make(Isx.Clock);
