"use client";

import { createContext, useContext } from "react";

// Form settings › Booking form › "Time slots" (GET /products/options `timeSlots`): the start
// times an option may use. The editor offers only these; a time the option already had stays,
// with an amber note (the server keeps it too). Missing: the whole day, every 15 minutes.

export type TimeSlots = { first: string; last: string; step: number };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The whole day, every 15 minutes: 00:00 … 23:45. */
export const ALL_DAY: TimeSlots = { first: "00:00", last: "23:45", step: 15 };

/** first, first + step … up to and including last. */
export function slotTimes(s: TimeSlots): string[] {
  const out: string[] = [];
  for (let m = toMin(s.first); m <= toMin(s.last); m += s.step) out.push(toTime(m));
  return out;
}

/** Inside [first, last] (open-hours windows: the range only, no grid). */
export function inRange(t: string, s: TimeSlots): boolean {
  return HHMM.test(t) && t >= s.first && t <= s.last;
}

/** On the grid and inside [first, last]. */
export function inSlots(t: string, s: TimeSlots): boolean {
  if (!HHMM.test(t)) return false;
  const m = toMin(t);
  return m >= toMin(s.first) && m <= toMin(s.last) && (m - toMin(s.first)) % s.step === 0;
}

/** "08:00–20:00, every 15 min" */
export const slotsText = (s: TimeSlots) => `${s.first}–${s.last}, every ${s.step} min`;

/** GET /products/options `timeSlots` → the slots (null when missing or not valid = the whole day). */
export function parseSlots(raw: { firstSlot?: unknown; lastSlot?: unknown; slotStepMinutes?: unknown } | null | undefined): TimeSlots | null {
  const first = typeof raw?.firstSlot === "string" ? raw.firstSlot : "";
  const last = typeof raw?.lastSlot === "string" ? raw.lastSlot : "";
  const step = raw?.slotStepMinutes;
  if (!HHMM.test(first) || !HHMM.test(last) || first >= last) return null;
  if (step !== 15 && step !== 30 && step !== 60) return null;
  return { first, last, step };
}

/** Given by the product editor from GET /products/options (Managers can't read /config). */
export const TimeSlotsContext = createContext<TimeSlots | null>(null);

/** The workspace time slots; null = none known (the whole day, every 15 min). */
export const useTimeSlots = () => useContext(TimeSlotsContext);

/**
 * The option's own minimum notice (owner 2026-12-30): `known` = the server has the field (else it is hidden);
 * `hours` = the general one from Form settings › Booking form (null = not sent by the server).
 */
export const OptionNoticeContext = createContext<{ known: boolean; hours: number | null }>({ known: false, hours: null });
export const useOptionNotice = () => useContext(OptionNoticeContext);
