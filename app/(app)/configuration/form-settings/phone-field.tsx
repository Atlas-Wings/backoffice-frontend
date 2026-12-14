"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";
import { IconChevronDown, IconSearch } from "@/components/app/icons";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Flag } from "./flag";

// "Help on WhatsApp": a real phone field. Country picker (the shared Combobox: real flag,
// name, dial code, searchable), the country follows a typed "+212…", checked with
// libphonenumber-js (as the booking form).

type Country = { iso: CountryCode; name: string; dial: string };

/** Our main markets first in the list. */
const TOP: CountryCode[] = ["MA", "FR", "ES", "GB", "DE"];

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

/** "mor", "212", "+212", "ma" all find Morocco. */
function matches(c: Country, query: string) {
  const q = query.trim().toLowerCase().replace(/^\+/, "");
  return !q || c.name.toLowerCase().includes(q) || c.dial.slice(1).startsWith(q) || c.iso.toLowerCase() === q;
}

export function PhoneField({
  id,
  country,
  number,
  onCountry,
  onNumber,
  changed,
  invalid,
}: {
  id: string;
  country: CountryCode;
  number: string;
  onCountry: (c: CountryCode) => void;
  onNumber: (n: string) => void;
  changed?: boolean;
  invalid?: boolean;
}) {
  const all = countries();
  const current = all.find((c) => c.iso === country) ?? all.find((c) => c.iso === "MA")!;

  function type(text: string) {
    const clean = text.replace(/[^\d+ ()-]/g, "").slice(0, 24);
    onNumber(clean);
    // "+212 6…": the picker follows the number.
    if (clean.trim().startsWith("+")) {
      const raw = parsePhoneNumberFromString(clean)?.country;
      const found = raw === "EH" ? "MA" : raw;
      if (found && found !== country) onCountry(found);
    }
  }

  return (
    <span className={cn("flex w-[calc(var(--aw-px)*320)] gap-1.5 rounded-(--radius-control) max-md:w-full", changed && "ring-3 ring-amber-500/25 ring-offset-2 ring-offset-background")}>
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
          className="inline-flex h-8 flex-none items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11 dark:bg-input/30"
        >
          <Flag iso={current.iso} />
          <span className="tabular-nums">{current.dial}</span>
          <IconChevronDown className="size-3.5 text-muted-foreground" />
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
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="Empty: no help button"
        aria-label="Help on WhatsApp number"
        value={number}
        onChange={(e) => type(e.target.value)}
        aria-invalid={invalid || undefined}
        className="tabular-nums"
      />
    </span>
  );
}
