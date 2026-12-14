"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { IconChevronRight } from "@/components/app/icons";
import { LogoTile, useWorkspaceIcon } from "@/components/app/workspace-icon";
import { SidebarToggle } from "@/components/app/sidebar-toggle";
import { LogoutDialog } from "@/components/auth/logout-buttons";
import { NavBadge, NavBadgeDot, type NavBadgeInfo } from "@/components/app/nav-badge";
import { useNavBadges } from "@/components/app/use-nav-badges";
import { usePrefs } from "@/components/app/preferences-provider";
import { showsNavCount } from "@/lib/preferences";
import { useTooltipsOn } from "@/components/app/tip";
import { MARKER, SHELL_VARIANT, shellStyle } from "@/components/app/shell-style";
import type { CurrentUser } from "@/lib/auth-types";
import { activePlace, NAV_NONE, NAV_OPEN_COOKIE, navFor, type NavItem } from "@/lib/nav";
import { userName } from "@/lib/users";
import { cn } from "@/lib/utils";

/**
 * Roomy rows, calm grey text, dark text on the active pill (owner reference). The active
 * icon stays Bulk (two tones: its second part is the same colour at 40%) in the accent
 * colour, so it reads as two shades of the accent in light and dark (owner).
 */
const ITEM =
  "h-(--aw-item-h) gap-2.5 px-2 text-[calc(0.9rem*var(--aw-text-scale))] text-sidebar-foreground/65 hover:text-sidebar-foreground data-active:bg-brand-soft data-active:font-medium data-active:text-sidebar-foreground data-active:hover:bg-brand-soft data-active:[&>svg:first-child]:text-brand [&_svg]:size-[calc(var(--aw-px)*18)] max-md:h-[max(calc(var(--aw-px)*44),var(--aw-item-h))]";

/**
 * Items sit a little to the right of their category label: the label starts at
 * the group's edge, icons 8px in. Icons are at the same x open or folded, so
 * nothing moves sideways while the sidebar animates.
 */
const MENU_INSET = "gap-0.5";
const LABEL = "h-6 px-0 text-xs text-sidebar-foreground/50";

/** One timing for every sidebar motion (width, fades, sub-lists, chevrons). */
const MOTION = "duration-200 ease-out";

/** Sub-list height: from 0 to its real height and back, with a light fade. */
const PANEL = `h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] ${MOTION} data-starting-style:h-0 data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:opacity-0`;

/** Log out: on hover / keyboard focus only its icon turns red (text and background as the other items). */
const LOGOUT = "[&>svg]:transition-colors hover:[&>svg]:text-destructive focus-visible:[&>svg]:text-destructive active:[&>svg]:text-destructive";

/**
 * Sub-list guide line (owner reference): one thin line from under the parent's
 * icon down to the last child; each child gets its own branch with a rounded
 * elbow that stops a little before its label. Per item: ::before = line down
 * to the item's middle + elbow + branch; ::after = line on to the next item
 * (not after the last one). Solid colour, so the overlaps never show.
 */
const SUB_LIST = "mx-0 ml-4 translate-x-0 gap-0.5 border-l-0 px-0 py-1";
const SUB_ITEM =
  "relative pl-[calc(var(--aw-px)*18)] before:pointer-events-none before:absolute before:top-0 before:bottom-1/2 before:left-0 before:w-3.5 before:rounded-bl-[calc(var(--radius)*0.9)] before:border-b before:border-l before:border-(--nav-line) first:before:-top-1 after:pointer-events-none after:absolute after:top-[calc(50%-calc(var(--aw-px)*9))] after:-bottom-0.5 after:left-0 after:border-l after:border-(--nav-line) last:after:hidden";

/** Number at the right; folded, a dot on the icon. */
function Badge({ badge }: { badge: NavBadgeInfo }) {
  return (
    <>
      <NavBadge badge={badge} />
      <NavBadgeDot badge={badge} />
    </>
  );
}

/** "Open sub-menus on hover": wait this long before opening or closing (no flicker). */
const HOVER_DELAY = 150;

function saveOpen(id: string | null) {
  document.cookie = `${NAV_OPEN_COOKIE}=${id ?? NAV_NONE}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

/** Left menu: user card on top, the role's categories, and help / settings / log out at the bottom. */
export function AppSidebar({ user, savedOpen }: { user: CurrentUser; savedOpen: string | null }) {
  const pathname = usePathname();
  const { isMobile, setOpen, setOpenMobile, state, peeking } = useSidebar();
  // Settings › General › Sidebar (Inset, Flush, Floating, Lined), live.
  const { prefs } = usePrefs();
  const look = shellStyle(prefs.sidebar);
  // Comfort: folded items name themselves in a tooltip, unless tooltips are off or
  // the menu opens on hover (then the labels show anyway; no tooltip flash first).
  const tipsOn = useTooltipsOn();
  const tip = (label: string) => (tipsOn && !prefs.menuOpenOnHover ? label : undefined);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const { url: logoUrl } = useWorkspaceIcon();
  // Only the pages this user can view (permissions); the owner sees all.
  const menu = navFor(user.role, user.permissions ?? null);
  const hasActionLog = menu.some((c) => c.items.some((i) => i.id === "action-log"));
  const allBadges = useNavBadges(user.id, pathname, hasActionLog, menu.some((c) => c.items.some((i) => i.id === "bookings")));
  // Settings › General: each item's own box (the master switch also hides them in CSS, from the first paint).
  const badges = Object.fromEntries(Object.entries(allBadges).filter(([id]) => showsNavCount(prefs, id)));
  const main = menu.filter((c) => c.placement !== "bottom");
  const bottom = menu.filter((c) => c.placement === "bottom");
  const place = activePlace(pathname, user.role);
  const activeParent = place?.leaf ? place.item.id : null;

  const parents = menu.flatMap((c) => c.items).filter((i) => i.children).map((i) => i.id);

  // Only ONE sub-list is open (owner). The group of the open page is "home": it is
  // open unless another group was opened by hand; when that group closes (any way
  // but leaving the page), home opens again. Closing home by hand keeps it closed
  // until the next page. First paint: the saved choice (cookie) if this menu has it.
  const [handId, setHandId] = useState<string | null>(() =>
    savedOpen && savedOpen !== NAV_NONE && parents.includes(savedOpen) && savedOpen !== activeParent ? savedOpen : null
  );
  const [homeClosed, setHomeClosed] = useState(() => savedOpen === NAV_NONE && activeParent !== null);
  // "Open sub-menus on hover": the group under the mouse (wins while the mouse is there).
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    // New page: its group is home and opens (React's "adjust state on change" pattern, no effect).
    setSeenPath(pathname);
    setHandId(null);
    setHomeClosed(false);
    setHoverId(null);
  }
  const settledId = handId ?? (homeClosed ? null : activeParent);
  const openId = hoverId ?? settledId;

  // Remember the choice for the next visit (read on the server: no jump on load).
  useEffect(() => {
    saveOpen(settledId);
  }, [settledId]);

  /** Open a group by hand (click, keyboard, the folded menu). */
  function openGroup(id: string) {
    if (id === activeParent) {
      setHandId(null);
      setHomeClosed(false);
    } else setHandId(id);
  }
  function toggle(id: string, isOpen: boolean) {
    if (isOpen) return openGroup(id);
    // A click on a group that is only open on hover keeps it open (pins it).
    if (hoverId === id && settledId !== id) return openGroup(id);
    setHoverId(null);
    if (id === handId) setHandId(null);
    else if (id === activeParent) setHomeClosed(true);
  }

  // Hover: open after a short wait, and back to the rule above when the mouse leaves (no flicker).
  const hoverOn = prefs.subMenuOpenOnHover && !isMobile;
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);
  function hoverTo(id: string | null) {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHoverId(id), HOVER_DELAY);
  }

  // Phones: the menu is a sheet; close it once the new page is there.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  // Looks folded: not while it opens on hover (then it shows open, over the page).
  const collapsed = state === "collapsed" && !peeking && !isMobile;
  // Folded-only parts (parents become plain links, open sub-lists close) switch only
  // once the 200ms width animation is over, both ways: while the width moves,
  // every icon keeps its exact x and y (owner). Labels just fade and get clipped.
  const [flyout, setFlyout] = useState(collapsed);
  useEffect(() => {
    if (flyout === collapsed) return;
    // The menu's own width transition says when it is over (also when it is
    // slowed or turned off by "reduce motion"); the timer is only a safety net.
    // The container, not the gap: on hover-open only the container widens.
    const menu = document.querySelector<HTMLElement>("[data-slot=sidebar-container]");
    const done = () => setFlyout(collapsed);
    const onEnd = (event: TransitionEvent) => {
      if (event.target === menu && event.propertyName === "width") done();
    };
    menu?.addEventListener("transitionend", onEnd);
    const timer = setTimeout(done, 1500);
    return () => {
      menu?.removeEventListener("transitionend", onEnd);
      clearTimeout(timer);
    };
  }, [collapsed, flyout]);
  const name = userName(user);

  function renderItem(item: NavItem) {
    if (item.action === "logout") {
      return (
        <SidebarMenuItem key={item.id}>
          <SidebarMenuButton
            className={`${ITEM} ${LOGOUT}`}
            tooltip={tip(item.label)}
            onClick={() => {
              // Phones: close the sheet so only the dialog shows.
              if (isMobile) setOpenMobile(false);
              setLogoutOpen(true);
            }}
          >
            <item.icon />
            <span>{item.label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    }

    if (!item.children) {
      const active = place?.item.id === item.id;
      return (
        <SidebarMenuItem key={item.id}>
          <SidebarMenuButton
            className={`${ITEM} relative`}
            isActive={active}
            tooltip={tip(item.label)}
            render={<Link href={item.href ?? "/"} aria-current={active ? "page" : undefined} />}
          >
            <item.icon />
            <span>{item.label}</span>
            {badges[item.id] && <Badge badge={badges[item.id]} />}
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    }

    const childActive = place?.item.id === item.id;
    const chevron = (
      <IconChevronRight
        className={`ml-auto text-sidebar-foreground/45 transition-[rotate,opacity] ${MOTION} group-data-[collapsible=icon]:opacity-0`}
      />
    );

    return (
      <Collapsible
        key={item.id}
        // Folded: the open sub-list fades in place while the width moves, then
        // closes (animated); unfolding, it opens again once the width is back.
        open={!flyout && openId === item.id}
        onOpenChange={(isOpen) => toggle(item.id, isOpen)}
        render={
          <SidebarMenuItem
            onPointerEnter={hoverOn && !flyout ? (e) => {
              if (e.pointerType === "mouse") hoverTo(item.id);
            } : undefined}
            onPointerLeave={hoverOn && !flyout ? (e) => {
              if (e.pointerType === "mouse") hoverTo(null);
            } : undefined}
          />
        }
      >
        {flyout ? (
          // Folded to icons: the name in a tooltip. A click (or Enter / Space)
          // does not leave the page (owner): it opens the menu with this group
          // open, so the user picks a sub-page. The menu then stays open.
          // Already open on hover: only the group opens.
          <SidebarMenuButton
            className={ITEM}
            isActive={childActive}
            tooltip={tip(item.label)}
            aria-expanded={false}
            onClick={() => {
              openGroup(item.id);
              if (!peeking) setOpen(true);
            }}
          >
            <item.icon />
            <span>{item.label}</span>
            {chevron}
          </SidebarMenuButton>
        ) : (
          <CollapsibleTrigger
            render={
              // A sub-page is open: the parent's icon takes the accent too (owner), like an active item.
              <SidebarMenuButton className={cn(ITEM, "[&[data-panel-open]>svg:last-child]:rotate-90", childActive && "[&>svg:first-child]:text-brand")} tooltip={tip(item.label)} />
            }
          >
            <item.icon />
            <span>{item.label}</span>
            {chevron}
          </CollapsibleTrigger>
        )}
        <CollapsibleContent className={PANEL}>
          {/* Guide line under the parent's icon, a rounded branch per sub-item (SUB_ITEM). */}
          <SidebarMenuSub className={cn(SUB_LIST, `transition-opacity ${MOTION}`, collapsed && "opacity-0")}>
            {item.children.map((leaf) => {
              const active = place?.leaf?.id === leaf.id;
              return (
                <SidebarMenuSubItem key={leaf.id} className={SUB_ITEM}>
                  <SidebarMenuSubButton
                    isActive={active}
                    render={<Link href={leaf.href} aria-current={active ? "page" : undefined} />}
                    // Active: the accent's soft fill (+ the 2px accent line when the marker is on).
                    className={cn("h-[calc(var(--aw-item-h)-calc(var(--aw-px)*4))] px-2.5 text-[calc(0.9rem*var(--aw-text-scale))] text-sidebar-foreground/65 hover:text-sidebar-foreground data-active:bg-brand-soft data-active:font-medium data-active:text-sidebar-foreground max-md:h-[max(calc(var(--aw-px)*44),calc(var(--aw-item-h)-calc(var(--aw-px)*4)))]", MARKER)}
                  >
                    <span>{leaf.label}</span>
                    {badges[leaf.id] && <NavBadge badge={badges[leaf.id]} />}
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <>
      <Sidebar variant={SHELL_VARIANT[look]} look={look} collapsible="icon" openOnHover={prefs.menuOpenOnHover}>
        {look === "lined" && !isMobile ? (
          // Lined: a flat 52px block (no glass card) whose bottom line meets the
          // top bar's line. The tile is the folded rail's centre (x 13), open or folded.
          <SidebarHeader className="-mx-2 h-[calc(var(--aw-px)*52)] shrink-0 flex-row items-center gap-2 border-b p-0 pr-2 pl-[calc(var(--aw-px)*13)]">
            <LogoTile
              url={logoUrl}
              title={collapsed && tipsOn ? `${name} · ${user.email}` : undefined}
              className="size-[calc(var(--aw-px)*30)] rounded-lg"
              iconClassName="size-[calc(var(--aw-px)*18)]"
            />
            <span
              aria-hidden={collapsed}
              className={cn(
                "flex min-w-[calc(var(--aw-px)*140)] flex-1 flex-col whitespace-nowrap transition-opacity duration-100 ease-out",
                collapsed ? "opacity-0" : "opacity-100 delay-100"
              )}
            >
              <span className="truncate text-sm leading-tight font-semibold tracking-[-0.01em] text-sidebar-accent-foreground">{name}</span>
              <span className="truncate text-xs text-sidebar-accent-foreground/60">{user.email}</span>
            </span>
            <SidebarToggle
              className={cn(
                "transition-[opacity,visibility,background-color] duration-100",
                collapsed ? "invisible opacity-0" : "opacity-100 delay-100"
              )}
            />
          </SidebarHeader>
        ) : (
        <SidebarHeader className="px-0 pt-3 pb-3 max-md:px-2">
          {/*
            Glass user card (design/card/SPEC.md, style B): logo tile, name + email,
            and the menu toggle. Not a link. It fills the sidebar's width, so it
            narrows WITH the sidebar: one box, same height, the tile at the same
            x/y open or folded (it is the folded rail's centre). Folded (owner):
            only the tile shows; the name, email and toggle fade and are clipped,
            and the toggle is then the one in the page's top bar.
          */}
          {/*
            Folded, the card hugs the tile (5px on all 4 sides, 40×40). The tile
            never moves: the card's top comes down 10px while its height drops
            20px (so the tile stays at the same y), and the 10px margins keep the
            row 60px tall, so nothing below moves either.
          */}
          <div
            className={cn(
              // Radius from Settings › General › Shape (open 1.8×, folded 1.6× the base radius).
              "aw-glass shrink-0 rounded-(--aw-glass-r) transition-[height,margin,border-radius] duration-200 ease-out",
              collapsed
                ? "my-[calc(var(--aw-px)*10)] h-[calc(var(--aw-px)*40)] [--aw-glass-r:var(--aw-glass-r-closed)]"
                : "my-0 h-[calc(var(--aw-px)*60)] [--aw-glass-r:var(--aw-glass-r-open)]"
            )}
          >
            <div className="flex h-full items-center gap-2 overflow-hidden rounded-[max(0px,calc(var(--aw-glass-r)-1px))] pr-2 pl-[calc(var(--aw-px)*5)]">
              {/* The workspace favicon when the owner set one (bone while it loads), else the default icon. */}
              <LogoTile
                url={logoUrl}
                title={collapsed && tipsOn ? `${name} · ${user.email}` : undefined}
                className="size-7 rounded-lg shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_calc(var(--aw-px)*2)_calc(var(--aw-px)*6)_calc(var(--aw-px)*-2)_rgba(0,0,0,.35)]"
                iconClassName="size-[calc(var(--aw-px)*18)]"
              />
              {/* Fixed min width: the text never re-wraps while the card narrows. */}
              <span
                aria-hidden={collapsed}
                className={cn(
                  "flex min-w-[calc(var(--aw-px)*140)] flex-1 flex-col whitespace-nowrap transition-opacity duration-100 ease-out",
                  collapsed ? "opacity-0" : "opacity-100 delay-100"
                )}
              >
                <span className="truncate text-sm leading-tight font-semibold tracking-[-0.01em] text-sidebar-accent-foreground">{name}</span>
                <span className="truncate text-xs text-sidebar-accent-foreground/60">{user.email}</span>
              </span>
              {/* Same toggle as everywhere: phones close the sheet with it. */}
              <SidebarToggle
                className={cn(
                  "transition-[opacity,visibility,background-color] duration-100",
                  collapsed ? "invisible opacity-0" : "opacity-100 delay-100"
                )}
              />
            </div>
          </div>
        </SidebarHeader>
        )}

        <SidebarContent className={cn(look === "lined" && !isMobile && "pt-2")}>
          {main.map((category) => (
            <SidebarGroup key={category.id} className="px-[calc(var(--aw-px)*3)] py-1 max-md:px-2">
              {category.label && (
                // Folded: the title fades and its space closes (0fr ↔ 1fr), with the
                // fold; the groups glide closer. Icons never move sideways.
                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                    collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <SidebarGroupLabel className={LABEL}>{category.label}</SidebarGroupLabel>
                  </div>
                </div>
              )}
              <SidebarMenu className={MENU_INSET}>{category.items.map(renderItem)}</SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>

        {/* Pinned to the bottom: help, settings, log out (same look as the menu). */}
        <SidebarFooter className="px-[calc(var(--aw-px)*3)] pb-3 max-md:px-2">
          {bottom.map((category) => (
            <SidebarMenu key={category.id} className={MENU_INSET}>
              {category.items.map(renderItem)}
            </SidebarMenu>
          ))}
        </SidebarFooter>
      </Sidebar>
      {/* Outside the sidebar: on phones it is a sheet that unmounts when it closes. */}
      <LogoutDialog kind="one" open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  );
}
