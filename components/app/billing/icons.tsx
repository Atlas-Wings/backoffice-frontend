"use client";

// Workspace › Billing: the menu icon (Iconsax Bulk in the text colour, Bold when strong) and the documents' icons.
import type { ComponentType } from "react";
import * as Isx from "iconsax-react";
import type { AppIconProps } from "@/components/app/icons";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;
const make = (I: unknown, variant: "Bulk" | "Linear" = "Bulk") => {
  const C = I as IconsaxIcon;
  function Icon({ className }: { className?: string }) {
    return <C className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={variant} color="currentColor" />;
  }
  return Icon;
};
const Billing = Isx.ReceiptText as unknown as IconsaxIcon;

export function IconBilling({ className, strong }: AppIconProps) {
  return <Billing className={cn("size-4 shrink-0", className)} aria-hidden size={24} variant={strong ? "Bold" : "Bulk"} color="currentColor" />;
}
export const IconReceipt = make(Isx.Receipt1);
export const IconInvoice = make(Isx.ReceiptText);
export const IconInvoiceAdd = make(Isx.ReceiptAdd);
export const IconView = make(Isx.Eye);
export const IconDownloadDoc = make(Isx.DocumentDownload);
export const IconEditDoc = make(Isx.Edit2);
