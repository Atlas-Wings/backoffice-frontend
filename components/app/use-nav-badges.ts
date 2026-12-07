"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AuditEntry } from "@/lib/audit";
import type { NavBadgeInfo } from "@/components/app/nav-badge";
import { bookingsApi } from "@/lib/bookings";

/** When this user last opened the Action log (per user, in this browser). */
const seenKey = (userId: string) => `aw_audit_seen:${userId}`;
const REFRESH_MS = 60_000;

type AuditPage = { page?: { totalElements?: number }; totalElements?: number; totalItems?: number; content?: AuditEntry[]; items?: AuditEntry[] };

const total = (raw: AuditPage) => raw.page?.totalElements ?? raw.totalElements ?? raw.totalItems ?? 0;
const first = (raw: AuditPage) => (raw.content ?? raw.items ?? [])[0];

/**
 * Badges for menu items, by item id. For now: Action log = entries added
 * since this user last opened that page. Never opened yet = no badge.
 * Only asked for when the user's menu has the Action log (owner, manager).
 */
export function useNavBadges(userId: string, pathname: string, hasActionLog: boolean, hasBookings = false): Record<string, NavBadgeInfo> {
  const [newEntries, setNewEntries] = useState(0);
  const [newBookings, setNewBookings] = useState(0);

  // Bookings = the number of New bookings (the list's counts; Owner and Manager).
  useEffect(() => {
    if (!hasBookings) return;
    let stopped = false;
    const count = () =>
      void bookingsApi.list({ status: "NEW", size: 1 }).then(
        (p) => !stopped && setNewBookings(p.counts.NEW),
        () => undefined
      );
    count();
    const timer = setInterval(() => document.visibilityState === "visible" && count(), REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // pathname: a confirm on the Bookings page shows on the next page change.
  }, [hasBookings, pathname]);

  useEffect(() => {
    if (!hasActionLog) return;
    let stopped = false;
    const onLog = pathname === "/action-log" || pathname.startsWith("/action-log/");

    async function markSeen() {
      // The newest entry's own time (server clock), so a wrong device clock never hides or repeats one.
      try {
        const raw = await api<AuditPage>("/audit?size=1");
        const newest = first(raw)?.at;
        const seen = newest ? new Date(new Date(newest).getTime() + 1).toISOString() : new Date().toISOString();
        localStorage.setItem(seenKey(userId), seen);
      } catch {
        // Offline / not allowed: keep the old mark.
      }
      if (!stopped) setNewEntries(0);
    }

    async function count() {
      const seen = localStorage.getItem(seenKey(userId));
      if (!seen) return; // first visit ever: nothing to compare with
      try {
        const raw = await api<AuditPage>(`/audit?from=${encodeURIComponent(seen)}&size=1`);
        if (!stopped) setNewEntries(total(raw));
      } catch {
        // Keep the last number; the next refresh tries again.
      }
    }

    const refresh = () => void (onLog ? markSeen() : count());
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, pathname, hasActionLog]);

  return {
    ...(newEntries > 0 ? { "action-log": { count: newEntries, tone: "brand", label: "new entries" } } : {}),
    ...(newBookings > 0 ? { bookings: { count: newBookings, tone: "brand", label: newBookings === 1 ? "new booking" : "new bookings" } } : {}),
  };
}
