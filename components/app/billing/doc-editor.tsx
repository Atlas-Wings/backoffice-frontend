"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import * as Isx from "iconsax-react";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { Segmented } from "@/components/app/products/product-option-more";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, errorMessage } from "@/lib/api";
import { billingApi, docMoney, docTotals, roundMoney, type BillingCurrency, type BillingDocEdit, type BillingDocument, type ExchangeMode, type ExchangeRate, type TaxMode } from "@/lib/billing";
import { cn } from "@/lib/utils";

const HEAD = "mb-1.5 flex items-center justify-between gap-2 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const NUM = "text-right tabular-nums whitespace-nowrap";
/** Small inputs (the details are dense); phones keep the 44px touch height (Input's own rule). */
const IN = "h-[calc(var(--aw-px)*30)] text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] md:text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]";
const ERR = "mt-0.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-destructive";
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Casablanca" });
const r2 = roundMoney;
/** "12,5" or "12.5" → 12.5; "" or junk → NaN. */
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".").replace(/\s/g, "")));
const str = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "" : String(r2(n)));

type Line = { key: number; label: string; qty: string; eur: string; mad: string; tax: string; mode: TaxMode };
type LineErr = { label?: string; qty?: string; price?: string; tax?: string };
type Errors = { number?: string; name?: string; email?: string; rate?: string; tax?: string; notes?: string; lines?: Record<number, LineErr>; other?: string; conflict?: boolean };

const icon = (I: unknown, cls = "size-3.5") => {
  const C = I as React.ComponentType<{ className?: string; variant?: string; color?: string; size?: number }>;
  return <C className={cn("shrink-0", cls)} variant="Linear" color="currentColor" size={24} />;
};

/** A label beside its input (the edit form's rows). */
function Row({ label, id, error, children, className }: { label: string; id: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[calc(var(--aw-px)*96)_minmax(0,1fr)] items-start gap-x-2.5", className)}>
      <label htmlFor={id} className="pt-[calc(var(--aw-px)*7)] text-muted-foreground max-md:pt-3">
        {label}
      </label>
      <div className="min-w-0">
        {children}
        {error && <p className={ERR}>{error}</p>}
      </div>
    </div>
  );
}
const LINK = "rounded-sm font-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The document in edit mode (design/billing-edit/contract.md, owner 2026-12-26): number, client, currency, lines
 * (add / remove; a negative price = a discount line), TVA rate + INCLUDED / ADDED, notes. MAD: AUTO = today's rate
 * (ExchangeRate-API, its attribution shown, "stale" noted), RATE = a rate typed, MANUAL = MAD prices typed; both
 * manual ones have "reset to automatic". Live totals HT / TVA / TTC. Save = PUT with the version read (409 =
 * someone saved first). `trip` = the read-only Trip part. `stacked` = phones.
 */
export function DocEditor({ d, trip, stacked, onCancel, onSaved, onReload }: { d: BillingDocument; trip: ReactNode; stacked?: boolean; onCancel: () => void; onSaved: (doc: BillingDocument) => void; onReload: () => void }) {
  // The editable part (servers before the contract: built from the old fields).
  const doc = d.document ?? {
    number: d.number,
    client: { name: d.customer.name, company: null, address: d.customer.address, taxId: null, email: d.customer.email, phone: d.customer.phone },
    currency: d.currency,
    lines: [...d.lines.map((l) => ({ label: l.label, quantity: l.quantity, unitPrice: l.unitPrice, unitPriceEur: l.unitPriceEur ?? (d.currency === "EUR" ? l.unitPrice : null), taxRate: d.taxRate, total: l.total })), ...(d.discount ? [{ label: `Discount${d.discount.code ? ` ${d.discount.code}` : ""}`, quantity: 1, unitPrice: -d.discount.amount, unitPriceEur: d.currency === "EUR" ? -d.discount.amount : null, taxRate: d.taxRate, total: -d.discount.amount }] : [])],
    tax: { rate: d.taxRate ?? 0, mode: "INCLUDED" as const },
    notes: null,
    exchange: null,
  };
  const docRate = doc.exchange?.rate ?? null;
  // New lines get keys after the first ones (1..n).
  const seq = useRef(doc.lines.length);
  const [number, setNumber] = useState(doc.number);
  const [name, setName] = useState(doc.client.name ?? "");
  const [company, setCompany] = useState(doc.client.company ?? "");
  const [address, setAddress] = useState(doc.client.address ?? "");
  const [taxId, setTaxId] = useState(doc.client.taxId ?? "");
  const [email, setEmail] = useState(doc.client.email ?? "");
  const [phone, setPhone] = useState(doc.client.phone ?? "");
  const [currency, setCurrency] = useState<BillingCurrency>(doc.currency);
  const [auto, setAuto] = useState<ExchangeRate | "none" | null>(null);
  const [mode, setMode] = useState<ExchangeMode>(doc.exchange?.mode ?? "AUTO");
  const [rateText, setRateText] = useState(str(docRate));
  const [taxText, setTaxText] = useState(String(doc.tax.rate));
  const [taxMode, setTaxMode] = useState<TaxMode>(doc.tax.mode);
  const [notes, setNotes] = useState(doc.notes ?? "");
  const [lines, setLines] = useState<Line[]>(() =>
    doc.lines.map((l, i) => ({
      key: i + 1,
      label: l.label,
      qty: String(l.quantity),
      eur: str(l.unitPriceEur ?? (doc.currency === "EUR" ? l.unitPrice : docRate ? l.unitPrice / docRate : null)),
      mad: doc.currency === "MAD" ? str(l.unitPrice) : "",
      tax: String(l.taxRate ?? doc.tax.rate),
      mode: ("taxMode" in l && l.taxMode) || doc.tax.mode,
    }))
  );
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  // Today's rate (always asked: AUTO and "reset to automatic" need it). 503 rate_unavailable: type the rate.
  useEffect(() => {
    let alive = true;
    billingApi.rate().then(
      (r) => alive && setAuto(r),
      () => {
        if (!alive) return;
        setAuto("none");
        setMode((m) => (m === "AUTO" ? "RATE" : m));
      }
    );
    return () => {
      alive = false;
    };
  }, []);

  const mad = currency === "MAD";
  const today = auto && auto !== "none" ? auto : null;
  const rate = mode === "AUTO" ? (today?.rate ?? docRate ?? NaN) : num(rateText);
  const priceOf = (l: Line) => (!mad ? num(l.eur) : mode === "MANUAL" ? num(l.mad) : r2(num(l.eur) * rate));
  const amountOf = (l: Line) => r2((num(l.qty) || 0) * (priceOf(l) || 0));
  // The document's rate = the default for new lines; each line has its own (owner: TVA per product).
  const taxRate = num(taxText);
  const lineRate = (l: Line) => (Number.isFinite(num(l.tax)) ? num(l.tax) : 0);
  const totals = docTotals(lines.map((l) => ({ amount: amountOf(l), rate: lineRate(l), mode: l.mode })));
  // Paid: the booking's EUR amount, in the document's currency (MAD: with the rate).
  const paidNow = d.totals?.paid ?? d.paid;
  const paidEur = d.currency === "MAD" && docRate ? paidNow / docRate : paidNow;
  // MANUAL: the rate for the paid amount = total MAD ÷ total EUR (as the server stores it).
  const paidRate = mode === "MANUAL" ? docRateOf(lines, priceOf) : rate;
  const paid = mad ? r2(paidEur * (Number.isFinite(paidRate) && paidRate > 0 ? paidRate : 0)) : r2(paidEur);
  const m = (n: number) => docMoney(n, currency);

  // Checks (shown after the first Save; the contract's rules), then the server's own answer.
  const local: Errors = {};
  if (!/^[A-Za-z0-9\-/.]{1,20}$/.test(number.trim())) local.number = number.trim() ? "Letters, digits, - / . only (20 at most)." : "Enter the document number.";
  if (name.trim().length > 120) local.name = "120 characters at most.";
  if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) local.email = "Enter a valid email.";
  if (mad && mode === "RATE" && !(num(rateText) > 0)) local.rate = "Enter a rate above 0.";
  if (!(taxRate >= 0 && taxRate <= 100)) local.tax = "Enter a default TVA from 0 to 100.";
  if (notes.length > 1000) local.notes = "1000 characters at most.";
  lines.forEach((l, i) => {
    const e: LineErr = {};
    if (!l.label.trim()) e.label = "Enter a label.";
    const q = num(l.qty);
    if (!(q > 0 && q <= 9999) || Math.round(q * 100) / 100 !== q) e.qty = "more than 0, 9999 at most.";
    const p = priceOf(l);
    if (!(p >= -1_000_000 && p <= 1_000_000)) e.price = "a number (negative = a discount).";
    const lt = num(l.tax);
    if (!(lt >= 0 && lt <= 100) || Math.round(lt * 100) / 100 !== lt) e.tax = "0 to 100.";
    if (Object.keys(e).length) (local.lines ??= {})[i] = e;
  });
  if (!lines.length) local.other = "Add at least one line.";
  if (lines.length > 50) local.other = "50 lines at most.";
  const shown: Errors = tried ? { ...local, ...server, lines: { ...local.lines, ...server.lines } } : server;
  const blocked = Object.keys(local).length > 0;

  const setLine = (key: number, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setServer({});
  };
  const touch = () => setServer({});
  /** A MAD price typed: every line keeps its MAD price as shown, the mode becomes MANUAL. */
  const typeMad = (key: number, value: string) => {
    if (mode !== "MANUAL") {
      setLines((ls) => ls.map((l) => ({ ...l, mad: l.key === key ? value : str(priceOf(l)) })));
      setMode("MANUAL");
    } else setLine(key, { mad: value });
    touch();
  };
  const resetAuto = () => {
    setMode(today ? "AUTO" : "RATE");
    touch();
  };

  async function save() {
    setTried(true);
    if (blocked || pending) return;
    setPending(true);
    const t = (v: string) => v.trim() || null;
    const body: BillingDocEdit = {
      number: number.trim(),
      client: { name: t(name), company: t(company), address: t(address), taxId: t(taxId), email: t(email), phone: t(phone) },
      currency,
      lines: lines.map((l) => ({ label: l.label.trim(), quantity: num(l.qty), unitPrice: r2(priceOf(l)), unitPriceEur: Number.isFinite(num(l.eur)) ? r2(num(l.eur)) : null, taxRate: num(l.tax), taxMode: l.mode })),
      tax: { rate: Math.round(taxRate * 100) / 100, mode: taxMode },
      notes: t(notes),
      exchange: mad ? (mode === "RATE" ? { mode, rate: Math.round(num(rateText) * 1e6) / 1e6 } : { mode }) : null,
      version: d.version ?? 1,
    };
    try {
      onSaved(await billingApi.update(d.id, body));
    } catch (e) {
      setServer(serverErrors(e, d.type));
    }
    setPending(false);
  }

  const lineGrid = stacked
    ? "grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_calc(var(--aw-px)*84)_calc(var(--aw-px)*36)]"
    : "grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*56)_calc(var(--aw-px)*100)_calc(var(--aw-px)*84)_calc(var(--aw-px)*88)_calc(var(--aw-px)*30)]";
  const errorCount = Object.keys(shown).filter((k) => k !== "lines" && k !== "conflict").length + Object.keys(shown.lines ?? {}).length;
  const rateDay = (iso: string) => dayFmt.format(new Date(`${iso}T12:00:00Z`));

  return (
    <article aria-label={`Edit ${d.number}`} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="font-mono text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold tracking-[0.02em]">{d.number}</b>
          <span className={SMALL}>
            Editing the {d.type === "INVOICE" ? "invoice" : "receipt"} · version {d.version ?? 1} · the original stays in the history
          </span>
        </span>
        <span className="ml-auto flex items-center gap-1.5 max-md:w-full max-md:[&>*]:flex-1">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </span>
      </header>
      {shown.conflict ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 rounded-md bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">
          Someone saved this document first. Your changes are not saved.
          <button type="button" onClick={onReload} className={LINK}>
            Load the new version
          </button>
        </p>
      ) : (
        tried &&
        errorCount > 0 && (
          <p role="alert" className="rounded-md bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">
            {shown.other ?? "Fix the fields in red."}
          </p>
        )
      )}
      <div className={cn("grid gap-4 text-xs", !stacked && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-x-8")}>
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-label="Document" className="flex min-w-0 flex-col gap-1.5">
            <h3 className={HEAD}>Document</h3>
            <Row label="Number" id="bd-number" error={shown.number}>
              <Input id="bd-number" value={number} maxLength={20} onChange={(e) => (setNumber(e.target.value), touch())} aria-invalid={shown.number ? true : undefined} className={cn(IN, "font-mono")} />
            </Row>
          </section>
          <section aria-label="Client" className="flex min-w-0 flex-col gap-1.5">
            <h3 className={HEAD}>Client</h3>
            <Row label="Name" id="bd-name" error={shown.name}>
              <Input id="bd-name" value={name} maxLength={120} onChange={(e) => (setName(e.target.value), touch())} aria-invalid={shown.name ? true : undefined} className={IN} />
            </Row>
            <Row label="Company" id="bd-company">
              <Input id="bd-company" value={company} maxLength={120} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" className={IN} />
            </Row>
            <Row label="Address" id="bd-address">
              <textarea id="bd-address" value={address} maxLength={300} rows={2} onChange={(e) => setAddress(e.target.value)} placeholder="Optional" className={TEXTAREA} />
            </Row>
            <Row label="ICE / tax ID" id="bd-taxid">
              <Input id="bd-taxid" value={taxId} maxLength={40} onChange={(e) => setTaxId(e.target.value)} placeholder="Optional" className={cn(IN, "tabular-nums")} />
            </Row>
            <Row label="Email" id="bd-email" error={shown.email}>
              <Input id="bd-email" type="email" value={email} maxLength={254} onChange={(e) => (setEmail(e.target.value), touch())} aria-invalid={shown.email ? true : undefined} className={IN} />
            </Row>
            <Row label="Phone" id="bd-phone">
              <Input id="bd-phone" type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} className={cn(IN, "tabular-nums")} />
            </Row>
          </section>
          {trip}
        </div>

        <section aria-label="Lines and totals" className="flex min-w-0 flex-col gap-2.5">
          <div className={HEAD}>
            <span>Lines</span>
            <Segmented label="Currency" value={currency} options={[{ value: "EUR", label: "EUR" }, { value: "MAD", label: "MAD" }]} onChange={(c) => (setCurrency(c), touch())} className="max-md:w-auto [&>button]:px-2.5 [&>button]:py-1 [&>button]:tracking-normal [&>button]:normal-case" />
          </div>
          {mad && (
            <div className="flex flex-col gap-1 rounded-md bg-muted/50 px-2.5 py-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <label htmlFor="bd-rate" className="tabular-nums">
                  1 EUR =
                </label>
                <Input
                  id="bd-rate"
                  inputMode="decimal"
                  value={mode === "AUTO" ? str4(rate) : mode === "MANUAL" ? str4(docRateOf(lines, priceOf)) : rateText}
                  readOnly={mode === "MANUAL"}
                  onChange={(e) => {
                    setRateText(e.target.value);
                    setMode("RATE");
                    touch();
                  }}
                  aria-invalid={shown.rate ? true : undefined}
                  aria-describedby="bd-rate-src"
                  className={cn(IN, "w-[calc(var(--aw-px)*80)] text-right tabular-nums", mode === "MANUAL" && "text-muted-foreground")}
                />
                <span>MAD</span>
                <span id="bd-rate-src" className={SMALL}>
                  {mode === "AUTO" ? (
                    today ? (
                      <>
                        {rateDay(today.rateDate)} ·{" "}
                        {today.attribution ? (
                          <a href={today.attribution.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                            {today.attribution.text}
                          </a>
                        ) : (
                          today.source
                        )}
                      </>
                    ) : (
                      "Loading today's rate…"
                    )
                  ) : (
                    <>
                      <b className="font-medium text-amber-700 dark:text-amber-400">{mode === "RATE" ? "Rate typed by hand" : "MAD prices typed by hand"}</b>
                      {today && (
                        <>
                          {" · "}
                          <button type="button" onClick={resetAuto} className={LINK}>
                            Reset to automatic ({today.rate})
                          </button>
                        </>
                      )}
                    </>
                  )}
                </span>
              </div>
              {today?.stale && <p className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-amber-700 dark:text-amber-400">{today.message ?? `Today's rate could not be fetched; using the rate of ${rateDay(today.rateDate)}.`}</p>}
              {auto === "none" && <p className={SMALL}>No rate is available today: type the rate.</p>}
              {shown.rate && <p className={ERR}>{shown.rate}</p>}
            </div>
          )}

          {/* The lines: label, qty, unit price (the document's currency), amount, remove. */}
          <div role="table" aria-label="Lines" className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            {!stacked && (
              <div role="row" className={cn("grid gap-x-2 border-b pb-1.5 font-medium", lineGrid, SMALL)}>
                <span role="columnheader">Item</span>
                <span role="columnheader" className={NUM}>
                  Qty
                </span>
                <span role="columnheader" className={NUM}>
                  Unit price
                </span>
                <span role="columnheader" className={NUM}>
                  TVA
                </span>
                <span role="columnheader" className={NUM}>
                  Amount
                </span>
                <span role="columnheader" className="sr-only">
                  Remove
                </span>
              </div>
            )}
            {lines.map((l, i) => {
              const e = shown.lines?.[i] ?? {};
              const price = priceOf(l);
              const labelInput = <Input aria-label={`Line ${i + 1} label`} value={l.label} maxLength={200} onChange={(ev) => setLine(l.key, { label: ev.target.value })} aria-invalid={e.label ? true : undefined} className={IN} />;
              const qtyInput = <Input aria-label={`Line ${i + 1} quantity`} inputMode="decimal" value={l.qty} onChange={(ev) => setLine(l.key, { qty: ev.target.value })} aria-invalid={e.qty ? true : undefined} className={cn(IN, "text-right tabular-nums")} />;
              const priceInput = (
                <Input
                  aria-label={`Line ${i + 1} unit price (${currency})`}
                  inputMode="decimal"
                  value={!mad ? l.eur : mode === "MANUAL" ? l.mad : str(price)}
                  onChange={(ev) => (mad ? typeMad(l.key, ev.target.value) : setLine(l.key, { eur: ev.target.value }))}
                  aria-invalid={e.price ? true : undefined}
                  className={cn(IN, "text-right tabular-nums", mad && mode === "MANUAL" && "border-amber-500/60")}
                />
              );
              const remove = (
                <Tip label="Remove the line">
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="text-muted-foreground hover:text-destructive max-md:size-9">
                    {icon(Isx.CloseCircle, "size-4")}
                  </Button>
                </Tip>
              );
              const taxInput = <LineTax n={i + 1} tax={l.tax} mode={l.mode} invalid={Boolean(e.tax)} onChange={(patch) => setLine(l.key, patch)} />;
              const amount = <span className={cn(NUM, amountOf(l) < 0 && "text-emerald-700 dark:text-emerald-400")}>{m(amountOf(l))}</span>;
              const below = (
                <>
                  {mad && mode !== "MANUAL" && Number.isFinite(num(l.eur)) && <span className={cn(SMALL, "block")}>From {docMoney(num(l.eur), "EUR")}</span>}
                  {(e.label || e.qty || e.price || e.tax) && <span className={cn(ERR, "block")}>{[e.label, e.qty && `Qty: ${e.qty}`, e.price && `Price: ${e.price}`, e.tax && `TVA: ${e.tax}`].filter(Boolean).join(" ")}</span>}
                </>
              );
              return stacked ? (
                <div role="row" key={l.key} className="flex flex-col gap-1.5 border-b border-border/60 py-2 last:border-b-0">
                  {labelInput}
                  <div className={cn("grid items-center gap-x-2", lineGrid)}>
                    {qtyInput}
                    {priceInput}
                    {taxInput}
                    {remove}
                  </div>
                  <span className={cn("flex justify-between", SMALL)}>
                    <span>Qty · unit price · TVA</span>
                    {amount}
                  </span>
                  {below}
                </div>
              ) : (
                <div role="row" key={l.key} className="border-b border-border/60 py-1.5 last:border-b-0">
                  <div className={cn("grid items-center gap-x-2", lineGrid)}>
                    {labelInput}
                    {qtyInput}
                    {priceInput}
                    {taxInput}
                    {amount}
                    {remove}
                  </div>
                  {below}
                </div>
              );
            })}
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={lines.length >= 50} onClick={() => setLines((ls) => [...ls, { key: ++seq.current, label: "", qty: "1", eur: "", mad: "", tax: taxText, mode: taxMode }])}>
              {icon(Isx.Add)}
              Add a line
            </Button>
            <span className={SMALL}>A negative price is a discount line.</span>
          </span>

          {/* TVA: the rate (10, 20 or any) and whether the prices include it. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t pt-2.5">
            <label htmlFor="bd-tax" className="font-medium">
              Default TVA
            </label>
            <span className="flex items-center gap-1">
              <Input id="bd-tax" inputMode="decimal" value={taxText} onChange={(e) => (setTaxText(e.target.value), touch())} aria-invalid={shown.tax ? true : undefined} className={cn(IN, "w-[calc(var(--aw-px)*60)] text-right tabular-nums")} />
              <span>%</span>
            </span>
            {[10, 20].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => (setTaxText(String(r)), touch())}
                title="The rate for new lines"
                aria-pressed={taxRate === r}
                className={cn("h-[calc(var(--aw-px)*26)] rounded-full border px-2.5 text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-9", taxRate === r ? "border-primary/45 bg-primary-soft font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                {r}%
              </button>
            ))}
            <Segmented
              label="TVA and the prices"
              value={taxMode}
              options={[
                { value: "INCLUDED", label: "Included in the price" },
                { value: "ADDED", label: "Added on top" },
              ]}
              onChange={setTaxMode}
              className="sm:ml-auto"
            />
            <span className={cn(SMALL, "w-full")}>
              The default for new lines; each line has its own TVA (the button in its row).{" "}
              {Number.isFinite(taxRate) && lines.some((l) => num(l.tax) !== taxRate || l.mode !== taxMode) && (
                <button type="button" onClick={() => (setLines((ls) => ls.map((l) => ({ ...l, tax: String(taxRate), mode: taxMode }))), touch())} className={LINK}>
                  Use {taxRate}% {taxMode === "ADDED" ? "added on top" : "included"} on every line
                </button>
              )}
            </span>
            {shown.tax && <p className={cn(ERR, "w-full")}>{shown.tax}</p>}
          </div>

          <dl className="ml-auto grid w-full max-w-[calc(var(--aw-px)*300)] grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] [&>dd]:text-right [&>dd]:tabular-nums">
            <dt className="text-muted-foreground">Total excl. TVA (HT)</dt>
            <dd>{m(totals.ht)}</dd>
            {/* One TVA row per rate (owner). */}
            {totals.byRate.map((g) => (
              <Fragment key={g.rate}>
                <dt className="text-muted-foreground">
                  TVA {g.rate}%{totals.byRate.length > 1 && <span className="text-muted-foreground/80"> on {m(g.ht)}</span>}
                </dt>
                <dd>{m(g.tva)}</dd>
              </Fragment>
            ))}
            <dt className="border-t pt-1 font-semibold">Total (TTC)</dt>
            <dd className="border-t pt-1 font-semibold">{m(totals.ttc)}</dd>
            <dt className="text-muted-foreground">Paid</dt>
            <dd>{m(paid)}</dd>
            <dt className="text-muted-foreground">Left to pay</dt>
            <dd>{m(Math.max(0, r2(totals.ttc - paid)))}</dd>
          </dl>

          <div className="flex flex-col gap-1">
            <label htmlFor="bd-notes" className={HEAD}>
              Notes
            </label>
            <textarea id="bd-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={1000} placeholder="Printed on the PDF (optional)" className={TEXTAREA} />
            {shown.notes && <p className={ERR}>{shown.notes}</p>}
          </div>
        </section>
      </div>
    </article>
  );
}

/**
 * A line's TVA (owner: per line): a small button "10% incl." / "20% HT+" that opens a popover with the rate
 * (10 / 20 picks or any value) and Included in the price / Added on top.
 */
function LineTax({ n, tax, mode, invalid, onChange }: { n: number; tax: string; mode: TaxMode; invalid: boolean; onChange: (p: { tax?: string; mode?: TaxMode }) => void }) {
  const [open, setOpen] = useState(false);
  const rate = num(tax);
  return (
    <ToolbarPopover
      label={`Line ${n} TVA`}
      open={open}
      onOpenChange={setOpen}
      align="end"
      className="w-[calc(var(--aw-px)*240)] p-2.5"
      trigger={
        <button
          type="button"
          aria-label={`Line ${n} TVA: ${tax}% ${mode === "ADDED" ? "added on top" : "included"}${invalid ? " (not valid)" : ""}`}
          className={cn(
            "inline-flex h-[calc(var(--aw-px)*30)] w-full items-center justify-end gap-1 rounded-lg border border-input px-2 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] whitespace-nowrap tabular-nums outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted max-md:h-11 dark:bg-input/30",
            invalid && "border-destructive"
          )}
        >
          {Number.isFinite(rate) ? `${rate}%` : "?"}
          <span className="text-muted-foreground">{mode === "ADDED" ? "+" : "incl."}</span>
        </button>
      }
    >
      <div className="flex flex-col gap-2 text-xs">
        <span className="flex items-center gap-1.5">
          <label htmlFor={`bd-line-tax-${n}`} className="font-medium">
            TVA
          </label>
          <Input id={`bd-line-tax-${n}`} inputMode="decimal" value={tax} onChange={(e) => onChange({ tax: e.target.value })} aria-invalid={invalid || undefined} className={cn(IN, "w-[calc(var(--aw-px)*60)] text-right tabular-nums")} />
          <span>%</span>
          {[10, 20].map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rate === r}
              onClick={() => onChange({ tax: String(r) })}
              className={cn("h-[calc(var(--aw-px)*26)] rounded-full border px-2 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-9", rate === r ? "border-primary/45 bg-primary-soft font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              {r}%
            </button>
          ))}
        </span>
        <Segmented
          label={`Line ${n}: TVA and the price`}
          value={mode}
          options={[
            { value: "INCLUDED", label: "Included" },
            { value: "ADDED", label: "Added on top" },
          ]}
          onChange={(m) => onChange({ mode: m })}
          className="w-full [&>button]:flex-1"
        />
        <span className={SMALL}>{mode === "ADDED" ? "The unit price is HT: the TVA is added to it." : "The unit price is TTC: the TVA is in it."}</span>
      </div>
    </ToolbarPopover>
  );
}

const TEXTAREA = "min-h-[calc(var(--aw-px)*56)] w-full resize-y rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";
const str4 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : String(Math.round(n * 10000) / 10000));
/** MANUAL: the rate shown for information = total MAD ÷ total EUR (the contract's rule). */
function docRateOf(lines: Line[], priceOf: (l: Line) => number) {
  const eur = lines.reduce((n, l) => n + (num(l.eur) || 0) * (num(l.qty) || 0), 0);
  const madTotal = lines.reduce((n, l) => n + (priceOf(l) || 0) * (num(l.qty) || 0), 0);
  return eur > 0 ? madTotal / eur : NaN;
}

/** 400 invalid_document {reasons} / 409 version_conflict → the fields' messages. */
function serverErrors(e: unknown, type: BillingDocument["type"]): Errors {
  if (!(e instanceof ApiError)) return { other: errorMessage(e) };
  if (e.code === "version_conflict") return { conflict: true };
  const reasons = Array.isArray(e.data?.reasons) ? (e.data.reasons as string[]) : [];
  const out: Errors = {};
  for (const r of reasons) {
    const [path, ...rest] = String(r).split(": ");
    const text = `${(rest.join(": ") || path).replace(/^./, (c) => c.toUpperCase())}.`;
    const line = /^lines\[(\d+)\]\.(\w+)/.exec(path);
    if (line) {
      const i = Number(line[1]);
      const k = line[2] === "quantity" ? "qty" : line[2] === "label" ? "label" : line[2] === "taxRate" ? "tax" : "price";
      ((out.lines ??= {})[i] ??= {})[k] = text;
    } else if (path === "number") out.number = /already used/.test(text) ? `This number is used by another ${type === "INVOICE" ? "invoice" : "receipt"}.` : text;
    else if (path === "client.name") out.name = text;
    else if (path === "client.email") out.email = text;
    else if (path.startsWith("exchange")) out.rate = text;
    else if (path.startsWith("tax")) out.tax = text;
    else if (path === "notes") out.notes = text;
    else out.other = text;
  }
  if (!Object.keys(out).length) out.other = errorMessage(e);
  return out;
}
