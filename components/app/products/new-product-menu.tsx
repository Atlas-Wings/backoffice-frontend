"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import { IconAdd } from "@/components/app/config/kit";
import { IconChevronDown } from "@/components/app/icons";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Products › "New product" (owner, design/transfer-product): a small menu, no icons, no header.
// Each item = its title and one muted line (cut with …), a thin line between them.

const KINDS = [
  { label: "Day trip", line: "A tour with options and times", href: "/products/new" },
  { label: "Transfer", line: "A private car from A to B", href: "/products/new-transfer" },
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
      <DropdownMenuContent align="end" className="w-max max-w-[calc(var(--aw-px)*240)] min-w-0">
        {KINDS.map((k, i) => (
          <Fragment key={k.href}>
            {i > 0 && <DropdownMenuSeparator className="mx-0 my-1" />}
            <DropdownMenuItem onClick={() => router.push(k.href)} className="flex-col items-start gap-0 px-2.5 py-1.5 whitespace-normal">
              <span className="text-[calc(var(--aw-px)*12.5)] font-semibold">{k.label}</span>
              <span title={k.line} className="block w-full truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground">
                {k.line}
              </span>
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
