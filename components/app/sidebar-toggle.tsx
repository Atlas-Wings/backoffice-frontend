"use client";

import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { IconSidebar } from "@/components/app/icons";
import { cn } from "@/lib/utils";

/**
 * Open / fold the menu. No tooltip on purpose (owner): the aria-label says
 * what it does for screen readers. Ctrl/Cmd+B still works (shadcn).
 * The panel icon's arrow points left = "close"; mirrored = "open" (animated).
 * Folded, the button is in the page's top bar (see AppTopBar).
 */
export function SidebarToggle({ className }: { className?: string }) {
  const { toggleSidebar, isMobile, state, openMobile } = useSidebar();
  const isOpen = isMobile ? openMobile : state === "expanded";
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={isOpen ? "Fold the menu" : "Open the menu"}
      aria-expanded={isOpen}
      onClick={toggleSidebar}
      // At rest: just the icon. Hover / focus: the menu items' hover colour in a rounded square:
      // --radius-sm (6px with the default Shape; follows Shape, never a pill).
      className={cn(
        "shrink-0 rounded-sm text-muted-foreground transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:bg-sidebar-accent aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-sidebar-accent aria-expanded:hover:text-sidebar-accent-foreground aria-expanded:focus-visible:bg-sidebar-accent dark:hover:bg-sidebar-accent [&_svg]:size-[calc(var(--aw-px)*18)]",
        className
      )}
    >
      <IconSidebar className={cn("transition-[scale] duration-200 ease-out", !isOpen && "-scale-x-100")} />
    </Button>
  );
}
