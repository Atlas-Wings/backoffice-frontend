"use client";

import { useRouter } from "next/navigation";
import { IconAdd } from "@/components/app/config/kit";
import { IconChevronDown } from "@/components/app/icons";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { IconRoute, IconVehicleClasses } from "./icons";

// Products › "New product" (owner, design/transfer-product). Owner 2026-12-31: the choices look like real buttons, the
// size of the button: the menu is exactly as wide as the button and lines up with its edges (wider only if the
// words need it: never cut), each choice the button's height, text size and icon size. The short line is the tooltip.

const KINDS = [
  { label: "Day trip", line: "A tour with options and times", href: "/products/new", Icon: IconRoute },
  { label: "Transfer", line: "A private car from A to B", href: "/products/new-transfer", Icon: IconVehicleClasses },
] as const;

export function NewProductMenu() {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="New product" className={cn(buttonVariants(), "max-md:size-11 max-md:px-0")}>
        <IconAdd />
        <span className="max-md:sr-only">New product</span>
        <IconChevronDown className="size-3.5 opacity-80 max-md:hidden" />
      </DropdownMenuTrigger>
      {/* The button's width (Base UI's --anchor-width); the content's own p-1 is kept, so the rows are inset evenly. */}
      <DropdownMenuContent align="end" className="w-max min-w-(--anchor-width) max-w-[calc(100vw-1rem)]">
        {KINDS.map((k) => (
          <DropdownMenuItem
            key={k.href}
            title={k.line}
            onClick={() => router.push(k.href)}
            // In rem, not the theme's spacing: menus scale their own sizes down (aw-layer), the button doesn't.
            className="h-[2rem] gap-[0.375rem] rounded-md px-[0.625rem] py-0 text-[0.875rem] font-medium whitespace-nowrap max-md:h-[44px] max-md:px-3 [&_svg:not([class*='size-'])]:size-[1rem]"
          >
            <k.Icon />
            {k.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
