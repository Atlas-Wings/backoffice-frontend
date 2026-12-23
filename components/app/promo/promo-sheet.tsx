"use client";

import { useEffect, useState, type ReactNode } from "react";
import * as Isx from "iconsax-react";
import { CheckList } from "@/components/app/data-table/filter-chip";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { IconRemove } from "@/components/app/data-table/dt-icons";
import { IconChevronDown, IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { CODE_RE, MAX_AMOUNT, cleanCode, discountText, promoApi, promoDay, promoErrors, type PromoAppliesTo, type PromoCode, type PromoField, type PromoInput, type PromoNamed, type PromoType } from "@/lib/promo-codes";
import { cn } from "@/lib/utils";
import { DateField } from "./date-field";

const bulk = (Icon: unknown, className: string) => {
  const C = Icon as React.ComponentType<{ variant: "Bulk"; color: string; className?: string; "aria-hidden"?: boolean }>;
  return <C variant="Bulk" color="currentColor" aria-hidden className={className} />;
};

const T13 = "text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]";
const T12 = "text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]";
const T11 = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]";
const LABEL = cn(T12, "font-medium");
const HELP = cn(T11, "text-muted-foreground");
const FIELD = "h-[calc(var(--aw-px)*38)]";

/** Section title with a line to the right edge (the Invite sheet's look). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className={cn("flex items-center gap-3 font-semibold", T13)}>
        <span className="shrink-0">{title}</span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </h3>
      {children}
    </section>
  );
}

/** Label (+ "Optional"), the control, then the error in red or the help line. */
function Field({ id, label, optional, help, error, children, className }: { id: string; label?: string; optional?: boolean; help?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      {label && (
        <Label htmlFor={id} className={LABEL}>
          {label}
          {optional && <span className="ml-1.5 text-[calc(var(--aw-px)*11)] font-normal text-muted-foreground">Optional</span>}
        </Label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs text-destructive">
          <IconDanger className="mt-0.5 size-3 shrink-0" />
          {error}
        </p>
      ) : (
        help && (
          <p id={`${id}-help`} className={HELP}>
            {help}
          </p>
        )
      )}
    </div>
  );
}

/** Title + one line, the switch on the right. */
function SwitchRow({ title, help, checked, onChange, disabled, boxed }: { title: string; help: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; boxed?: boolean }) {
  return (
    <div className={cn("flex items-center gap-4", boxed && "rounded-(--radius) border px-3.5 py-3")}>
      <div className="min-w-0 flex-1">
        <p className={cn(T13, "font-medium")}>{title}</p>
        <p className={HELP}>{help}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={title} />
    </div>
  );
}

/** A box with a fixed sign (€ or %) inside, before or after the number. */
function NumberBox({ id, value, onChange, sign, after, placeholder, invalid, describedBy, disabled, decimals = true }: { id: string; value: string; onChange: (v: string) => void; sign?: string; after?: boolean; placeholder?: string; invalid?: boolean; describedBy?: string; disabled?: boolean; decimals?: boolean }) {
  return (
    <span
      className={cn(
        "flex w-full items-center gap-1.5 rounded-(--radius-control) border bg-transparent px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        FIELD,
        invalid && "border-destructive ring-3 ring-destructive/20 dark:ring-destructive/40"
      )}
    >
      {sign && !after && <span className="text-sm text-muted-foreground">{sign}</span>}
      <input
        id={id}
        inputMode={decimals ? "decimal" : "numeric"}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(decimals ? /[^\d.,]/g : /\D/g, "").slice(0, 9))}
        className="h-full min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none placeholder:text-muted-foreground"
      />
      {sign && after && <span className="text-sm text-muted-foreground">{sign}</span>}
    </span>
  );
}

/** Chosen products / categories: chips in the box (× each), a click opens the list with a search. */
function Picker({ id, noun, options, values, onChange, invalid, describedBy, disabled }: { id: string; noun: [string, string]; options: PromoNamed[] | null; values: string[]; onChange: (v: string[]) => void; invalid?: boolean; describedBy?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const nameOf = (v: string) => options?.find((o) => o.id === v)?.name ?? v;
  return (
    <div
      className={cn(
        "relative flex min-h-[calc(var(--aw-px)*38)] w-full flex-wrap items-center gap-1.5 rounded-(--radius-control) border bg-transparent py-1.5 pr-9 pl-1.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        invalid && "border-destructive ring-3 ring-destructive/20 dark:ring-destructive/40"
      )}
    >
      {values.map((v) => (
        <span key={v} className={cn("inline-flex h-6 max-w-[calc(var(--aw-px)*220)] items-center gap-1 rounded-md border bg-muted pr-0.5 pl-2", T12)}>
          <span className="truncate" title={nameOf(v)}>
            {nameOf(v)}
          </span>
          <Tip label={`Remove ${nameOf(v)}`}>
            <button type="button" disabled={disabled} aria-label={`Remove ${nameOf(v)}`} onClick={() => onChange(values.filter((x) => x !== v))} className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <IconRemove className="size-3" />
            </button>
          </Tip>
        </span>
      ))}
      <ToolbarPopover
        label={`Choose ${noun[1]}`}
        open={open}
        onOpenChange={setOpen}
        className="w-[calc(var(--aw-px)*320)]"
        trigger={
          <button
            id={id}
            type="button"
            disabled={disabled || !options}
            aria-describedby={describedBy}
            className={cn("h-6 min-w-[calc(var(--aw-px)*120)] flex-1 rounded-sm px-1.5 text-left text-sm text-muted-foreground outline-none after:absolute after:inset-0 after:content-['']", values.length && "text-[calc(var(--aw-px)*12.5)]")}
          >
            {!options ? "Loading…" : values.length ? `Add ${noun[1]}…` : `Search ${noun[1]}…`}
            <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          </button>
        }
      >
        <CheckList options={(options ?? []).map((o) => ({ value: o.id, label: o.name }))} values={values} onChange={onChange} placeholder={`Search ${noun[1]}`} />
      </ToolbarPopover>
    </div>
  );
}

type Form = {
  code: string;
  type: PromoType;
  value: string;
  appliesTo: PromoAppliesTo;
  productIds: string[];
  categoryIds: string[];
  transfers: boolean;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: string;
  minTotal: string;
  oncePerEmail: boolean;
  active: boolean;
};
type Errors = Partial<Record<PromoField, string>>;

const numText = (n: number | null) => (n == null ? "" : String(n));
const toNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

function formOf(p: PromoCode | null, copy: boolean): Form {
  if (!p) return { code: "", type: "percent", value: "10", appliesTo: "all", productIds: [], categoryIds: [], transfers: true, validFrom: null, validUntil: null, maxUses: "", minTotal: "", oncePerEmail: true, active: true };
  return {
    code: copy ? cleanCode(`${p.code.slice(0, 17)}-2`) : p.code,
    type: p.type,
    value: numText(p.value),
    appliesTo: p.appliesTo,
    productIds: p.products.map((x) => x.id),
    categoryIds: p.categories.map((x) => x.id),
    transfers: p.transfers,
    validFrom: p.validFrom,
    validUntil: p.validUntil,
    maxUses: numText(p.maxUses),
    minTotal: numText(p.minTotal),
    oncePerEmail: p.oncePerEmail,
    active: p.active,
  };
}

/** The checks the server makes too (validate on click, never a greyed Save). */
function check(f: Form): Errors {
  const e: Errors = {};
  const v = toNum(f.value);
  if (!CODE_RE.test(f.code)) e.code = f.code ? "Use 4 to 20 letters, numbers or -." : "Enter a code, like SUMMER10.";
  if (f.type === "percent" && !(v != null && v >= 1 && v <= 100)) e.value = "Enter a percent from 1 to 100.";
  if (f.type === "fixed" && !(v != null && v >= 1 && v <= MAX_AMOUNT)) e.value = `Enter an amount from €1 to €${MAX_AMOUNT}.`;
  if (f.appliesTo === "products" && !f.productIds.length) e.productIds = "Choose at least one product.";
  if (f.appliesTo === "none" && !f.transfers) e.transfers = "Turn on the transfer form, or choose products.";
  if (f.appliesTo === "categories" && !f.categoryIds.length) e.categoryIds = "Choose at least one category.";
  if (f.validFrom && f.validUntil && f.validUntil < f.validFrom) e.validUntil = "The end is before the start.";
  const max = toNum(f.maxUses);
  if (max != null && !(Number.isInteger(max) && max >= 1)) e.maxUses = "Enter 1 or more, or leave it empty.";
  const min = toNum(f.minTotal);
  if (min != null && !(min > 0)) e.minTotal = "Enter more than €0, or leave it empty.";
  return e;
}

// "Transfers only" = appliesTo "none" with transfers on (FINAL API).
const APPLIES: { k: PromoAppliesTo; t: string; s: string }[] = [
  { k: "all", t: "All products", s: "Every tour and trip on the booking forms." },
  { k: "products", t: "Chosen products", s: "Only the products you pick." },
  { k: "categories", t: "Chosen categories", s: "Every product in these categories." },
  { k: "none", t: "Transfers only", s: "Only on transfer.atlaswings.ma, not on the booking forms." },
];

/**
 * New / edit promo code (design/batch-17 b04–b06, t02–t03): a right sheet (bottom on phones) with
 * Code · Discount (+ the live "On the form" line with the code being typed) · Applies to · When ·
 * Limits · Active. Errors under each field and "Fix the N fields in red." on top.
 */
export function PromoSheet({
  open,
  onOpenChange,
  edit,
  copyOf,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The code to edit (null = new). */
  edit: PromoCode | null;
  /** Duplicate: a new code filled from this one. */
  copyOf?: PromoCode | null;
  onSaved: (p: PromoCode, created: boolean) => void;
}) {
  const phone = useIsMobile();
  const [f, setF] = useState<Form>(() => formOf(edit ?? copyOf ?? null, !edit && Boolean(copyOf)));
  const [errors, setErrors] = useState<Errors>({});
  const [other, setOther] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [choices, setChoices] = useState<{ products: PromoNamed[]; categories: PromoNamed[] } | null>(null);
  useEffect(() => {
    let live = true;
    promoApi.choices().then(
      (c) => live && setChoices(c),
      () => live && setChoices({ products: [], categories: [] })
    );
    return () => {
      live = false;
    };
  }, []);
  // The chosen ones the lists don't have (e.g. an inactive product) keep their saved names.
  const products = choices ? [...choices.products, ...(edit?.products ?? copyOf?.products ?? []).filter((p) => !choices.products.some((x) => x.id === p.id))] : null;
  const categories = choices ? [...choices.categories, ...(edit?.categories ?? copyOf?.categories ?? []).filter((c) => !choices.categories.some((x) => x.id === c.id))] : null;

  const set = (patch: Partial<Form>) => {
    setF((x) => ({ ...x, ...patch }));
    // A changed field loses its error (the others stay until the next Save).
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as keyof Errors];
      if ("validFrom" in patch) delete next.validUntil;
      if ("type" in patch) delete next.value;
      if ("appliesTo" in patch) {
        delete next.productIds;
        delete next.categoryIds;
      }
      return next;
    });
  };
  const bad = Object.keys(errors).length;
  const value = toNum(f.value);
  const preview = value != null && value > 0 ? discountText({ type: f.type, value }) : f.type === "percent" ? "−…%" : "−€…";
  const edited = edit ? `Used ${edit.uses} ${edit.uses === 1 ? "time" : "times"}. Changes count for the next bookings only.` : "Money off on the booking forms.";

  const save = async () => {
    if (pending) return;
    const e = check(f);
    setErrors(e);
    setOther(null);
    if (Object.keys(e).length) return;
    const body: PromoInput = {
      code: f.code,
      type: f.type,
      value: Math.round((value ?? 0) * 100) / 100,
      appliesTo: f.appliesTo,
      productIds: f.appliesTo === "products" ? f.productIds : [],
      categoryIds: f.appliesTo === "categories" ? f.categoryIds : [],
      transfers: f.transfers,
      validFrom: f.validFrom,
      validUntil: f.validUntil,
      maxUses: toNum(f.maxUses),
      minTotal: toNum(f.minTotal),
      oncePerEmail: f.oncePerEmail,
      active: f.active,
    };
    setPending(true);
    try {
      const saved = edit ? await promoApi.update(edit.id, body) : await promoApi.create(body);
      onSaved(saved, !edit);
      onOpenChange(false);
    } catch (err) {
      const { fields, other: o } = promoErrors(err, f.code);
      setErrors(fields);
      setOther(o);
    } finally {
      setPending(false);
    }
  };

  // Generate: a free code from the server (not saved until Create).
  const [making, setMaking] = useState(false);
  const generate = async () => {
    if (making) return;
    setMaking(true);
    try {
      set({ code: cleanCode(await promoApi.generate()) });
    } catch {
      setOther("Could not make a code. Try again, or type one.");
    } finally {
      setMaking(false);
    }
  };
  const desc = (id: string, key: keyof Errors) => (errors[key] ? `${id}-error` : `${id}-help`);
  const activeHelp = f.active ? (f.validFrom && f.validFrom > new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date()) ? `On: it works from ${promoDay(f.validFrom)}.` : f.validUntil ? `On: customers can use it now (until ${promoDay(f.validUntil)}).` : edit ? "On: customers can use it now." : "On: it works from the start date.") : "Off: customers can't use it. Turn it on any time.";

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        closeDisabled={pending}
        className={cn("gap-0 p-0 motion-reduce:transition-none [:root[data-reduce-motion=true]_&]:transition-none", phone ? "data-[side=bottom]:h-[92svh] rounded-t-[calc(var(--radius)*1.8)]" : SIDE_SHEET_WIDTH)}
      >
        {phone && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
        <div className="flex shrink-0 items-start gap-3 pt-5 pr-12 pb-4 pl-6">
          {bulk(Isx.TicketDiscount, "size-7 shrink-0 text-muted-foreground")}
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate text-base font-semibold">{edit ? `Edit ${edit.code}` : "New promo code"}</SheetTitle>
            <SheetDescription className={cn("mt-0.5", T12)}>{edited}</SheetDescription>
          </div>
        </div>

        <form
          noValidate
          aria-busy={pending}
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pt-1 pb-6">
            {(bad > 0 || other) && (
              <p role="alert" className={cn("flex items-start gap-2 rounded-(--radius) border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-destructive", T12)}>
                <IconDanger className="mt-px size-3.5 shrink-0" />
                {bad > 0 ? `Fix the ${bad === 1 ? "field" : `${bad} fields`} in red.` : other}
                {bad > 0 && other ? ` ${other}` : ""}
              </p>
            )}

            <Section title="Code">
              <Field id="pc-code" label="Code" error={errors.code} help="Letters, numbers and -, 4 to 20. Customers type it on the form (any case).">
                <div className="flex gap-2">
                  <Input
                    id="pc-code"
                    value={f.code}
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="characters"
                    autoFocus={!edit}
                    readOnly={pending}
                    placeholder="e.g. SUMMER10"
                    maxLength={20}
                    aria-invalid={Boolean(errors.code) || undefined}
                    aria-describedby={desc("pc-code", "code")}
                    onChange={(e) => set({ code: cleanCode(e.target.value) })}
                    className={cn(FIELD, "font-mono font-semibold tracking-[0.05em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal")}
                  />
                  <Button type="button" variant="outline" className={FIELD} disabled={pending || making} onClick={() => void generate()}>
                    {bulk(Isx.MagicStar, "size-4")}
                    Generate
                  </Button>
                </div>
              </Field>
            </Section>

            <Section title="Discount">
              <div className="flex items-start gap-2.5">
                <div role="radiogroup" aria-label="Discount type" className={cn("inline-flex shrink-0 rounded-(--radius-control) border bg-muted/50 p-0.5", FIELD)}>
                  {(
                    [
                      ["percent", "Percent"],
                      ["fixed", "Fixed €"],
                    ] as const
                  ).map(([k, t]) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={f.type === k}
                      disabled={pending}
                      onClick={() => set({ type: k })}
                      className={cn("rounded-[max(0px,calc(var(--radius-control)-calc(var(--aw-px)*3)))] px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring", T12, f.type === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <Field id="pc-value" error={errors.value} className="flex-1">
                  <NumberBox
                    id="pc-value"
                    value={f.value}
                    onChange={(v) => set({ value: v })}
                    sign={f.type === "percent" ? "%" : "€"}
                    after={f.type === "percent"}
                    placeholder="0"
                    invalid={Boolean(errors.value)}
                    describedBy={errors.value ? "pc-value-error" : undefined}
                    disabled={pending}
                  />
                </Field>
              </div>
              {/* The line customers see on the form, with the code as it is typed. */}
              <p className={cn("flex flex-wrap items-center gap-2 text-muted-foreground", T12)} aria-live="polite">
                {bulk(Isx.Eye, "size-3.5")}
                On the form:
                <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  {bulk(Isx.TicketDiscount, "size-3.5 shrink-0")}
                  Promo <b className="truncate font-mono tracking-[0.03em]">{f.code || "YOURCODE"}</b>
                  <span className="font-medium">{preview}</span>
                </span>
              </p>
            </Section>

            <Section title="Applies to">
              <div role="radiogroup" aria-label="Applies to" className="overflow-hidden rounded-(--radius) border">
                {APPLIES.map(({ k, t, s }) => (
                  <label key={k} className={cn("flex cursor-pointer items-center gap-3 border-t px-3.5 py-2.5 first:border-t-0 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-focus-visible:ring-inset", f.appliesTo === k && "bg-muted")}>
                    <input type="radio" name="pc-applies" checked={f.appliesTo === k} disabled={pending} onChange={() => set(k === "none" ? { appliesTo: k, transfers: true } : { appliesTo: k })} className="size-4 shrink-0 accent-primary" />
                    <span className="min-w-0">
                      <span className={cn("block font-medium", T13)}>{t}</span>
                      <span className={cn("block", HELP)}>{s}</span>
                    </span>
                  </label>
                ))}
              </div>
              {f.appliesTo === "products" && (
                <Field id="pc-products" label="Products" error={errors.productIds}>
                  <Picker id="pc-products" noun={["product", "products"]} options={products} values={f.productIds} onChange={(productIds) => set({ productIds })} invalid={Boolean(errors.productIds)} describedBy={errors.productIds ? "pc-products-error" : undefined} disabled={pending} />
                </Field>
              )}
              {f.appliesTo === "categories" && (
                <Field id="pc-categories" label="Categories" error={errors.categoryIds}>
                  <Picker id="pc-categories" noun={["category", "categories"]} options={categories} values={f.categoryIds} onChange={(categoryIds) => set({ categoryIds })} invalid={Boolean(errors.categoryIds)} describedBy={errors.categoryIds ? "pc-categories-error" : undefined} disabled={pending} />
                </Field>
              )}
              {f.appliesTo === "none" ? (
                errors.transfers && (
                  <p className="flex items-start gap-1 text-xs text-destructive">
                    <IconDanger className="mt-0.5 size-3 shrink-0" />
                    {errors.transfers}
                  </p>
                )
              ) : (
                <SwitchRow title="Transfers too" help="The code also works on transfer.atlaswings.ma." checked={f.transfers} onChange={(transfers) => set({ transfers })} disabled={pending} />
              )}
            </Section>

            <Section title="When">
              <div className={cn("grid items-start gap-3", phone ? "grid-cols-1" : "grid-cols-2")}>
                <Field id="pc-from" label="Valid from" optional error={errors.validFrom} help="Empty: from now.">
                  <DateField id="pc-from" value={f.validFrom} onChange={(validFrom) => set({ validFrom })} invalid={Boolean(errors.validFrom)} describedBy={desc("pc-from", "validFrom")} disabled={pending} />
                </Field>
                <Field id="pc-until" label="Valid until" optional error={errors.validUntil} help="Empty: no end. Ends at 23:59, Morocco time.">
                  <DateField id="pc-until" value={f.validUntil} onChange={(validUntil) => set({ validUntil })} invalid={Boolean(errors.validUntil)} describedBy={desc("pc-until", "validUntil")} disabled={pending} />
                </Field>
              </div>
            </Section>

            <Section title="Limits">
              <div className={cn("grid items-start gap-3", phone ? "grid-cols-1" : "grid-cols-2")}>
                <Field id="pc-max" label="Max uses in total" optional error={errors.maxUses} help="Empty: no limit.">
                  <NumberBox id="pc-max" value={f.maxUses} onChange={(maxUses) => set({ maxUses })} placeholder="e.g. 100" decimals={false} invalid={Boolean(errors.maxUses)} describedBy={desc("pc-max", "maxUses")} disabled={pending} />
                </Field>
                <Field id="pc-min" label="Minimum order total" optional error={errors.minTotal} help="Before the discount.">
                  <NumberBox id="pc-min" value={f.minTotal} onChange={(minTotal) => set({ minTotal })} sign="€" placeholder="e.g. 50" invalid={Boolean(errors.minTotal)} describedBy={desc("pc-min", "minTotal")} disabled={pending} />
                </Field>
              </div>
              <SwitchRow title="One use per customer email" help="The same email cannot use it twice." checked={f.oncePerEmail} onChange={(oncePerEmail) => set({ oncePerEmail })} disabled={pending} />
            </Section>

            <SwitchRow boxed title="Active" help={activeHelp} checked={f.active} onChange={(active) => set({ active })} disabled={pending} />
          </div>

          <div className={cn("flex shrink-0 gap-2 border-t bg-popover px-6 py-3.5", phone ? "flex-col-reverse pb-[max(1rem,env(safe-area-inset-bottom))]" : "justify-end")}>
            <SheetClose render={<Button type="button" variant="outline" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} />} disabled={pending}>
              Cancel
            </SheetClose>
            <Button type="submit" disabled={pending} size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")}>
              {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
              {edit ? (pending ? "Saving…" : "Save changes") : pending ? "Creating…" : "Create promo code"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
