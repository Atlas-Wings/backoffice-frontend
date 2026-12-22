"use client";

import { useSyncExternalStore } from "react";
import { PhoneScreen } from "@/components/app/error-screens";
import "./phone-block.css";

const noSubscribe = () => () => {};

/**
 * The browser-side fallback in the root layout (owner: closed on phones): when the <head> check
 * (lib/phone.ts PHONE_SCRIPT) marked <html data-aw-phone>, phone-block.css hides the rest of the
 * page before paint and this shows the "Not available" screen (the error-page layout).
 * Otherwise it renders nothing (the screen's frame would lock the page).
 */
export function PhoneFallback() {
  const phone = useSyncExternalStore(
    noSubscribe,
    () => document.documentElement.hasAttribute("data-aw-phone") && !document.querySelector(".aw-phone-page"),
    () => false
  );
  return <div className="aw-phone-fallback">{phone && <PhoneScreen />}</div>;
}
