"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CarFront, CircleUser, House, ScrollText, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

/** What each role sees. Hidden = not usable; the backend still refuses (403). */
function navItems(role: string): NavItem[] {
  const account = { href: "/account", label: "Account", icon: CircleUser };
  if (role === "FLEET") return [{ href: "/trips", label: "My trips", icon: CarFront }, account];
  if (role === "OWNER" || role === "MANAGER") {
    return [
      { href: "/", label: "Home", icon: House },
      { href: "/users", label: "Users", icon: Users },
      { href: "/action-log", label: "Action log", icon: ScrollText },
      account,
    ];
  }
  return [account];
}

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop: links in the top bar. */
export function TopNav({ role }: { role: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {navItems(role).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Phones: tab bar fixed at the bottom, big taps, above the home bar. */
export function BottomNav({ role }: { role: string }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {navItems(role).map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  active ? "text-foreground" : "text-muted-foreground"
                )}
              >
                <item.icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
