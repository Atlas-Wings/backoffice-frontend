"use client";

// Email templates icons: Iconsax in the text colour (Bulk for the menu and empty states, Linear for small buttons).
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;

function make(Icon: unknown, linear = false) {
  const C = Icon as IconsaxIcon;
  function MailIcon({ className, strong }: AppIconProps) {
    return <C className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={linear ? "Linear" : strong ? "Bold" : "Bulk"} color="currentColor" />;
  }
  return MailIcon;
}

/** The menu entry and the list's empty state. */
export const IconEmailTemplates = make(Isx.Sms);
export const IconSendTest = make(Isx.Send2, true);
export const IconReset = make(Isx.ArrowRotateLeft, true);
export const IconDesktop = make(Isx.Monitor, true);
export const IconPhone = make(Isx.Mobile, true);
export const IconVariable = make(Isx.Code1, true);
export const IconCopy = make(Isx.Copy, true);
/** "Show only if": wraps the HTML in {{#if …}}…{{/if}}. */
export const IconShowIf = make(Isx.Eye, true);
