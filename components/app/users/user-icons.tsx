"use client";

// Icons the Users page needs that the app map does not have yet. Iconsax Bulk, colour = text colour.
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;

function make(Icon: IconsaxIcon, variant: "Bulk" | "Linear" = "Bulk") {
  function UserIcon({ className }: { className?: string }) {
    return <Icon variant={variant} color="currentColor" aria-hidden className={cn("size-4 shrink-0", className)} />;
  }
  return UserIcon;
}

export const IconInviteMail = make(Isx.Sms as IconsaxIcon);
export const IconActive = make(Isx.TickCircle as IconsaxIcon);
export const IconExpired = make(Isx.Timer1 as IconsaxIcon);
export const IconDisabled = make(Isx.Slash as IconsaxIcon);
export const IconMore = make(Isx.More as IconsaxIcon, "Linear");
export const IconSend = make(Isx.Send2 as IconsaxIcon);
export const IconOpen = make(Isx.Eye as IconsaxIcon);
export const IconRole = make(Isx.Personalcard as IconsaxIcon);
export const IconTwoFactor = make(Isx.Key as IconsaxIcon);
export const IconLog = make(Isx.DocumentText as IconsaxIcon);
export const IconCancel = make(Isx.CloseCircle as IconsaxIcon);
export const IconSearchLine = make(Isx.SearchNormal1 as IconsaxIcon, "Linear");
export const IconPeopleBig = make(Isx.Profile2User as IconsaxIcon);
/** A manager's permissions page. */
export const IconPermissions = make(Isx.ShieldTick as IconsaxIcon);
export const IconEdit = make(Isx.Edit2 as IconsaxIcon);
