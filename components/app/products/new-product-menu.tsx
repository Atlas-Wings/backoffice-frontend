"use client";

import { useRouter } from "next/navigation";
import { IconAdd } from "@/components/app/config/kit";
import { IconChevronDown } from "@/components/app/icons";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Products › "New product" (owner, design/transfer-product): a small menu, no icons, no header.
// Each item = its title and one muted line (cut with …). Owner 2026-12-25: 1.3× the old width (about 183 → 237 units), no line between; tighter items, the standard text sizes.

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
      <DropdownMenuContent align="end" className="w-[calc(var(--aw-px)*237)] max-w-[calc(100vw-1rem)] min-w-0">
        {KINDS.map((k) => (
          <DropdownMenuItem key={k.href} onClick={() => router.push(k.href)} className="min-h-0 flex-col items-start gap-0 px-2 py-1 whitespace-normal">
            <span className="text-[calc(var(--aw-px)*12.5)] leading-snug font-semibold">{k.label}</span>
            <span title={k.line} className="block w-full truncate text-[calc(var(--aw-px)*11.5)] leading-snug text-muted-foreground">
              {k.line}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
