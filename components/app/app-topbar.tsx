"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { SidebarToggle } from "@/components/app/sidebar-toggle";
import { usePrefs } from "@/components/app/preferences-provider";
import { shellStyle } from "@/components/app/shell-style";
import { cn } from "@/lib/utils";
import { breadcrumbs } from "@/lib/nav";
import { usePageCrumbTail } from "@/components/app/page-crumbs";
import { Truncate } from "@/components/app/data-table/truncate";

/**
 * Top of the white page panel: breadcrumbs ("Workspace › Users") on desktop, the
 * page title on phones. The menu button shows here on phones, and on desktop
 * when the sidebar is folded (open, it lives in the sidebar header).
 */
export function AppTopBar({ role }: { role: string }) {
  const pathname = usePathname();
  const { isMobile, state } = useSidebar();
  const crumbs = breadcrumbs(pathname, role, usePageCrumbTail(pathname));
  const current = crumbs[crumbs.length - 1];
  const showTrigger = isMobile || state === "collapsed";
  // Sidebar style Lined: a 52px bar whose bottom line meets the sidebar's (one line across).
  const lined = shellStyle(usePrefs().prefs.sidebar) === "lined";

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 rounded-t-xl border-b bg-background px-3 md:h-16 md:border-b-0 md:px-6",
        lined && "md:mb-4 md:h-[calc(var(--aw-px)*52)] md:rounded-none md:border-b md:px-5"
      )}
    >
      {showTrigger && (
        <>
          <SidebarToggle className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-vertical:h-4 data-vertical:self-center" />
        </>
      )}
      {/* Phones: just where you are. */}
      <p className="truncate font-medium md:hidden">{current.label}</p>
      <Breadcrumb className="hidden md:block">
        <BreadcrumbList className="text-[0.95rem]">
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {index === crumbs.length - 1 ? (
                  <BreadcrumbPage>
                    <Truncate text={crumb.label} className="max-w-[calc(var(--aw-px)*360)]" />
                  </BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink render={<Link href={crumb.href} />}>
                    <Truncate text={crumb.label} className="max-w-[calc(var(--aw-px)*240)]" />
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
