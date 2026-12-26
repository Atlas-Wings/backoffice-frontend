"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bone } from "@/components/app/data-table/parts";
import { StatusPill } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api";
import { peopleText } from "@/lib/bookings";
import { billingApi, docMoney, issuedText, openPdf, type BillingDoc, type BillingDocument, type BillingRow } from "@/lib/billing";
import { cn } from "@/lib/utils";
import { IconDownloadDoc, IconInvoice, IconReceipt, IconView } from "./icons";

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

/** The document: header (type, number, issued, PDF buttons, room for Edit later), who / what on the left, lines + totals on the right. */
function DocumentView({ d, short, stacked }: { d: BillingDocument; short: BillingDoc; stacked?: boolean }) {
  const kind = d.type === "INVOICE" ? "invoice" : "receipt";
  const m = (n: number) => docMoney(n, d.currency);
  const gone = d.booking.status === null;
  const LINE = cn("grid gap-x-3", stacked ? "grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*36)_calc(var(--aw-px)*80)]" : "grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*40)_calc(var(--aw-px)*84)_calc(var(--aw-px)*88)]");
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
        {/* The actions bar: Edit (later, owner) goes first here. No Delete: documents are never deleted. */}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openPdf(short)} aria-label={`View ${kind} ${d.number}`}>
            <IconView />
            View
          </Button>
          <Button variant="outline" size="sm" onClick={() => openPdf(short, true)}>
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
              <Field label="Email">{d.customer.email}</Field>
              <Field label="Phone">{d.customer.phone && <span className="tabular-nums">{d.customer.phone}</span>}</Field>
              <Field label="Address">{d.customer.address}</Field>
              <Field label="Country">{d.customer.country}</Field>
            </dl>
          </section>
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
        </div>
        <section aria-label="Lines and totals" className="min-w-0">
          <h3 className={HEAD}>
            Lines
            <span className="font-normal tracking-normal normal-case">{d.currency} · prices include tax</span>
          </h3>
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
                    {(l.detail || (stacked && l.quantity > 1)) && (
                      <small className={cn(SMALL, "block truncate")}>{[l.detail, stacked && l.quantity > 1 ? `${m(l.unitPrice)} each` : null].filter(Boolean).join(" · ")}</small>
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
                  <span role="cell" className={NUM}>
                    {m(l.total)}
                  </span>
                </div>
              ))
            )}
          </div>
          <dl className="mt-2 ml-auto grid w-full max-w-[calc(var(--aw-px)*300)] grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] [&>dd]:text-right [&>dd]:tabular-nums">
            {d.discount && (
              <>
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{m(d.subtotal)}</dd>
                <dt className="text-muted-foreground">Discount{d.discount.code && <span className="font-mono"> · {d.discount.code}</span>}</dt>
                <dd className="text-emerald-700 dark:text-emerald-400">−{m(d.discount.amount)}</dd>
              </>
            )}
            <dt className="border-t pt-1 font-semibold">Total</dt>
            <dd className="border-t pt-1 font-semibold">{m(d.total)}</dd>
            {d.tax != null && (
              <>
                <dt className="text-muted-foreground">Of which TVA{d.taxRate != null && ` ${d.taxRate}%`}</dt>
                <dd className="text-muted-foreground">{m(d.tax)}</dd>
              </>
            )}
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
        </section>
      </div>
    </article>
  );
}

/**
 * The opened Billing row (owner: like Users and Promo codes, the row's arrow opens it): the booking's
 * documents, Invoice / Receipt to switch when it has both. Read only for now; the header keeps room for
 * Edit (invoice number, client, currency, TVA, lines, dates: rules to come). `stacked` = phones.
 */
export function BillingDetails({ row, stacked }: { row: BillingRow; stacked?: boolean }) {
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
        <DocumentView d={loaded.doc} short={short} stacked={stacked} />
      )}
    </div>
  );
}
