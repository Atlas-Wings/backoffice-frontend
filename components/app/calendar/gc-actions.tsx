"use client";

import { useEffect, useId, useState } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import type { BookingLists } from "@/lib/bookings";
import { addRules, calError, previewOf, raiseText, runs, RAISE_AMOUNT_MAX, RAISE_PERCENT_MAX, type Raise, type RuleInput, type RulePreview, type ScopeType } from "@/lib/calendar";
import { euro } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconCross, IconLock, IconMoneyChange, IconRotateLeft, IconUnlock } from "@/components/app/products/icons";
import { Err, Modal, Note, Pending, Seg, daysText, selectionLong, selectionText } from "@/components/app/products/calendar/cal-actions";

// ---------------- selection bar ----------------

/** "2 days · Wed 30 – Thu 31 Dec" · Stop reservations · Raise price · (Reopen / Remove the +20%) · ×. */
export function GcSelectionBar({ dates, today, stops, raises, onStop, onRaise, onReopen, onRemoveRaise, onClear }: { dates: string[]; today: string; stops: number; raises: Raise[]; onStop: () => void; onRaise: () => void; onReopen: () => void; onRemoveRaise: () => void; onClear: () => void }) {
  const btn = "h-8 gap-1.5 px-2.5 text-[12.5px] max-md:h-11 max-md:flex-col max-md:gap-0.5 max-md:px-1 max-md:text-[11px] [&_svg]:size-[15px]";
  return (
    <div
      role="toolbar"
      aria-label="Selected days"
      className="awc z-30 flex items-center gap-1 rounded-[calc(var(--radius)*1.3)] border bg-card py-2 pr-2 pl-4 shadow-lg max-md:fixed max-md:inset-x-2 max-md:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-md:flex-wrap max-md:px-2 md:sticky md:bottom-4 md:mx-auto md:mt-3 md:w-fit"
    >
      <span className="mr-2 flex min-w-0 flex-col leading-tight max-md:w-full max-md:flex-row max-md:items-baseline max-md:gap-2 max-md:px-1 max-md:pb-1">
        <b className="text-[13px] font-semibold tabular-nums">{daysText(dates.length)}</b>
        <small className="truncate text-[11.5px] text-muted-foreground">{selectionText(dates, today)}</small>
      </span>
      <span className="flex items-center gap-1 max-md:grid max-md:flex-1 max-md:auto-cols-fr max-md:grid-flow-col">
        <Button variant="ghost" className={btn} onClick={onStop}>
          <IconLock />
          Stop reservations
        </Button>
        <Button variant="ghost" className={btn} onClick={onRaise}>
          <IconMoneyChange />
          Raise price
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
            Remove the {raises.length === 1 ? raiseText(raises[0]) : "rises"}
          </Button>
        )}
      </span>
      <Tip label="Clear the selection">
        <Button variant="ghost" size="icon-sm" aria-label="Clear the selection" onClick={onClear} className="text-muted-foreground max-md:absolute max-md:top-1.5 max-md:right-1.5">
          <IconCross className="size-[17px]" />
        </Button>
      </Tip>
    </div>
  );
}

// ---------------- the scope: All products / One category / One brand / One product ----------------

export type Scope = { type: ScopeType; id: string };
const NOUN: Record<ScopeType, string> = { ALL: "", CATEGORY: "category", BRAND: "brand", PRODUCT: "product" };

function ScopePicker({ value, onChange, lists, invalid }: { value: Scope; onChange: (s: Scope) => void; lists: BookingLists | null; invalid: boolean }) {
  const n = lists?.products.length ?? 0;
  const items: { type: ScopeType; title: string; list: { id: string; name: string }[] }[] = [
    { type: "ALL", title: "All products", list: [] },
    { type: "CATEGORY", title: "One category", list: lists?.categories ?? [] },
    { type: "BRAND", title: "One brand", list: lists?.brands ?? [] },
    { type: "PRODUCT", title: "One product", list: lists?.products ?? [] },
  ];
  return (
    <div role="radiogroup" aria-label="For" className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
      {items.map((it) => {
        const on = value.type === it.type;
        const pickIt = () => !on && onChange({ type: it.type, id: "" });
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
              "flex min-h-[64px] cursor-pointer gap-2.5 rounded-[var(--radius)] border px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-foreground/60 bg-muted/60" : "hover:bg-muted/40",
              on && invalid && it.type !== "ALL" && !value.id && "border-destructive"
            )}
          >
            <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2", on ? "border-foreground" : "border-muted-foreground/50")}>{on && <i className="size-2 rounded-full bg-foreground" />}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <b className="text-[13px] font-semibold">{it.title}</b>
              {it.type === "ALL" ? (
                <small className="text-[12px] text-muted-foreground">
                  {n} {n === 1 ? "product" : "products"}, every brand
                </small>
              ) : on ? (
                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <OptionSelect value={value.id} onChange={(id) => onChange({ type: it.type, id })} options={[{ value: "", label: "Choose…" }, ...it.list.map((x) => ({ value: x.id, label: x.name }))]} label={it.title} className="h-8 w-full bg-background max-md:h-10" />
                </span>
              ) : (
                <small className="text-[12px] text-muted-foreground">Choose…</small>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const nameOf = (s: Scope, lists: BookingLists | null) => {
  const list = s.type === "CATEGORY" ? lists?.categories : s.type === "BRAND" ? lists?.brands : lists?.products;
  return list?.find((x) => x.id === s.id)?.name ?? "";
};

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

const scopeBody = (s: Scope) => ({ scope: s.type, scopeId: s.type === "ALL" ? null : s.id });

// ---------------- stop reservations ----------------

export function StopDialog({ dates, today, lists, onClose, onDone }: { dates: string[]; today: string; lists: BookingLists | null; onClose: () => void; onDone: (n: number) => void }) {
  const [scope, setScope] = useState<Scope>({ type: "ALL", id: "" });
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const errId = useId();
  const missing = scope.type !== "ALL" && !scope.id;
  const pv = usePreview(missing ? null : { kind: "STOP", ...scopeBody(scope) }, dates);
  const n = pv.data?.bookingsKept ?? 0;

  async function apply() {
    setTried(true);
    if (missing) return;
    setPending(true);
    setError(null);
    try {
      await addRules({ kind: "STOP", ...scopeBody(scope), reason: reason.trim() || null }, dates);
      onDone(dates.length);
    } catch (e) {
      setError(calError(e));
      setPending(false);
    }
  }

  return (
    <Modal
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      pending={pending}
      title="Stop reservations"
      sub={`${selectionLong(dates, today)} · ${daysText(dates.length)}${runs(dates).length > 1 ? ` · ${runs(dates).length} rules (the days are not in a row)` : ""}`}
      foot={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={pending}>
            <Pending on={pending} idle="Stop reservations" busy="Stopping…" />
          </Button>
        </>
      }
    >
      <b className="text-[12.5px] font-semibold">For</b>
      <ScopePicker value={scope} onChange={setScope} lists={lists} invalid={tried} />
      {tried && missing && <Err id={errId}>Choose the {NOUN[scope.type]}.</Err>}
      <label className="flex flex-col gap-1.5 text-[12.5px]">
        <span>
          <b className="font-semibold">Reason</b> <span className="text-muted-foreground">Optional · only the team sees it</span>
        </span>
        <input
          value={reason}
          maxLength={200}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Christmas holiday"
          className="h-9 rounded-md border bg-background px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11 max-md:text-base"
        />
      </label>
      <div className="rounded-[var(--radius)] bg-muted/60 px-3 py-2.5">
        <Note>
          {scope.type === "BRAND" ? (
            <>The {nameOf(scope, lists) || "brand"}&apos;s booking form stops showing these dates. The office can still add a booking by hand (with a warning). </>
          ) : (
            <>The booking forms and the manual booking form can&apos;t pick these dates{scope.type === "ALL" ? "" : ` for ${nameOf(scope, lists) || `the ${NOUN[scope.type]}`}`}. </>
          )}
          {pv.loading ? (
            <Bone w={120} h={10} className="inline-block align-middle" />
          ) : n > 0 ? (
            <>
              The <b className="font-semibold text-foreground">{n === 1 ? "1 booking" : `${n} bookings`}</b> already on these dates {n === 1 ? "is" : "are"} kept.
            </>
          ) : (
            "No booking is on these dates."
          )}{" "}
          You can reopen at any time.
        </Note>
      </div>
      {error && <Err id={`${errId}-s`}>{error}</Err>}
    </Modal>
  );
}

// ---------------- raise the price ----------------

export function RaiseDialog({ dates, today, lists, onClose, onDone }: { dates: string[]; today: string; lists: BookingLists | null; onClose: () => void; onDone: (r: Raise, n: number) => void }) {
  const [scope, setScope] = useState<Scope>({ type: "ALL", id: "" });
  const [unit, setUnit] = useState<"percent" | "amount">("percent");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const errId = useId();

  const v = Number(text.replace(",", "."));
  const ok = text.trim() !== "" && Number.isFinite(v) && v > 0;
  const missing = scope.type !== "ALL" && !scope.id;
  let problem: string | null = null;
  if (missing) problem = `Choose the ${NOUN[scope.type]}.`;
  else if (!ok) problem = "Type an amount above 0.";
  else if (unit === "percent" && v > RAISE_PERCENT_MAX) problem = `Raise by ${RAISE_PERCENT_MAX}% at most.`;
  else if (unit === "amount" && v > RAISE_AMOUNT_MAX) problem = "This amount is too big.";
  else if (Math.round(v * 100) !== v * 100) problem = "Use at most 2 decimals.";
  const raise: Raise | null = ok && !problem ? { type: unit, value: v } : null;
  const pv = usePreview(raise ? { kind: "RAISE", ...scopeBody(scope), priceChange: raise } : null, dates);

  async function apply() {
    setTried(true);
    if (problem || !raise) return;
    setPending(true);
    setError(null);
    try {
      await addRules({ kind: "RAISE", ...scopeBody(scope), priceChange: raise }, dates);
      onDone(raise, dates.length);
    } catch (e) {
      setError(calError(e));
      setPending(false);
    }
  }

  const ex = pv.data?.example;
  return (
    <Modal
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      pending={pending}
      title="Raise the price"
      sub={`${selectionLong(dates, today)} · ${daysText(dates.length)}`}
      foot={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={pending}>
            <Pending on={pending} idle={raise ? `Raise price ${raiseText(raise)}` : "Raise price"} busy="Raising…" />
          </Button>
        </>
      }
    >
      <b className="text-[12.5px] font-semibold">For</b>
      <ScopePicker value={scope} onChange={setScope} lists={lists} invalid={tried} />
      <b className="text-[12.5px] font-semibold">Increase</b>
      <div className="flex flex-wrap items-center gap-2.5">
        <Seg
          label="Percent or euros"
          value={unit}
          onChange={setUnit}
          options={[
            ["percent", "%"],
            ["amount", "€"],
          ]}
        />
        <span className="inline-flex h-9 items-center overflow-hidden rounded-md border bg-background max-md:h-11">
          <span aria-hidden className="grid h-full w-8 place-items-center border-r bg-muted/60 text-[13px] text-muted-foreground">
            +
          </span>
          <input
            inputMode="decimal"
            aria-label={unit === "percent" ? "Increase in percent" : "Increase in euros"}
            aria-invalid={tried && !!problem}
            aria-describedby={tried && problem ? errId : undefined}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder={unit === "percent" ? "20" : "10"}
            className="h-full w-[72px] bg-transparent px-2.5 text-[13px] tabular-nums outline-none max-md:text-base"
          />
          <span aria-hidden className="pr-2.5 text-[12.5px] text-muted-foreground">
            {unit === "percent" ? "%" : "€"}
          </span>
        </span>
      </div>
      <small className="-mt-1 text-[12px] text-muted-foreground">On top of the product price (all options, all people types).</small>
      {tried && problem && <Err id={errId}>{problem}</Err>}
      <div className="overflow-hidden rounded-[var(--radius)] border text-[12.5px]">
        <div className="grid grid-cols-[minmax(0,1fr)_70px_80px] gap-2 border-b bg-muted/40 px-3 py-2 font-medium text-muted-foreground">
          <span>The form shows (adult, cheapest option)</span>
          <span className="text-right">Normal</span>
          <span className="text-right">Raised</span>
        </div>
        {pv.loading ? (
          <div className="grid grid-cols-[minmax(0,1fr)_70px_80px] items-center gap-2 px-3 py-2.5">
            <Bone w={160} h={11} />
            <Bone w={36} h={11} className="justify-self-end" />
            <Bone w={40} h={11} className="justify-self-end" />
          </div>
        ) : ex ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_70px_80px] items-center gap-2 border-b px-3 py-2">
              <span className="truncate" title={ex.productName}>
                {ex.productName}
              </span>
              <s className="text-right text-muted-foreground tabular-nums">{euro(ex.price)}</s>
              <b className="text-right font-semibold tabular-nums">{euro(ex.raisedPrice)}</b>
            </div>
            <p className="px-3 py-2 text-muted-foreground">
              {pv.data && pv.data.productsAffected > 1 ? `+ ${pv.data.productsAffected - 1} more ${pv.data.productsAffected - 1 === 1 ? "product" : "products"}, raised the same way` : "1 product"}
            </p>
          </>
        ) : (
          <p className="px-3 py-3 text-muted-foreground">{missing ? "Choose who it is for to see the prices." : raise ? "No product with a price here." : "Type the increase to see the new price."}</p>
        )}
      </div>
      <div className="rounded-[var(--radius)] bg-muted/60 px-3 py-2.5">
        <Note>
          Bookings already received <b className="font-semibold text-foreground">keep their price</b>. A product&apos;s own day price (its calendar) applies on top of the raise. Remove the rule at any time: prices go back to normal.
        </Note>
      </div>
      {error && <Err id={`${errId}-s`}>{error}</Err>}
    </Modal>
  );
}
