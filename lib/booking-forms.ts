// Booking forms (batch-5 §5, batch-9): a server list (GET/POST /api/config/booking-forms,
// PUT/DELETE /{key}, PATCH /{key}/active). Two today: booking (book.atlaswings.ma) and transfer
// (transfer.atlaswings.ma). The key is fixed after create. Until the list answers (or if it fails)
// FALLBACK_FORMS are used.

"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export type BookingFormItem = {
  key: string;
  name: string;
  description: string;
  active: boolean;
  /** batch-9: the site that serves it, e.g. https://book.atlaswings.ma. */
  url?: string | null;
  /** Categories that use it (the server's count; else counted from the categories). */
  categoryCount?: number;
  updatedAt?: string | null;
  updatedBy?: { id: string; name: string } | null;
};
export type BookingFormInput = { name: string; description: string; url: string; active: boolean };
/** a-z, 0-9 and -, 2..30 (batch-9). */
export const FORM_KEY = /^[a-z0-9-]{2,30}$/;
export const FORM_KEY_MAX = 30;
export const FORM_NAME_MAX = 40;
export const FORM_DESCRIPTION_MAX = 160;
export const BOOKING_FORM_PATHS = { list: "/config/booking-forms", item: (key: string) => `/config/booking-forms/${encodeURIComponent(key)}` };

/** The built-in list (the fallback): the two forms of batch-9. */
export const FALLBACK_FORMS: BookingFormItem[] = [
  { key: "booking", name: "Booking form", description: "Tours, day trips, circuits…", url: "https://book.atlaswings.ma", active: true },
  { key: "transfer", name: "Transfer form", description: "Airport, city-to-city, in-city, golf.", url: "https://transfer.atlaswings.ma", active: true },
];

export const bookingFormsApi = {
  list: async (): Promise<BookingFormItem[]> => {
    const data = await api<BookingFormItem[] | { items?: BookingFormItem[] }>(BOOKING_FORM_PATHS.list);
    return Array.isArray(data) ? data : (data?.items ?? []);
  },
  create: (body: BookingFormInput & { key: string }): Promise<BookingFormItem> => api<BookingFormItem>(BOOKING_FORM_PATHS.list, { method: "POST", body }),
  update: (key: string, body: BookingFormInput): Promise<BookingFormItem> => api<BookingFormItem>(BOOKING_FORM_PATHS.item(key), { method: "PUT", body }),
  setActive: (key: string, active: boolean): Promise<BookingFormItem> => api<BookingFormItem>(`${BOOKING_FORM_PATHS.item(key)}/active`, { method: "PATCH", body: { active } }),
  /** 409 booking_form_in_use while a category uses it. */
  remove: (key: string): Promise<void> => api<void>(BOOKING_FORM_PATHS.item(key), { method: "DELETE" }),
};

// One shared copy for the page (categories, the category sheet): asked once.
let cache: BookingFormItem[] | null = null;
let asking: Promise<BookingFormItem[]> | null = null;
/** Forget the copy (after an edit in the Forms tab). */
export function setBookingFormsCache(list: BookingFormItem[] | null) {
  cache = list;
  asking = null;
}
/** The form types (the built-in list until the server answers, or when it fails). */
export function useBookingForms(): BookingFormItem[] {
  const [list, setList] = useState<BookingFormItem[]>(cache ?? FALLBACK_FORMS);
  useEffect(() => {
    if (cache) return;
    let live = true;
    asking ??= bookingFormsApi.list().then((l) => (l.length ? l : FALLBACK_FORMS));
    asking.then(
      (l) => {
        cache = l;
        if (live) setList(l);
      },
      () => {
        asking = null;
      }
    );
    return () => {
      live = false;
    };
  }, []);
  return list;
}
/** "Transfer form" for a key (the list's name; the key itself when unknown). */
export const formName = (key: string | null | undefined, list: BookingFormItem[]) => list.find((f) => f.key === key)?.name ?? (key || "—");
