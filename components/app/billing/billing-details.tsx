"use client";

import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bone } from "@/components/app/data-table/parts";
import { StatusPill } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api";
import { peopleText } from "@/lib/bookings";
import { billingApi, docMoney, issuedText, openPdf, type BillingDoc, type BillingVersion, type BillingDocument, type BillingRow } from "@/lib/billing";
import { useCanInvoice } from "./doc-links";
import { DocEditor } from "./doc-editor";
import { cn } from "@/lib/utils";
import { IconDownloadDoc, IconEditDoc, IconInvoice, IconReceipt, IconView } from "./icons";

// The Users / Promo codes opened row's look: small caps heads, a label/value grid.
const HEAD = "mb-1.5 flex items-baseline justify-between text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
const KV = "grid grid-cols-[calc(var(--aw-px)*96)_minmax(0,1fr)] items-baseline gap-x-2.5 gap-y-1";
const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const NUM = "text-right tabular-nums whitespace-nowrap";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const tripDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca" });

type Kind = "invoice" | "receipt";
type Loaded = { id: string; doc: BillingDocument } | { id: string; error: string };

/** GET /billing/documents/{id}, once per document while the row is open. */
function useDocument(id: string | null) {
  const [state, setState] = useState<Loaded | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    billingApi.document(id).then(
      (doc) => alive && setState({ id, doc }),
      (e) => alive && setState({ id, error: errorMessage(e) })
    );
    return () => {
      alive = false;
    };
  }, [id, tick]);
  const retry = useCallback(() => {
    setState(null);
    setTick((t) => t + 1);
  }, []);
  return { loaded: state && state.id === id ? state : null, retry };
}

/** Label + value; nothing at all when the value is empty (no "null", no empty lines). */
function Field({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "" || children === false) return null;
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

/** The bones: the same frame as the document (header, two blocks on the left, the lines + totals on the right). */
export function BillingDocSkeleton({ stacked }: { stacked?: boolean }) {
  const kv = (n: number) => (
    <ul className="flex flex-col gap-1.5">
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="flex h-[calc(var(--aw-px)*17)] items-center gap-2.5">
          <Bone w={64} />
          <Bone w={150 - i * 18} />
        </li>
      ))}
    </ul>
  );
  return (
    <div aria-busy aria-label="Loading the document" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Bone w={150} h={14} />
        <Bone w={110} h={10} />
        <span className="ml-auto flex gap-1.5">
          <Bone w={76} h={28} r={7} />
          {!stacked && <Bone w={110} h={28} r={7} />}
        </span>
      </div>
      <div className={cn("grid gap-4", !stacked && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-x-8")}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Bone w={70} h={8} />
            {kv(3)}
          </div>
          <div className="flex flex-col gap-2">
            <Bone w={50} h={8} />
            {kv(4)}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Bone w={50} h={8} />
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className={cn("flex h-[calc(var(--aw-px)*24)] items-center gap-3 border-border/60", i < 3 && "border-b")}>
              <Bone w={170 - i * 25} />
              <Bone w={40} className="ml-auto" />
              <Bone w={56} />
            </span>
          ))}
          <span className="mt-1 flex flex-col items-end gap-1.5">
            <Bone w={170} />
            <Bone w={190} h={12} />
            <Bone w={150} />
          </span>
        </div>
      </div>
    </div>
  );
}

/** GET …/history, again after each save (`version`). */
function useHistory(id: string, version: number) {
  const [state, setState] = useState<{ key: string; list: BillingVersion[] | null; error: string | null } | null>(null);
  const key = `${id}|${version}`;
  useEffect(() => {
    let alive = true;
    billingApi.history(id).then(
      (list) => alive && setState({ key, list, error: null }),
      (e) => alive && setState({ key, list: null, error: errorMessage(e) })
    );
    return () => {
      alive = false;
    };
  }, [id, key]);
  return state && state.key === key ? state : null;
}

const whenFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca" });
/** The lines' TVA in words: one mode for all, or "TVA per line". */
function byLineMode(d: BillingDocument) {
  const modes = new Set((d.document?.lines ?? []).map((l) => l.taxMode ?? d.document?.tax.mode ?? "INCLUDED"));
  if (modes.size > 1) return "TVA per line";
  return [...modes][0] === "ADDED" || (!modes.size && d.document?.tax.mode === "ADDED") ? "TVA added on top" : "prices include TVA";
}

/** The contract's field names, in words. */
const FIELD: Record<string, string> = {
  number: "Number",
  "client.name": "Client name",
  "client.company": "Company",
  "client.address": "Address",
  "client.taxId": "ICE / tax ID",
  "client.email": "Email",
  "client.phone": "Phone",
  currency: "Currency",
  lines: "Lines",
  "tax.rate": "Default TVA",
  "tax.mode": "Default TVA mode",
  notes: "Notes",
  "exchange.rate": "Exchange rate",
  "exchange.mode": "Rate",
};
const MODE_TEXT: Record<string, string> = { INCLUDED: "included in the price", ADDED: "added on top", AUTO: "today's rate", RATE: "rate typed", MANUAL: "MAD prices typed" };
type HistLine = { label?: string; quantity?: number; unitPrice?: number; taxRate?: number | null; taxMode?: string | null };
/** A history value as short text: the lines as "2 × Adult at 20.00; …", the rest as is. */
function valueText(field: string, v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (field === "lines" && Array.isArray(v)) return (v as HistLine[]).map((l) => `${l.quantity ?? "?"} × ${l.label ?? ""} at ${typeof l.unitPrice === "number" ? l.unitPrice.toFixed(2) : "?"}${l.taxRate != null ? ` (TVA ${l.taxRate}%${l.taxMode === "ADDED" ? " added" : l.taxMode ? " incl." : ""})` : ""}`).join("; ");
  if (field === "tax.rate") return `${String(v)}%`;
  if (typeof v === "string" && MODE_TEXT[v]) return MODE_TEXT[v];
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
/** History (owner): one entry per saved version, newest first: when · who · version, then "Field: before → after". */
function History({ id, version }: { id: string; version: number }) {
  const h = useHistory(id, version);
  const count = h?.list?.length ?? 0;
  return (
    <section aria-label="History" aria-busy={!h || undefined} className="min-w-0 border-t pt-3 text-xs">
      <h3 className={HEAD}>{count > 0 ? `History · ${count} ${count === 1 ? "edit" : "edits"}` : "History"}</h3>
      {!h ? (
        <ul className="flex flex-col gap-2" aria-hidden>
          {[0, 1].map((i) => (
            <li key={i} className="flex flex-col gap-1">
              <Bone w={150} h={9} />
              <Bone w={260 - i * 60} />
            </li>
          ))}
        </ul>
      ) : h.error ? (
        <p className="text-destructive">Could not load the history: {h.error}</p>
      ) : !count ? (
        <p className="text-muted-foreground">No edits yet. The document is as it was issued (version 1).</p>
      ) : (
        <ol className="flex flex-col">
          {h.list!.map((v) => (
            <li key={v.version} className="flex flex-col gap-1 border-b border-border/60 py-1.5 last:border-b-0">
              <span className={SMALL}>
                {whenFmt.format(new Date(v.at))}
                {v.by && ` · ${v.by.name}`} · version {v.version}
              </span>
              <ul className="flex flex-col gap-0.5">
                {v.changes.map((c, i) => {
                  const before = valueText(c.field, c.before);
                  const after = valueText(c.field, c.after);
                  return (
                    <li key={i} className="grid grid-cols-[calc(var(--aw-px)*96)_minmax(0,1fr)] gap-x-2.5">
                      <span className="text-muted-foreground">{FIELD[c.field] ?? c.field}</span>
                      <span className="min-w-0 break-words">
                        <span className="text-muted-foreground line-through decoration-muted-foreground/50">{before ?? "empty"}</span>
                        <span className="px-1 text-muted-foreground" aria-label="changed to">
                          →
                        </span>
                        <span className="font-medium">{after ?? "empty"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * The document: header (type, number, issued, Edit for the owner, PDF buttons), who / what on the left, lines +
 * totals on the right, then its History. Edit switches it to the edit form (Save / Cancel); no Delete.
 */
function DocumentView({ d: first, short, stacked, onChanged }: { d: BillingDocument; short: BillingDoc; stacked?: boolean; onChanged?: () => void }) {
  const [d, setD] = useState(first);
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const canEdit = useCanInvoice();
  const kind = d.type === "INVOICE" ? "invoice" : "receipt";
  const xc = d.currency === "MAD" ? (d.document?.exchange ?? null) : null;
  const m = (n: number) => docMoney(n, d.currency);
  const gone = d.booking.status === null;
  const LINE = cn("grid gap-x-3", stacked ? "grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*36)_calc(var(--aw-px)*80)]" : "grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*40)_calc(var(--aw-px)*84)_calc(var(--aw-px)*72)_calc(var(--aw-px)*88)]");
  // TVA per line (owner): the edited document's own rate; else the document's.
  const rateOf = (i: number) => (d.edited ? d.document?.lines[i]?.taxRate : null) ?? d.document?.tax.rate ?? d.taxRate ?? 0;
  const addedOn = (i: number) => ((d.edited ? d.document?.lines[i]?.taxMode : null) ?? d.document?.tax.mode) === "ADDED";
  const taxText = (i: number) => `${rateOf(i)}% ${addedOn(i) ? "added" : "incl."}`;
  // One TVA row per rate (draft 3: totals.taxes); older answers: the single rate.
  const byRate = d.totals?.taxes?.length ? d.totals.taxes.map((g) => ({ rate: g.rate, ht: g.base, tva: g.amount })) : d.tax != null ? [{ rate: d.taxRate ?? 0, ht: d.totals?.ht ?? d.total - d.tax, tva: d.tax }] : [];
  const tripPart = (
      <section aria-label="Trip" className="min-w-0">
        <h3 className={HEAD}>Trip</h3>
        <dl className={KV}>
          <Field label="Booking">
            {gone ? (
              <span className="font-mono font-semibold">{d.booking.reference}</span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-2">
                <Link href={`/bookings/${encodeURIComponent(d.booking.id)}`} className="rounded-sm font-mono font-semibold tracking-[0.02em] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  {d.booking.reference}
                </Link>
                {d.booking.status && <StatusPill status={d.booking.status} />}
              </span>
            )}
          </Field>
          <Field label="Product">{d.trip.product}</Field>
          <Field label="Option">{d.trip.option}</Field>
          <Field label="Date">
            <span className="tabular-nums">
              {tripDay(d.trip.date)}
              {d.trip.startTime && ` · ${d.trip.startTime}`}
            </span>
          </Field>
          <Field label="People">{d.trip.people.length ? peopleText(d.trip.people) : null}</Field>
          <Field label="Pickup">{d.trip.pickup}</Field>
          <Field label="Drop-off">{d.trip.dropoff}</Field>
          <Field label="Brand">{d.brand?.name}</Field>
        </dl>
      </section>
  );
  if (editing)
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <DocEditor
          d={d}
          trip={tripPart}
          stacked={stacked}
          key={d.version ?? 1}
          onCancel={() => setEditing(false)}
          onReload={() => void billingApi.document(d.id).then(setD, () => undefined)}
          onSaved={(next) => {
            setD(next);
            setEditing(false);
            setSaved(true);
            setVersion((v) => v + 1);
            onChanged?.();
          }}
        />
      </div>
    );
  return (
    <article aria-label={`${d.type === "INVOICE" ? "Invoice" : "Receipt"} ${d.number}`} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="font-mono text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold tracking-[0.02em]">{d.number}</b>
          <span className={SMALL}>
            {d.type === "INVOICE" ? "Invoice" : "Receipt"} · issued {issuedText(d.issuedAt)}
            {d.issuedBy?.name && ` by ${d.issuedBy.name}`}
            {d.source === "backfill" && " · made for an older booking"}
          </span>
        </span>
        {(gone || d.booking.status === "CANCELLED") && <span className={SMALL}>{gone ? "The booking was deleted. The document stays." : "Booking cancelled. The document stays."}</span>}
        {saved && (
          <span role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Saved.
          </span>
        )}
        {/* The actions bar: Edit (owner) first, then the PDF. No Delete: documents are never deleted. */}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {canEdit && (
            <Button variant="outline" size="sm" onClick={() => (setEditing(true), setSaved(false))} aria-label={`Edit ${kind} ${d.number}`}>
              <IconEditDoc />
              Edit
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => openPdf({ ...short, number: d.number })} aria-label={`View ${kind} ${d.number}`}>
            <IconView />
            View
          </Button>
          <Button variant="outline" size="sm" onClick={() => openPdf({ ...short, number: d.number }, true)}>
            <IconDownloadDoc />
            {stacked ? "PDF" : "Download PDF"}
          </Button>
        </span>
      </header>
      <div className={cn("grid gap-4 text-xs", !stacked && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-x-8")}>
        <div className="flex min-w-0 flex-col gap-4">
          {d.issuer && (
            <section aria-label="From" className="min-w-0">
              <h3 className={HEAD}>From</h3>
              <dl className={KV}>
                <Field label="Company">{d.issuer.name}</Field>
                <Field label="Address">{d.issuer.address}</Field>
                {(d.issuer.legalIds ?? []).map((x) => (
                  <Field key={x.label} label={x.label}>
                    <span className="tabular-nums">{x.value}</span>
                  </Field>
                ))}
              </dl>
            </section>
          )}
          <section aria-label="Customer" className="min-w-0">
            <h3 className={HEAD}>Customer</h3>
            <dl className={KV}>
              <Field label="Name">{d.customer.name}</Field>
              <Field label="Company">{d.document?.client.company}</Field>
              <Field label="ICE / tax ID">{d.document?.client.taxId && <span className="tabular-nums">{d.document.client.taxId}</span>}</Field>
              <Field label="Email">{d.customer.email}</Field>
              <Field label="Phone">{d.customer.phone && <span className="tabular-nums">{d.customer.phone}</span>}</Field>
              <Field label="Address">{d.customer.address && <span className="whitespace-pre-line">{d.customer.address}</span>}</Field>
              <Field label="Country">{d.customer.country}</Field>
            </dl>
          </section>
          {tripPart}
        </div>
        <section aria-label="Lines and totals" className="min-w-0">
          <h3 className={HEAD}>
            Lines
            <span className="font-normal tracking-normal normal-case">
              {d.currency} · {byLineMode(d)}
            </span>
          </h3>
          {xc && (
            <p className={cn(SMALL, "-mt-0.5 mb-1.5 tabular-nums")}>
              {xc.mode === "MANUAL" ? "MAD prices typed by hand" : `1 EUR = ${xc.rate} MAD`}
              {xc.rateDate && ` · ${issuedText(`${xc.rateDate}T12:00:00Z`)}`}
              {xc.mode === "AUTO" ? (xc.source ? ` · ${xc.source}` : "") : xc.mode === "RATE" ? " · rate typed by hand" : ""}
            </p>
          )}
          {/* Divs, not a <table>: the Billing table's cell styles must not reach this one.
              The last line has no bottom line: the Total's own line is the only one under it (owner). */}
          <div role="table" aria-label="Lines" className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <div role="row" className={cn(LINE, SMALL, "border-b pb-1.5 font-medium")}>
              <span role="columnheader">Item</span>
              <span role="columnheader" className={NUM}>
                Qty
              </span>
              {!stacked && (
                <span role="columnheader" className={NUM}>
                  Unit price
                </span>
              )}
              {!stacked && (
                <span role="columnheader" className={NUM}>
                  TVA
                </span>
              )}
              <span role="columnheader" className={NUM}>
                Amount
              </span>
            </div>
            {d.lines.length === 0 ? (
              <p className="py-2 text-muted-foreground">No lines.</p>
            ) : (
              d.lines.map((l, i) => (
                <div role="row" key={i} className={cn(LINE, "items-start border-b border-border/60 py-1.5 last:border-b-0")}>
                  <span role="cell" className="min-w-0">
                    <span className="block truncate" title={l.label}>
                      {l.label}
                    </span>
                    {(l.detail || stacked) && (
                      <small className={cn(SMALL, "block truncate")}>{[l.detail, stacked && l.quantity > 1 ? `${m(l.unitPrice)} each` : null, stacked ? `TVA ${taxText(i)}` : null].filter(Boolean).join(" · ")}</small>
                    )}
                  </span>
                  <span role="cell" className={NUM}>
                    {l.quantity}
                  </span>
                  {!stacked && (
                    <span role="cell" className={NUM}>
                      {m(l.unitPrice)}
                    </span>
                  )}
                  {!stacked && (
                    <span role="cell" className={cn(NUM, "text-muted-foreground")}>
                      {taxText(i)}
                    </span>
                  )}
                  <span role="cell" className={NUM}>
                    {/* TVA added on top: the server's line total is TTC, so the line shows qty × unit price (HT). */}
                    {m(addedOn(i) ? Math.round(l.quantity * l.unitPrice * 100) / 100 : l.total)}
                  </span>
                </div>
              ))
            )}
          </div>
          <dl className="mt-2 ml-auto grid w-full max-w-[calc(var(--aw-px)*300)] grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] [&>dd]:text-right [&>dd]:tabular-nums">
            {d.discount && (
              <>
                <dt className="text-muted-foreground">Lines</dt>
                <dd>{m(d.subtotal)}</dd>
                <dt className="text-muted-foreground">Discount{d.discount.code && <span className="font-mono"> · {d.discount.code}</span>}</dt>
                <dd className="text-emerald-700 dark:text-emerald-400">−{m(d.discount.amount)}</dd>
              </>
            )}
            {/* HT / TVA / TTC (owner): HT from the server, or the total minus the TVA. */}
            {byRate.length > 0 && (
              <>
                <dt className="text-muted-foreground">Total excl. TVA (HT)</dt>
                <dd>{m(d.totals?.ht ?? byRate.reduce((n, g) => n + g.ht, 0))}</dd>
                {/* One TVA row per rate (owner: TVA per product). */}
                {byRate.map((g) => (
                  <Fragment key={g.rate}>
                    <dt className="text-muted-foreground">
                      TVA {g.rate}%{byRate.length > 1 && <span className="text-muted-foreground/80"> on {m(g.ht)}</span>}
                    </dt>
                    <dd>{m(g.tva)}</dd>
                  </Fragment>
                ))}
              </>
            )}
            <dt className="border-t pt-1 font-semibold">Total (TTC)</dt>
            <dd className="border-t pt-1 font-semibold">{m(d.total)}</dd>
            {d.totals?.amountInWords && <dd className={cn(SMALL, "col-span-2 -mt-0.5 text-right! italic")}>{d.totals.amountInWords}</dd>}
            <dt className="text-muted-foreground">Paid</dt>
            <dd>{m(d.paid)}</dd>
            <dt className={d.due > 0 ? "font-medium" : "text-muted-foreground"}>Left to pay</dt>
            <dd className={d.due > 0 ? "font-medium" : "text-muted-foreground"}>{m(d.due)}</dd>
          </dl>
          <p className={cn(SMALL, "mt-1 text-right")}>Paid and left to pay on the day it was issued.</p>
          {d.payments.length > 0 && (
            <div className="mt-3">
              <h3 className={HEAD}>Payments</h3>
              <ul className="flex flex-col gap-1 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
                {d.payments.map((p, i) => (
                  <li key={i} className="flex gap-2 tabular-nums">
                    <span className="text-muted-foreground">
                      {issuedText(p.at)} {timeFmt.format(new Date(p.at))}
                    </span>
                    {p.method && <span>{p.method}</span>}
                    <span className="ml-auto">{m(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {d.document?.notes && (
            <div className="mt-3">
              <h3 className={HEAD}>Notes</h3>
              <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] whitespace-pre-line">{d.document.notes}</p>
            </div>
          )}
        </section>
      </div>
      <History id={d.id} version={version} />
    </article>
  );
}

/**
 * The opened Billing row (owner: like Users and Promo codes, the row's arrow opens it): the booking's
 * documents, Invoice / Receipt to switch when it has both. The owner can Edit each one here (no other page);
 * `onChanged` = after a save (the list reloads: the number may have changed). `stacked` = phones.
 */
export function BillingDetails({ row, stacked, onChanged }: { row: BillingRow; stacked?: boolean; onChanged?: () => void }) {
  const [kind, setKind] = useState<Kind>(row.invoice ? "invoice" : "receipt");
  const short = kind === "invoice" ? (row.invoice ?? row.receipt) : (row.receipt ?? row.invoice);
  const { loaded, retry } = useDocument(short?.id ?? null);
  const both = Boolean(row.invoice && row.receipt);
  return (
    <div className={cn("flex flex-col gap-3", stacked ? "p-3" : "pt-1.5 pr-4 pb-4 pl-[calc(var(--aw-px)*52)]")}>
      {both && (
        <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
          <TabsList aria-label="Document" className="h-[calc(var(--aw-px)*30)] rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:w-full">
            {(["invoice", "receipt"] as const).map((k) => {
              const doc = k === "invoice" ? row.invoice! : row.receipt!;
              const Icon = k === "invoice" ? IconInvoice : IconReceipt;
              return (
                <TabsTrigger key={k} value={k} className="h-full gap-1.5 px-2.5 py-0 text-xs font-normal text-muted-foreground data-active:font-semibold dark:data-active:border-transparent dark:data-active:bg-background">
                  <Icon className="size-3.5" />
                  {k === "invoice" ? "Invoice" : "Receipt"}
                  <span className="font-mono text-[calc(var(--aw-px)*11)]">{doc.number}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      )}
      {!short ? (
        <p className="text-xs text-muted-foreground">This booking has no document yet.</p>
      ) : !loaded ? (
        <BillingDocSkeleton stacked={stacked} />
      ) : "error" in loaded ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-destructive">Could not load {short.number}: {loaded.error}</span>
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : (
        <DocumentView key={loaded.doc.id} d={loaded.doc} short={short} stacked={stacked} onChanged={onChanged} />
      )}
    </div>
  );
}
