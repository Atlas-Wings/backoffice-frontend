"use client";

// Batch 16b: how a payment was made (Card, Google Pay, Apple Pay, PayPal, Cash…): its logo
// and the picker staff use when they set the amount paid by hand.

import { useCallback, useState, type ComponentType } from "react";
import * as Isx from "iconsax-react";
import { MANUAL_METHODS, PAY_METHOD, type PayMethod } from "@/lib/bookings";
import { sp } from "@/lib/px";
import { cn } from "@/lib/utils";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;
/** The icon of each method when there is no live logo (the brands' own marks from Iconsax). */
const ICON: Record<PayMethod, [unknown, "Bulk" | "Bold"]> = {
  CARD: [Isx.Card, "Bulk"],
  GOOGLE_PAY: [Isx.Google, "Bold"],
  APPLE_PAY: [Isx.Apple, "Bold"],
  PAYPAL: [Isx.Paypal, "Bold"],
  LINK: [Isx.Link, "Bulk"],
  CASH: [Isx.Moneys, "Bulk"],
  OTHER: [Isx.WalletMoney, "Bulk"],
};

/**
 * Owner (batch 16b): the logos show 5 providers. A card, Link or any other online method = Stripe
 * (a card recorded by hand too); Google Pay, Apple Pay, PayPal and Cash have their own.
 */
export type PayProvider = "google-pay" | "apple-pay" | "stripe" | "paypal" | "cash";
export const providerOf = (m: PayMethod | null | undefined): PayProvider =>
  m === "GOOGLE_PAY" ? "google-pay" : m === "APPLE_PAY" ? "apple-pay" : m === "PAYPAL" ? "paypal" : m === "CASH" ? "cash" : "stripe";
export const PROVIDER_LABEL: Record<PayProvider, string> = { "google-pay": "Google Pay", "apple-pay": "Apple Pay", stripe: "Card", paypal: "PayPal", cash: "Cash" };
/** The icon of each provider (the method whose icon it uses). */
const PROVIDER_ICON: Record<PayProvider, PayMethod> = { "google-pay": "GOOGLE_PAY", "apple-pay": "APPLE_PAY", stripe: "CARD", paypal: "PAYPAL", cash: "CASH" };

/**
 * The live logo (like the brand logos: the server fetches it from the company's site, nothing stored):
 * GET /api/payment-methods/{provider}/logo (Backend 9c9c432, bookings.view). Cash has none (404): the icon.
 */
const liveLogo = (p: PayProvider) => (p === "cash" ? null : `/api/payment-methods/${p}/logo`);

/** A method's logo (its provider's), same size while it loads or when it fails: never a broken image. */
export function PayMethodLogo({ method, size = 16, className }: { method: PayMethod; size?: number; className?: string }) {
  const p = providerOf(method);
  const url = liveLogo(p);
  return <Logo key={url ?? method} method={method} url={url} size={size} className={className} />;
}
/** A provider's logo (the bookings table's Payment column). */
export function ProviderLogo({ provider, size = 16, className }: { provider: PayProvider; size?: number; className?: string }) {
  const url = liveLogo(provider);
  return <Logo key={url ?? provider} method={PROVIDER_ICON[provider]} url={url} size={size} className={className} />;
}

function Logo({ method, url, size, className }: { method: PayMethod; url: string | null; size: number; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">(url ? "loading" : "failed");
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth > 0 ? "ok" : "failed");
  }, []);
  const [Icon, variant] = ICON[method] ?? ICON.OTHER;
  const C = Icon as IconsaxIcon;
  return (
    <span aria-hidden style={{ width: sp(size), height: sp(size) }} className={cn("relative inline-grid shrink-0 place-items-center", className)}>
      {state !== "ok" && <C variant={variant} color="currentColor" aria-hidden className="size-full" />}
      {url && state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element -- live logos from the server (any size, SVG too)
        <img ref={ref} src={url} alt="" draggable={false} onLoad={() => setState("ok")} onError={() => setState("failed")} className={cn("absolute inset-0 size-full object-contain", state === "loading" && "opacity-0")} />
      )}
    </span>
  );
}

/** "Method": the 5 choices staff can set by hand (a radio group), with the error under it. */
export function MethodPicker({ value, onChange, error, id }: { value: PayMethod | null; onChange: (m: PayMethod) => void; error: string | null; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">
        Method
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-label`} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined} className="grid grid-cols-2 gap-1.5">
        {MANUAL_METHODS.map((m) => {
          const on = value === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(m)}
              className={cn(
                "flex h-8 min-w-0 items-center gap-1.5 rounded-(--radius-control) border px-2 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-foreground bg-muted font-semibold" : error && "border-destructive/60"
              )}
            >
              <PayMethodLogo method={m} size={15} />
              <span className="truncate">{PAY_METHOD[m]}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <small id={`${id}-error`} role="alert" className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-destructive">
          {error}
        </small>
      )}
    </div>
  );
}
