"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";
import { Flag } from "@/app/(app)/configuration/form-settings/flag";
import { IconChevronDown, IconSearch } from "@/components/app/icons";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import { IconWhatsapp } from "./parts";

// The customer's phone (WhatsApp): country picker (flag, name, dial code,
// searchable) + the number. The country follows a typed "+44…". Checked with
// libphonenumber-js, as on the booking form. Same look as Form settings.

type Country = { iso: CountryCode; name: string; dial: string };
const TOP: CountryCode[] = ["MA", "FR", "ES", "GB", "DE", "IT", "NL", "US"];
let cache: Country[] | null = null;
function countries(): Country[] {
  if (cache) return cache;
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    // Old browser: the ISO codes.
  }
  // EH (Western Sahara) shares +212 with Morocco: left out; its numbers show as Morocco.
  const all = getCountries()
    .filter((iso) => iso !== "EH")
    .map((iso) => ({ iso, name: names?.of(iso) ?? iso, dial: `+${getCountryCallingCode(iso)}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
  cache = [...TOP.map((iso) => all.find((c) => c.iso === iso)!).filter(Boolean), ...all.filter((c) => !TOP.includes(c.iso))];
  return cache;
}
const matches = (c: Country, query: string) => {
  const q = query.trim().toLowerCase().replace(/^\+/, "");
  return !q || c.name.toLowerCase().includes(q) || c.dial.slice(1).startsWith(q) || c.iso.toLowerCase() === q;
};

/** "+33612489031" → country + the national number as people type it. */
export function splitPhone(e164: string): { country: CountryCode; number: string } {
  const p = parsePhoneNumberFromString(e164);
  return p?.country ? { country: p.country === "EH" ? "MA" : p.country, number: p.formatNational() } : { country: "MA", number: e164 };
}
/** The E.164 number, or null when it is not a valid phone number. */
export function toE164(country: CountryCode, number: string): string | null {
  const p = parsePhoneNumberFromString(number, country);
  return p?.isValid() ? p.number : null;
}

export function PhoneInput({
  id,
  country,
  number,
  onCountry,
  onNumber,
  invalid,
  describedBy,
  disabled,
}: {
  id: string;
  country: CountryCode;
  number: string;
  onCountry: (c: CountryCode) => void;
  onNumber: (n: string) => void;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const all = countries();
  const current = all.find((c) => c.iso === country) ?? all.find((c) => c.iso === "MA")!;
  function type(text: string) {
    const clean = text.replace(/[^\d+ ()-]/g, "").slice(0, 24);
    onNumber(clean);
    if (clean.trim().startsWith("+")) {
      const raw = parsePhoneNumberFromString(clean)?.country;
      const found = raw === "EH" ? "MA" : raw;
      if (found && found !== country) onCountry(found);
    }
  }
  return (
    <span
      data-aw-control
      aria-invalid={invalid || undefined}
      className={cn(
        "flex h-9 w-full min-w-0 items-center rounded-(--radius-control) border bg-background focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 max-md:h-11",
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30",
        disabled && "pointer-events-none opacity-60"
      )}
    >
      <Combobox<Country>
        items={all}
        value={current}
        onValueChange={(c) => c && onCountry(c.iso)}
        itemToStringLabel={(c) => `${c.name} ${c.dial}`}
        isItemEqualToValue={(a, b) => a.iso === b.iso}
        filter={matches}
      >
        <ComboboxPrimitive.Trigger
          aria-label={`Country: ${current.name} ${current.dial}`}
          className="inline-flex h-full flex-none items-center gap-1.5 rounded-l-(--radius-control) border-r bg-muted/50 px-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none focus-visible:bg-muted"
        >
          <Flag iso={current.iso} />
          <span className="tabular-nums">{current.dial}</span>
          <IconChevronDown className="size-3 text-muted-foreground" />
        </ComboboxPrimitive.Trigger>
        <ComboboxContent className="w-[calc(var(--aw-px)*300)] max-md:w-[calc(100vw-2rem)]">
          <div className="border-b p-1.5">
            <label className="flex h-8 items-center gap-2 rounded-(--radius-control) border px-2.5 max-md:h-11">
              <IconSearch className="size-3.5 text-muted-foreground" />
              <ComboboxPrimitive.Input
                placeholder="Search a country or code"
                aria-label="Search a country"
                className="min-w-0 flex-1 bg-transparent text-[calc(var(--aw-px)*13)] outline-none placeholder:text-muted-foreground max-md:text-base"
              />
            </label>
          </div>
          <ComboboxEmpty>No country found.</ComboboxEmpty>
          <ComboboxList className="max-h-[calc(var(--aw-px)*260)]">
            {(c: Country) => (
              <ComboboxItem key={c.iso} value={c} className="gap-2 text-[calc(var(--aw-px)*13)]">
                <Flag iso={c.iso} />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className="text-muted-foreground tabular-nums">{c.dial}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="6 00 00 00 00"
        value={number}
        onChange={(e) => type(e.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        readOnly={disabled}
        className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm tabular-nums outline-none placeholder:text-muted-foreground max-md:text-base"
      />
      <IconWhatsapp className="mr-2.5 size-4 text-emerald-600" />
    </span>
  );
}
