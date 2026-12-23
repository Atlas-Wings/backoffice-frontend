"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { CommandPalette, type PaletteGroup } from "@/components/app/command-palette";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { ProductCombobox } from "@/components/app/product-combobox";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { bookingsApi, type BookingLists } from "@/lib/bookings";
import { addRules, calError, previewOf, raiseText, runs, RAISE_AMOUNT_MAX, RAISE_PERCENT_MAX, type Raise, type RuleInput, type RulePreview, type ScopeType } from "@/lib/calendar";
import { euro } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowDown, IconArrowUp, IconCross, IconLock, IconMoneyChange, IconRotateLeft, IconUnlock } from "@/components/app/products/icons";
import { Err, Modal, Note, Pending, Seg, daysText, selectionLong, selectionText } from "@/components/app/products/calendar/cal-actions";

// ---------------- selection bar ----------------

/** "2 days · Wed 30 – Thu 31 Dec" · Stop reservations · Change price · (Reopen / Remove the +20% or −20%) · ×. */
export function GcSelectionBar({ dates, today, stops, raises, onStop, onRaise, onReopen, onRemoveRaise, onClear }: { dates: string[]; today: string; stops: number; raises: Raise[]; onStop: () => void; onRaise: () => void; onReopen: () => void; onRemoveRaise: () => void; onClear: () => void }) {
  const btn = "h-8 gap-1.5 px-2.5 text-[calc(var(--aw-px)*12.5)] max-md:h-11 max-md:flex-col max-md:gap-0.5 max-md:px-1 max-md:text-[calc(var(--aw-px)*11)] [&_svg]:size-[calc(var(--aw-px)*15)]";
  return (
    <div
      role="toolbar"
      aria-label="Selected days"
      className="awc z-30 flex items-center gap-1 rounded-[calc(var(--radius)*1.3)] border bg-card py-2 pr-2 pl-4 shadow-lg max-md:fixed max-md:inset-x-2 max-md:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-md:flex-wrap max-md:px-2 md:absolute md:-bottom-4 md:left-1/2 md:w-max md:max-w-full md:-translate-x-1/2"
    >
      <span className="mr-2 flex min-w-0 flex-col leading-tight max-md:w-full max-md:flex-row max-md:items-baseline max-md:gap-2 max-md:px-1 max-md:pb-1">
        <b className="text-[calc(var(--aw-px)*13)] font-semibold tabular-nums">{daysText(dates.length)}</b>
        <small className="truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{selectionText(dates, today)}</small>
      </span>
      <span className="flex items-center gap-1 max-md:grid max-md:flex-1 max-md:auto-cols-fr max-md:grid-flow-col">
        <Button variant="ghost" className={btn} onClick={onStop}>
          <IconLock />
          Stop reservations
        </Button>
        <Button variant="ghost" className={btn} onClick={onRaise}>
          <IconMoneyChange />
          Change price
        </Button>
        {stops > 0 && (
          <Button variant="ghost" className={btn} onClick={onReopen}>
            <IconUnlock />
            Reopen
          </Button>
        )}
        {raises.length > 0 && (
          <Button variant="ghost" className={btn} onClick={onRemoveRaise}>
            <IconRotateLeft />
            Remove the {raises.length === 1 ? raiseText(raises[0]) : "price changes"}
          </Button>
        )}
      </span>
      <Tip label="Clear the selection">
        <Button variant="ghost" size="icon-sm" aria-label="Clear the selection" onClick={onClear} className="text-muted-foreground max-md:absolute max-md:top-1.5 max-md:right-1.5">
          <IconCross className="size-[calc(var(--aw-px)*17)]" />
        </Button>
      </Tip>
    </div>
  );
}

// ---------------- the scope: All products / One category / One brand / One product ----------------

/** `id`: the category, brand or product; OPTION: `id` = the product and `optionId` = its option (batch 12 §6). */
export type Scope = { type: ScopeType; id: string; optionId?: string };
const NOUN: Record<ScopeType, string> = { ALL: "", CATEGORY: "category", BRAND: "brand", PRODUCT: "product", OPTION: "option" };

/** A product's options (for "One option"), asked once per product. */
const optionsAsk = new Map<string, Promise<{ id: string; name: string }[]>>();
function useProductOptions(productId: string) {
  const [res, setRes] = useState<{ id: string; list: { id: string; name: string }[] | null }>({ id: "", list: null });
  useEffect(() => {
    if (!productId) return;
    let live = true;
    if (!optionsAsk.has(productId))
      optionsAsk.set(
        productId,
        bookingsApi.product(productId).then(
          (p) => p.options.map((o) => ({ id: o.id, name: o.name })),
          (e) => {
            optionsAsk.delete(productId);
            throw e;
          }
        )
      );
    optionsAsk.get(productId)!.then(
      (list) => live && setRes({ id: productId, list }),
      () => live && setRes({ id: productId, list: [] })
    );
    return () => {
      live = false;
    };
  }, [productId]);
  return res.id === productId ? res.list : null;
}

function ScopePicker({ value, onChange, lists, invalid }: { value: Scope; onChange: (s: Scope) => void; lists: BookingLists | null; invalid: boolean }) {
  const n = lists?.products.length ?? 0;
  const products = (lists?.products ?? []).map((p) => ({ id: p.id, name: p.name }));
  // Batch 12 §5: the same searchable list as the left rail; §6: "One option" = product, then option.
  const items: { type: ScopeType; title: string; list: { id: string; name: string; icon?: ReactNode }[]; search: string; none: string }[] = [
    { type: "ALL", title: "All products", list: [], search: "", none: "" },
    { type: "CATEGORY", title: "One category", list: (lists?.categories ?? []).map((c) => ({ id: c.id, name: c.name })), search: "Search a category", none: "No category matches." },
    { type: "BRAND", title: "One brand", list: (lists?.brands ?? []).map((b) => ({ id: b.id, name: b.name, icon: <BrandLogo brand={b} size={16} /> })), search: "Search a brand", none: "No brand matches." },
    { type: "PRODUCT", title: "One product", list: products, search: "Search a product", none: "No product matches." },
    { type: "OPTION", title: "One option", list: products, search: "Search a product", none: "No product matches." },
  ];
  const options = useProductOptions(value.type === "OPTION" ? value.id : "");
  return (
    <div role="radiogroup" aria-label="For" className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
      {items.map((it) => {
        const on = value.type === it.type;
        const pickIt = () => !on && onChange({ type: it.type, id: "" });
        const bad = on && invalid && it.type !== "ALL" && (!value.id || (it.type === "OPTION" && !value.optionId));
        return (
          <div
            key={it.type}
            role="radio"
            aria-checked={on}
            tabIndex={0}
            onClick={pickIt}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && e.target === e.currentTarget) {
                e.preventDefault();
                pickIt();
              }
            }}
            className={cn(
              "flex min-h-[calc(var(--aw-px)*64)] cursor-pointer gap-2.5 rounded-[var(--radius)] border px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              it.type === "OPTION" && "col-span-2 max-sm:col-span-1",
              on ? "border-foreground/60 bg-muted/60" : "hover:bg-muted/40",
              bad && "border-destructive"
            )}
          >
            <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2", on ? "border-foreground" : "border-muted-foreground/50")}>{on && <i className="size-2 rounded-full bg-foreground" />}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <b className="text-[calc(var(--aw-px)*13)] font-semibold">{it.title}</b>
              {it.type === "ALL" ? (
                <small className="text-[calc(var(--aw-px)*12)] text-muted-foreground">
                  {n} {n === 1 ? "product" : "products"}, every brand
                </small>
              ) : on ? (
                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className={cn("grid gap-2", it.type === "OPTION" && "grid-cols-2 max-sm:grid-cols-1")}>
                  <ProductCombobox
                    id={`gc-scope-${it.type.toLowerCase()}`}
                    value={value.id}
                    onChange={(id) => onChange({ type: it.type, id, optionId: "" })}
                    placeholder={it.search}
                    noMatch={it.none}
                    invalid={bad && !value.id}
                    products={it.list}
                    className="w-full bg-background"
                  />
                  {it.type === "OPTION" && (
                    <ProductCombobox
                      id="gc-scope-option-pick"
                      value={value.optionId ?? ""}
                      onChange={(optionId) => onChange({ ...value, optionId })}
                      placeholder={!value.id ? "Choose the product first" : options === null ? "Loading the options…" : "Search an option"}
                      noMatch={options?.length === 0 ? "This product has no options." : "No option matches."}
                      invalid={bad && !!value.id && !value.optionId}
                      products={options ?? []}
                      className={cn("w-full bg-background", !value.id && "pointer-events-none opacity-50")}
                    />
                  )}
                </span>
              ) : (
                <small className="text-[calc(var(--aw-px)*12)] text-muted-foreground">{it.type === "OPTION" ? "Choose a product, then one of its options" : "Choose…"}</small>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** POST /calendar/rules/preview for the dialog text (bookings kept, products, the example price). */
function usePreview(base: Omit<RuleInput, "from" | "to"> | null, dates: string[]) {
  const key = base ? JSON.stringify([base, dates]) : "";
  const [res, setRes] = useState<{ key: string; data: RulePreview | null }>({ key: "", data: null });
  useEffect(() => {
    if (!base) return;
    let live = true;
    const t = setTimeout(() => {
      previewOf(base, dates).then(
        (data) => live && setRes({ key, data }),
        () => live && setRes({ key, data: null })
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return base && res.key === key ? { data: res.data, loading: false } : { data: null, loading: !!base };
}

/** OPTION (batch 12 §6): scopeId = the product, optionId = the option; other scopes leave optionId out. */
const scopeBody = (s: Scope) => (s.type === "OPTION" ? { scope: s.type, scopeId: s.id || null, optionId: s.optionId || null } : { scope: s.type, scopeId: s.type === "ALL" ? null : s.id });

// ---------------- stop reservations (the shared palette) ----------------

type StopRow = { key: string; scope: Scope; name: string };

/**
 * Stop reservations (owner): the shared CommandPalette (design/dialogs.md §10), mode "pick".
 * The title and the days above the search; the list: All products, categories, brands (logos),
 * products. A click or ↵ marks the row; the red "Stop reservations" acts on the picked one.
 */
export function StopDialog({ dates, today, lists, onClose, onDone }: { dates: string[]; today: string; lists: BookingLists | null; onClose: () => void; onDone: (n: number) => void }) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Batch 12 §6 (owner): "One option" = pick the product, then one of its options (scope OPTION).
  const [opt, setOpt] = useState<{ id: string; optionId: string }>({ id: "", optionId: "" });
  const options = useProductOptions(opt.id);
  const optName = (() => {
    const p = lists?.products.find((x) => x.id === opt.id);
    const o = options?.find((x) => x.id === opt.optionId);
    return p && o ? `${o.name} · ${p.name}` : "One option";
  })();

  const n = lists?.products.length ?? 0;
  const rows = useMemo<StopRow[]>(
    () => [
      { key: "ALL:", scope: { type: "ALL", id: "" }, name: "All products" },
      ...(lists?.categories ?? []).map((c): StopRow => ({ key: `CATEGORY:${c.id}`, scope: { type: "CATEGORY", id: c.id }, name: c.name })),
      ...(lists?.brands ?? []).map((b): StopRow => ({ key: `BRAND:${b.id}`, scope: { type: "BRAND", id: b.id }, name: b.name })),
      ...(lists?.products ?? []).map((p): StopRow => ({ key: `PRODUCT:${p.id}`, scope: { type: "PRODUCT", id: p.id }, name: p.name })),
      { key: "OPTION:", scope: { type: "OPTION", id: opt.id, optionId: opt.optionId }, name: optName },
    ],
    [lists, opt, optName]
  );
  const rowOf = (key: string | null) => rows.find((r) => r.key === key) ?? rows[0];

  const groups = (query: string): PaletteGroup[] | null => {
    if (!lists) return null;
    const hit = (name: string) => !query || name.toLowerCase().includes(query);
    return [
      {
        key: "quick",
        label: "Quick",
        hideOnSearch: false,
        items: [
          ...(hit("All products") ? [{ key: "ALL:", label: "All products", sub: `${n} ${n === 1 ? "product" : "products"}, every brand`, strong: true }] : []),
          ...(hit("one option") ? [{ key: "OPTION:", label: "One option", sub: "Choose a product, then one of its options" }] : []),
        ],
      },
      { key: "categories", label: "Categories", items: lists.categories.filter((c) => hit(c.name)).map((c) => ({ key: `CATEGORY:${c.id}`, label: c.name })) },
      { key: "brands", label: "Brands", items: lists.brands.filter((b) => hit(b.name)).map((b) => ({ key: `BRAND:${b.id}`, label: b.name, leading: <BrandLogo brand={b} size={16} /> })) },
      { key: "products", label: "Products", items: lists.products.filter((p) => hit(p.name)).map((p) => ({ key: `PRODUCT:${p.id}`, label: p.name, sub: p.categoryPath.join(" › ") || undefined })) },
    ];
  };

  /** The red button: stop for the picked row (the palette's state). */
  async function apply(key: string | null) {
    if (pending) return;
    if (rowOf(key).scope.type === "OPTION" && (!opt.id || !opt.optionId)) {
      setError(opt.id ? "Choose the option." : "Choose the product, then the option.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await addRules({ kind: "STOP", ...scopeBody(rowOf(key).scope), reason: reason.trim() || null }, dates);
      onDone(dates.length);
    } catch (e) {
      setError(calError(e));
      setPending(false);
    }
  }

  const runsN = runs(dates).length;
  return (
    <CommandPalette
      onClose={onClose}
      title="Stop reservations"
      description={`${selectionLong(dates, today)} · ${daysText(dates.length)}${runsN > 1 ? ` · ${runsN} rules (the days are not in a row)` : ""} · applies to every option, or to one with “One option”`}
      showTitle
      placeholder="Stop for… type a category, brand, product or “one option”"
      phonePlaceholder="Type a category, brand or product"
      searchLabel="Stop for"
      listLabel="What to stop"
      groups={groups}
      emptyText={(q) => `Nothing matches “${q}”.`}
      mode="pick"
      defaultPicked="ALL:"
      onPick={() => setError(null)}
      pending={pending}
      error={error}
      onErrorClear={() => setError(null)}
      below={(st) => (
        <StopBelow
          row={rowOf(st.picked)}
          dates={dates}
          reason={reason}
          setReason={setReason}
          pending={pending}
          optionPick={
            rowOf(st.picked).scope.type === "OPTION" ? (
              <OptionPick
                products={(lists?.products ?? []).map((p) => ({ id: p.id, name: p.name }))}
                options={options}
                value={opt}
                invalid={!!error}
                onChange={(v) => {
                  setOpt(v);
                  setError(null);
                }}
              />
            ) : null
          }
        />
      )}
      enterHint="pick"
      actions={(st) => (
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => void apply(st.picked)} disabled={pending}>
            <Pending on={pending} idle="Stop reservations" busy="Stopping…" />
          </Button>
        </>
      )}
      phoneAction={{ label: () => "Stop reservations", pendingLabel: "Stopping…", destructive: true, onClick: (st) => void apply(st.picked) }}
    />
  );
}

/** Under the list: what is picked, the reason, and what happens (bookings kept). */
/** "One option": the product, then one of its options (both searchable). */
function OptionPick({ products, options, value, invalid, onChange }: { products: { id: string; name: string }[]; options: { id: string; name: string }[] | null; value: { id: string; optionId: string }; invalid?: boolean; onChange: (v: { id: string; optionId: string }) => void }) {
  return (
    <span className="grid min-w-0 grid-cols-2 gap-2 max-md:grid-cols-1">
      <ProductCombobox id="gc-stop-product" value={value.id} onChange={(id) => onChange({ id, optionId: "" })} placeholder="Search a product" invalid={invalid && !value.id} products={products} className="w-full bg-background" />
      <ProductCombobox
        id="gc-stop-option"
        value={value.optionId}
        onChange={(optionId) => onChange({ ...value, optionId })}
        placeholder={!value.id ? "Choose the product first" : options === null ? "Loading the options…" : "Search an option"}
        noMatch={options?.length === 0 ? "This product has no options." : "No option matches."}
        invalid={invalid && !!value.id && !value.optionId}
        products={options ?? []}
        className={cn("w-full bg-background", !value.id && "pointer-events-none opacity-50")}
      />
    </span>
  );
}

function StopBelow({ row, dates, reason, setReason, pending, optionPick }: { row: StopRow; dates: string[]; reason: string; setReason: (v: string) => void; pending: boolean; /** "One option": the two pickers in place of the name. */ optionPick?: ReactNode }) {
  const ready = row.scope.type !== "OPTION" || (!!row.scope.id && !!row.scope.optionId);
  const pv = usePreview(ready ? { kind: "STOP", ...scopeBody(row.scope) } : null, dates);
  const kept = pv.data?.bookingsKept ?? 0;
  const type = row.scope.type;
  return (
    <div className="flex flex-col gap-2.5 px-4 py-3">
      {/* Desktop: "Stop for" and the reason on one row, to keep the palette short. */}
      <div className={cn("grid items-end gap-3", optionPick ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] max-md:grid-cols-1")}>
        <div className="flex min-w-0 flex-col gap-1 text-[calc(var(--aw-px)*12.5)]">
          <span className="text-[calc(var(--aw-px)*10.5)] font-semibold tracking-[0.06em] text-muted-foreground uppercase">Stop for</span>
          {optionPick ?? <b className="truncate leading-9 font-semibold max-md:leading-normal">{row.name}</b>}
        </div>
        <label className="flex min-w-0 flex-col gap-1 text-[calc(var(--aw-px)*12.5)]">
          <span>
            <b className="font-semibold">Reason</b> <span className="text-muted-foreground">Optional · only the team sees it</span>
          </span>
          <input
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Christmas holiday"
            disabled={pending}
            className="h-9 rounded-md border bg-background px-3 text-[calc(var(--aw-px)*13)] outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11 max-md:text-base"
          />
        </label>
      </div>
      <div className="rounded-[var(--radius)] bg-muted/60 px-3 py-2">
        <Note>
          {type === "OPTION" ? (
            ready ? (
              <>The booking forms and the manual booking form can&apos;t pick these dates for {row.name}. The other options stay open. </>
            ) : (
              <>Choose the product, then the option to stop. </>
            )
          ) : type === "BRAND" ? (
            <>The {row.name}&apos;s booking form stops showing these dates. The office can still add a booking by hand (with a warning). </>
          ) : (
            <>The booking forms and the manual booking form can&apos;t pick these dates{type === "ALL" ? "" : ` for ${row.name}`}. </>
          )}
          {!ready ? null : pv.loading ? (
            <Bone w={120} h={10} className="inline-block align-middle" />
          ) : kept > 0 ? (
            <>
              The <b className="font-semibold text-foreground">{kept === 1 ? "1 booking" : `${kept} bookings`}</b> already on these dates {kept === 1 ? "is" : "are"} kept.
            </>
          ) : (
            "No booking is on these dates."
          )}{" "}
          You can reopen at any time.
        </Note>
      </div>
    </div>
  );
}

// ---------------- change the price (raise or lower) ----------------

/**
 * Owner: Raise or Lower by % or €, same look and rules as the product calendar's PriceDialog.
 * A lower is a RAISE rule with a negative value (design/calendar/api-contract.md): −100% at most;
 * a lower in € is cut at €0 per product by the server. The newest rule wins.
 */
export function PriceChangeDialog({ dates, today, lists, onClose, onDone }: { dates: string[]; today: string; lists: BookingLists | null; onClose: () => void; onDone: (r: Raise, n: number) => void }) {
  const [scope, setScope] = useState<Scope>({ type: "ALL", id: "" });
  const [mode, setMode] = useState<"raise" | "lower">("raise");
  const [unit, setUnit] = useState<"percent" | "amount">("percent");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const errId = useId();

  const lower = mode === "lower";
  const v = Number(text.replace(",", "."));
  const ok = text.trim() !== "" && Number.isFinite(v) && v > 0;
  const missing = scope.type !== "ALL" && (!scope.id || (scope.type === "OPTION" && !scope.optionId));
  let problem: string | null = null;
  if (missing) problem = scope.type === "OPTION" && scope.id ? "Choose the option." : `Choose the ${scope.type === "OPTION" ? "product" : NOUN[scope.type]}.`;
  else if (!ok) problem = "Type an amount above 0.";
  else if (unit === "percent" && lower && v > 100) problem = "Lower by 100% at most (100% = free).";
  else if (unit === "percent" && v > RAISE_PERCENT_MAX) problem = `Raise by ${RAISE_PERCENT_MAX}% at most.`;
  else if (unit === "amount" && v > RAISE_AMOUNT_MAX) problem = "This amount is too big.";
  else if (Math.round(v * 100) !== v * 100) problem = "Use at most 2 decimals.";
  const change: Raise | null = ok && !problem ? { type: unit, value: lower ? -v : v } : null;
  const pv = usePreview(change ? { kind: "RAISE", ...scopeBody(scope), priceChange: change } : null, dates);

  async function apply() {
    setTried(true);
    if (problem || !change) return;
    setPending(true);
    setError(null);
    try {
      await addRules({ kind: "RAISE", ...scopeBody(scope), priceChange: change }, dates);
      onDone(change, dates.length);
    } catch (e) {
      setError(calError(e));
      setPending(false);
    }
  }

  const ex = pv.data?.example;
  return (
    <Modal
      open
      size="lg"
      onOpenChange={(o) => !o && onClose()}
      pending={pending}
      title="Change the price"
      sub={`${selectionLong(dates, today)} · ${daysText(dates.length)} · ${scope.type === "OPTION" ? "applies to one option only" : "applies to every option of the products"}`}
      foot={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={pending}>
            {/* The same words as the product calendar's Change price and Seats limit (owner). */}
            <Pending on={pending} idle={dates.length === 1 ? "Apply to this day" : `Apply to ${daysText(dates.length)}`} busy="Applying…" />
          </Button>
        </>
      }
    >
      <b className="text-[calc(var(--aw-px)*12.5)] font-semibold">For</b>
      <ScopePicker value={scope} onChange={setScope} lists={lists} invalid={tried} />
      <b className="text-[calc(var(--aw-px)*12.5)] font-semibold">Change</b>
      <div className="flex flex-wrap items-center gap-2.5">
        <Seg
          label="Raise or lower"
          value={mode}
          onChange={setMode}
          options={[
            ["raise", "Raise"],
            ["lower", "Lower"],
          ]}
        />
        <span className="inline-flex h-9 items-center overflow-hidden rounded-md border bg-background max-md:h-11">
          <span aria-hidden className="grid h-full w-8 place-items-center border-r bg-muted/60 text-[calc(var(--aw-px)*13)] text-muted-foreground">
            {lower ? "\u2212" : "+"}
          </span>
          <input
            inputMode="decimal"
            aria-label={`${lower ? "Decrease" : "Increase"} in ${unit === "percent" ? "percent" : "euros"}`}
            aria-invalid={tried && !!problem}
            aria-describedby={tried && problem ? errId : undefined}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder={unit === "percent" ? "20" : "10"}
            className="h-full w-[calc(var(--aw-px)*72)] bg-transparent px-2.5 text-[calc(var(--aw-px)*13)] tabular-nums outline-none max-md:text-base"
          />
          <span aria-hidden className="pr-2.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
            {unit === "percent" ? "%" : "€"}
          </span>
        </span>
        <Seg
          label="Percent or euros"
          value={unit}
          onChange={setUnit}
          options={[
            ["percent", "%"],
            ["amount", "€"],
          ]}
        />
      </div>
      <small className="-mt-1 text-[calc(var(--aw-px)*12)] text-muted-foreground">
        {scope.type === "OPTION"
          ? lower
            ? "Off this option's price (all people types). A price never goes below €0."
            : "On top of this option's price (all people types)."
          : lower
            ? "Off the product price (all options, all people types). A price never goes below €0."
            : "On top of the product price (all options, all people types)."}
      </small>
      {tried && problem && <Err id={errId}>{problem}</Err>}
      <div className="shrink-0 overflow-hidden rounded-[var(--radius)] border text-[calc(var(--aw-px)*12.5)]">
        <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*110)] gap-2 border-b bg-muted/40 px-3 py-2 font-medium text-muted-foreground">
          <span>The form shows (adult, cheapest option)</span>
          <span className="text-right">Normal</span>
          <span className="text-right">New</span>
        </div>
        {pv.loading ? (
          <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*110)] items-center gap-2 px-3 py-2.5">
            <Bone w={160} h={11} />
            <Bone w={36} h={11} className="justify-self-end" />
            <Bone w={60} h={11} className="justify-self-end" />
          </div>
        ) : ex && change ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*110)] items-center gap-2 border-b px-3 py-2">
              <span className="truncate" title={ex.optionName ? `${ex.optionName} · ${ex.productName}` : ex.productName}>
                {ex.optionName ? `${ex.optionName} · ${ex.productName}` : ex.productName}
              </span>
              <s className="text-right text-muted-foreground tabular-nums">{euro(ex.price)}</s>
              <b className="flex items-center justify-end gap-1.5 font-semibold tabular-nums">
                {euro(ex.raisedPrice)}
                {ex.raisedPrice !== ex.price && (
                  <span className={cn("inline-flex items-center gap-0.5 rounded px-1 py-px text-[calc(var(--aw-px)*10.5)] font-semibold", ex.raisedPrice > ex.price ? "bg-destructive/12 text-destructive dark:bg-destructive/20" : "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300")}>
                    {ex.raisedPrice > ex.price ? <IconArrowUp className="size-2.5" /> : <IconArrowDown className="size-2.5" />}
                    {change.type === "percent" ? `${Math.abs(change.value)}%` : euro(Math.abs(ex.raisedPrice - ex.price))}
                  </span>
                )}
              </b>
            </div>
            <p className="px-3 py-2 text-muted-foreground">
              {pv.data && pv.data.productsAffected > 1 ? `+ ${pv.data.productsAffected - 1} more ${pv.data.productsAffected - 1 === 1 ? "product" : "products"}, ${lower ? "lowered" : "raised"} the same way` : "1 product"}
            </p>
          </>
        ) : (
          <p className="px-3 py-3 text-muted-foreground">{missing ? "Choose who it is for to see the prices." : change ? "No product with a price here." : `Type the ${lower ? "decrease" : "increase"} to see the new price.`}</p>
        )}
      </div>
      <div className="rounded-[var(--radius)] bg-muted/60 px-3 py-2.5">
        <Note>
          Bookings already received <b className="font-semibold text-foreground">keep their price</b>. A product&apos;s own day price (its calendar) applies on top of this change. Remove the rule at any time: prices go back to normal.
        </Note>
      </div>
      {error && <Err id={`${errId}-s`}>{error}</Err>}
    </Modal>
  );
}
