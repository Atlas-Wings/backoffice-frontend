"use client";

import { useSearchParams } from "next/navigation";
import { BookingsView } from "./bookings-view";

/** The bookings loader, as the list or as the archive (?view=archive), so it matches the page. */
export function BookingsLoadingView() {
  const archive = useSearchParams().get("view") === "archive";
  return <BookingsView loading archive={archive} />;
}
