"use client";

// Products icons: Iconsax Bulk in the text colour (Bold when `strong`, like the menu).
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; role?: string; "aria-label"?: string; "aria-hidden"?: boolean }>;

function make(Icon: unknown, linear = false) {
  const C = Icon as IconsaxIcon;
  function ProductIcon({ className, strong, "aria-label": label }: AppIconProps) {
    return (
      <C
        className={cn("size-4 shrink-0", className)}
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        size={24}
        variant={linear ? "Linear" : strong ? "Bold" : "Bulk"}
        color="currentColor"
      />
    );
  }
  return ProductIcon;
}

// Menu
export const IconProducts = make(Isx.Box);
export const IconVehicleClasses = make(Isx.Car);
export const IconLabels = make(Isx.Tag);
export const IconBookings = make(Isx.Receipt2);
export const IconCalendar = make(Isx.Calendar1);
// Page parts
export const IconCalendarB = make(Isx.Calendar);
export const IconTrash = make(Isx.Trash);
export const IconImage = make(Isx.Image);
export const IconGallery = make(Isx.Gallery);
export const IconGalleryAdd = make(Isx.GalleryAdd);
export const IconStar = make(Isx.Star1);
export const IconTick = make(Isx.TickCircle);
export const IconCross = make(Isx.CloseCircle);
export const IconShield = make(Isx.ShieldTick);
export const IconPeople = make(Isx.People);
export const IconClock = make(Isx.Clock);
export const IconMoney = make(Isx.Money);
export const IconCard = make(Isx.Card);
export const IconAddSquare = make(Isx.AddSquare);
export const IconInfoCircle = make(Isx.InfoCircle);
export const IconTickSquare = make(Isx.TickSquare);
export const IconCloseSquare = make(Isx.CloseSquare);
export const IconLock = make(Isx.Lock1);
export const IconActivity = make(Isx.Activity);
export const IconRoute = make(Isx.Routing);
export const IconDocText = make(Isx.DocumentText);
export const IconArrowLeft = make(Isx.ArrowLeft2);
export const IconArrowRight = make(Isx.ArrowRight2);
export const IconMenu = make(Isx.Menu, true);
export const IconPlus = make(Isx.Add, true);
export const IconEnter = make(Isx.ArrowLeft3, true);
export const IconCopy = make(Isx.Copy);
export const IconLink = make(Isx.Link1);
export const IconMore = make(Isx.More, true);
export const IconLayer = make(Isx.Layer);
export const IconDocument = make(Isx.DocumentText);
export const IconChart = make(Isx.Chart);
export const IconLocation = make(Isx.Location);
export const IconSections = make(Isx.Category);
export const IconBadge = make(Isx.Verify);
export const IconFaq = make(Isx.MessageQuestion);
// Calendar
export const IconTicket = make(Isx.Ticket);
export const IconMoneyChange = make(Isx.MoneyChange);
export const IconRotateLeft = make(Isx.RotateLeft);
export const IconUnlock = make(Isx.Unlock);
export const IconMouse = make(Isx.Mouse);
export const IconEdit = make(Isx.Edit2);
export const IconEye = make(Isx.Eye);
export const IconArrowDown = make(Isx.ArrowDown2);
export const IconArrowUp = make(Isx.ArrowUp2);

// Transfer products (design/transfer-product).
export const IconAirplane = make(Isx.Airplane);
export const IconMoon = make(Isx.Moon);
export const IconRepeat = make(Isx.Repeat);
export const IconSend = make(Isx.Send2);
export const IconRules = make(Isx.TaskSquare);
export const IconBag = make(Isx.Bag2);
export const IconBuildings = make(Isx.Buildings2);
