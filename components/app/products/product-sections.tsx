"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DESCRIPTION_MAX, IMAGES_MAX, OVERVIEW_MAX, slugify, type CategoryOption, type ExtraType, type Payment, type PeopleTypeDef, type ProductOptions } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconCloseSquare, IconCross, IconInfoCircle, IconLock, IconPlus, IconStar, IconTick, IconTickSquare, IconTrash } from "./icons";
import { LabelChipRow, ProductLabelsField } from "./labels";
import { ImageGallery, fileItems, type GalleryUpload } from "./image-gallery";
import { SlugField } from "./product-slug";
import { CategoryPicker } from "./parts";
import { AREA, CHANGED, Card, Err, Field, ListEditor, MoneyBox, NOTE, NumberBox, type SectionProps } from "./product-fields";
import { newKey, type ExtraRow, type PeopleCell } from "./product-model";

// The product page's sections (design/products/v2). Options and prices: product-options.tsx.

// ---------------- Info ----------------

/**
 * Info and images: one section (owner). Desktop and medium: the fields on the left (2/3),
 * the images on the right (1/3) at the same height. Phones: the fields, then the images.
 */
export function InfoSection({ draft, set, issues, changed, roots, bad, images, productId = null, savedSlug = null }: SectionProps & { roots: CategoryOption[] | null; bad: number; images: ReactNode; productId?: string | null; savedSlug?: string | null }) {
  return (
    <Card id="info" title="Info and images" bad={bad} error={issues["section:info"]}>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch gap-6 max-md:grid-cols-1 max-md:gap-5">
      <div className="flex min-w-0 flex-col gap-4">
      <Field id="p-name" label="Name" error={issues.name}>
        <Input
          id="p-name"
          value={draft.name}
          maxLength={160}
          placeholder="e.g. Ourika valley day trip"
          onChange={(e) => {
            set("name", e.target.value);
            // A new product's URL follows the name until it is edited by hand.
            if (!draft.slugTouched) set("slug", slugify(e.target.value));
          }}
          aria-invalid={issues.name ? true : undefined}
          aria-describedby={issues.name ? "p-name-error" : undefined}
          className={cn(changed.has("name") && !issues.name && CHANGED)}
        />
      </Field>
      <SlugField draft={draft} set={set} issues={issues} changed={changed} productId={productId} savedSlug={savedSlug} />
      {/* Owner: one row, a 3-column grid: Category spans 2, Labels 1 (stacked on phones). */}
      <div className="grid grid-cols-3 items-start gap-4 max-md:grid-cols-1">
      <Field id="p-category" label="Category" help="One category, at any level." error={issues.category} className="col-span-2 max-md:col-span-1">
        {roots ? (
          <CategoryPicker
            id="p-category"
            roots={roots}
            value={draft.categoryId}
            onChange={(v) => set("categoryId", v)}
            invalid={Boolean(issues.category)}
            describedBy={issues.category ? "p-category-error" : "p-category-help"}
            changed={changed.has("category") && !issues.category}
          />
        ) : (
          <Bone w="100%" h={32} r={8} />
        )}
      </Field>
      <div className="min-w-0">
        <ProductLabelsField draft={draft} set={set} issues={issues} changed={changed} />
      </div>
      </div>
      {/* The chosen labels: their own row under Category | Labels (none = no row). */}
      <LabelChipRow draft={draft} set={set} changed={changed} />
      <Field id="p-overview" label="Overview" help={`Shown at the top of the form. ${OVERVIEW_MAX} characters max.`} error={issues.overview}>
        <span className="relative block">
          <textarea
            id="p-overview"
            rows={2}
            value={draft.overview}
            maxLength={OVERVIEW_MAX + 40}
            placeholder="One or two lines about the trip, e.g. A day in the Atlas Mountains with lunch in a Berber village."
            onChange={(e) => set("overview", e.target.value.replace(/\n/g, " "))}
            aria-invalid={issues.overview ? true : undefined}
            className={cn(AREA, "resize-none pr-16 max-md:min-h-28", changed.has("overview") && !issues.overview && CHANGED)}
          />
          <span className={cn("absolute right-2.5 bottom-2 text-[calc(var(--aw-px)*11)] tabular-nums", draft.overview.trim().length > OVERVIEW_MAX ? "text-destructive" : "text-muted-foreground")}>
            {draft.overview.trim().length}/{OVERVIEW_MAX}
          </span>
        </span>
      </Field>
      <Field id="p-description" label="Description" optional error={issues.description}>
        <textarea
          id="p-description"
          rows={5}
          value={draft.description}
          maxLength={DESCRIPTION_MAX + 100}
          placeholder="Full details: the program, the stops, what the client will see and do."
          onChange={(e) => set("description", e.target.value)}
          aria-invalid={issues.description ? true : undefined}
          className={cn(AREA, "min-h-28 resize-y", changed.has("description") && CHANGED)}
        />
      </Field>
      </div>
      {images}
      </div>
    </Card>
  );
}

// ---------------- Images ----------------

/** The product's images: the shared gallery (cover card, the others, "+ Add"). */
export function ImagesPart({ draft, set, upload, changed, canUpload }: SectionProps & { upload: GalleryUpload; canUpload: boolean }) {
  return <ImageGallery list={draft.images} setList={(next) => set("images", next)} upload={upload} canUpload={canUpload} changed={changed.has("images")} max={IMAGES_MAX} />;
}
export { fileItems };

// ---------------- Highlights ----------------

export function HighlightsSection({ draft, set, issues, changed }: SectionProps) {
  return (
    <Card id="highlights" title="Highlights" sub="3 to 6 short lines. The form shows them as a list near the top." error={issues["section:highlights"]}>
      <ListEditor
        label="Highlights"
        items={draft.highlights}
        onChange={(v) => set("highlights", v)}
        placeholder="Add a highlight"
        icon={<IconStar className="size-4 text-amber-500" />}
        changed={changed.has("highlights")}
      />
    </Card>
  );
}

// ---------------- Included / Not included (every option) ----------------

export function IncludedSections({ draft, set, changed, issues }: SectionProps) {
  return (
    <div id="sec-included" data-section="included" className="grid scroll-mt-(--sec-offset) grid-cols-2 gap-x-8 gap-y-(--aw-section-gap) max-lg:grid-cols-1">
      <Card title="Included" icon={IconTickSquare} sub="For every option. Each option can add its own.">
        <ListEditor
          label="Included"
          items={draft.included}
          onChange={(v) => set("included", v)}
          placeholder="Add an item, e.g. Bottled water"
          icon={<IconTick className="size-4 text-emerald-600 dark:text-emerald-400" />}
          changed={changed.has("included")}
        />
      </Card>
      <Card title="Not included" icon={IconCloseSquare} sub="For every option. Each option can add its own." error={issues["section:included"]}>
        <ListEditor
          label="Not included"
          items={draft.notIncluded}
          onChange={(v) => set("notIncluded", v)}
          placeholder="Add an item, e.g. Camel ride"
          icon={<IconCross className="size-4 text-destructive" />}
          changed={changed.has("notIncluded")}
        />
      </Card>
    </div>
  );
}

// ---------------- Trust signals (predefined, ON / OFF) ----------------

/** The owner's predefined badges: each one on or off (the art director's final look comes later). */
export function TrustSection({ draft, set, changed, issues, defs }: SectionProps & { defs: ProductOptions["trustSignals"] }) {
  return (
    <Card id="trust" title="Trust signals" sub="Short badges near the price. Turn on the ones that are true for this product." error={issues["section:trust"]}>
      {/* Owner: one tile per signal: the switch, the bold label, its description (one line, … + tooltip). */}
      <ul className={cn("grid grid-cols-2 gap-2.5 max-md:grid-cols-1", changed.has("trust") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {defs.map((t) => {
          const on = draft.trust.includes(t.code);
          const toggle = (v: boolean) => set("trust", (l) => (v ? defs.map((d) => d.code).filter((c) => c === t.code || l.includes(c)) : l.filter((c) => c !== t.code)));
          return (
            <li key={t.code}>
              <label className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-[calc(var(--radius)*1.1)] border px-3 py-2.5 transition-colors", on ? "border-emerald-500/40 bg-emerald-500/5" : "hover:bg-muted/40")}>
                <Switch checked={on} aria-label={`Show “${t.label}”`} onCheckedChange={toggle} />
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className={cn("flex min-w-0 items-center gap-1.5 text-sm font-semibold", !on && "text-foreground/80")}>
                    <span className="truncate">{t.label}</span>
                    {on && <IconTick className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                  </span>
                  {t.description && <Truncate text={t.description} className="mt-0.5 text-xs text-muted-foreground" />}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** A block inside a section (People types inside Options and prices): the title row, then the content. */
function SubBlock({ title, sub, bad, error, children }: { id?: string; title: string; sub?: string; bad?: number; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[calc(var(--radius)*1.1)] border bg-muted/20 p-4 max-md:p-3">
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {title}
          {bad ? (
            <span className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">
              <IconDanger className="size-3.5" />
              {bad} to fix
            </span>
          ) : null}
        </span>
        {sub && <p className={NOTE}>{sub}</p>}
      </div>
      {children}
      {error && <Err text={error} />}
    </div>
  );
}

// ---------------- People types (predefined, ON / OFF) ----------------

/**
 * The server's types (Adult, Child, Infant…), each on or off for this product. Ages and
 * min / max per booking only when on. Prices per type live in each option.
 */
export function PeopleSection({ draft, set, issues, changed, bad, defs, infantsCount, embedded = false }: SectionProps & { bad: number; defs: PeopleTypeDef[]; infantsCount: boolean | null; embedded?: boolean }) {
  // Owner: People types is a block at the top of Options and prices (no section of its own).
  const Box = embedded ? SubBlock : Card;
  const edit = (code: string, change: Partial<PeopleCell>) => set("people", (p) => ({ ...p, [code]: { ...p[code], ...change } }));
  const GRID = "grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*120)_calc(var(--aw-px)*120)_calc(var(--aw-px)*90)_calc(var(--aw-px)*90)] gap-2";
  return (
    <Box id="people" title="People types" sub="Turn on the types this product takes. Min and max are per booking." bad={bad} error={issues["section:people"]}>
      <div className={cn("flex flex-col gap-2", changed.has("people") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden")}>
          <span>Type</span>
          <span>From age</span>
          <span>To age</span>
          <span>Min</span>
          <span>Max</span>
        </div>
        {defs.map((t) => {
          const v = draft.people[t.code];
          if (!v) return null;
          const e = (f: string) => issues[`people:${t.code}:${f}`];
          const digits = (s: string) => s.replace(/\D/g, "").slice(0, 3);
          return (
            <div key={t.code} className={cn(GRID, "items-start max-md:grid-cols-2 max-md:rounded-lg max-md:border max-md:p-2.5", !v.enabled && "max-md:pb-2.5")}>
              <label className="flex h-8 items-center gap-2.5 text-[calc(var(--aw-px)*13)] font-medium max-md:col-span-2 max-md:h-11">
                <Switch checked={v.enabled} onCheckedChange={(on) => edit(t.code, { enabled: on })} aria-label={`Offer ${t.label}`} />
                <span className={cn(!v.enabled && "text-muted-foreground")}>{t.label}</span>
                {t.infant && <span className="text-[calc(var(--aw-px)*11)] font-normal text-muted-foreground">· infants</span>}
              </label>
              {v.enabled ? (
                <>
                  <span>
                    <NumberBox value={v.minAge} unit="years" label={`${t.label} from age`} onChange={(x) => edit(t.code, { minAge: digits(x) })} invalid={Boolean(e("minAge"))} />
                    {e("minAge") && <Err text={e("minAge")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.maxAge} unit="years" label={`${t.label} to age`} onChange={(x) => edit(t.code, { maxAge: digits(x) })} invalid={Boolean(e("maxAge"))} />
                    {e("maxAge") && <Err text={e("maxAge")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.minCount} label={`${t.label} min per booking`} placeholder="0" onChange={(x) => edit(t.code, { minCount: digits(x) })} invalid={Boolean(e("minCount"))} />
                    {e("minCount") && <Err text={e("minCount")!} />}
                  </span>
                  <span>
                    <NumberBox value={v.maxCount} label={`${t.label} max per booking`} placeholder="No limit" onChange={(x) => edit(t.code, { maxCount: digits(x) })} invalid={Boolean(e("maxCount"))} />
                    {e("maxCount") && <Err text={e("maxCount")!} />}
                  </span>
                </>
              ) : (
                <span className="col-span-4 flex h-8 items-center text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:col-span-2 max-md:h-auto">Not offered</span>
              )}
            </div>
          );
        })}
        <p className={cn(NOTE, "flex items-center gap-1.5 pt-1")}>
          <IconInfoCircle className="size-3.5 shrink-0" />
          <span>
            Prices for each type are set in every option. Empty max = no limit.
            {infantsCount !== null && (
              <>
                {" "}
                Infants count toward the seats: <b className="font-medium text-foreground">{infantsCount ? "On" : "Off"}</b> (
                <Link href="/configuration/form-settings" className="font-medium text-foreground underline-offset-2 hover:underline">
                  Form settings
                </Link>
                ).
              </>
            )}
          </span>
        </p>
      </div>
    </Box>
  );
}

// ---------------- Cancellation and pickup (with what the form shows) ----------------

function Preview({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[calc(var(--radius)*0.9)] bg-muted/60 px-3.5 py-3 text-[calc(var(--aw-px)*12.5)]">
      <p className="mb-1.5 text-muted-foreground">The form shows</p>
      {children}
    </div>
  );
}

/** Cancellation (owner: its own section; pickup moved into each option). */
export function CancelSection({ draft, set, issues, changed, hours }: SectionProps & { hours: number[] }) {
  return (
    <Card id="cancel" title="Cancellation" error={issues["section:cancel"]}>
      <div className={cn("grid grid-cols-2 gap-5 max-md:grid-cols-1", changed.has("cancel") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center gap-2.5 text-[calc(var(--aw-px)*13)] font-semibold">
            <Switch checked={draft.cancelOn} onCheckedChange={(on) => set("cancelOn", on)} aria-label="Free cancellation" />
            Free cancellation
          </label>
          {draft.cancelOn && (
            <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*13)]">
              Cancel for free up to
              <OptionSelect value={draft.cancelHours} onChange={(v) => set("cancelHours", v)} options={hours.map((h) => ({ value: String(h), label: String(h) }))} label="Hours before the start" className="w-20" />
              hours before the start.
            </span>
          )}
          <p className={NOTE}>When off, the form shows “No free cancellation”.</p>
        </div>
        <Preview>
          {draft.cancelOn ? (
            <span className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <IconTick className="size-4" />
              Free cancellation up to {draft.cancelHours} hours before
            </span>
          ) : (
            <span className="font-medium">No free cancellation</span>
          )}
        </Preview>
      </div>
    </Card>
  );
}

// ---------------- Deposit (coming soon) ----------------

function Segment({ options, on }: { options: string[]; on: number }) {
  return (
    <span className="inline-flex rounded-lg border bg-muted/50 p-0.5 opacity-60" aria-disabled>
      {options.map((o, i) => (
        <span key={o} className={cn("rounded-md px-3 py-1.5 text-[calc(var(--aw-px)*12.5)]", i === on ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
          {o}
        </span>
      ))}
    </span>
  );
}

/** Owner: No / Amount / Percent (payment.depositType none / fixed / percent). Still Coming soon: shown, not editable. */
const DEPOSIT_TYPES: { value: Payment["depositType"]; label: string }[] = [
  { value: "none", label: "No" },
  { value: "fixed", label: "Amount" },
  { value: "percent", label: "Percent" },
];
export function DepositSection({ error, payment }: { error?: string; payment?: Payment | null }) {
  // The stored choice (passed back unchanged on save); nothing stored yet: the sample (Amount, €20).
  const p: Payment = payment ?? { depositType: "fixed", depositValue: 20, allowFullPayment: true };
  const on = Math.max(0, DEPOSIT_TYPES.findIndex((t) => t.value === p.depositType));
  const value = p.depositValue == null ? "" : String(p.depositValue);
  return (
    <Card id="deposit" title="Deposit" soon sub="Online payment comes later. Today the customer pays the driver." error={error}>
      <div className="flex flex-col gap-4" aria-disabled>
        {/* Owner: the tabs sized to their content; the value on the next row, once Amount or Percent is chosen. */}
        <Field label="Deposit">
          <span className="flex">
            <Segment options={DEPOSIT_TYPES.map((t) => t.label)} on={on} />
          </span>
        </Field>
        {p.depositType === "fixed" && (
          <Field label="Amount" className="w-[calc(var(--aw-px)*200)] max-md:w-full">
            <MoneyBox value={value} onChange={() => {}} disabled label="Deposit amount" />
          </Field>
        )}
        {p.depositType === "percent" && (
          <Field label="Percent" help="1 to 100." className="w-[calc(var(--aw-px)*200)] max-md:w-full">
            <NumberBox value={value} unit="%" onChange={() => {}} disabled label="Deposit percent" />
          </Field>
        )}
        {p.depositType !== "none" && (
          <label className="flex items-center gap-2 text-[calc(var(--aw-px)*13)] text-muted-foreground opacity-70">
            <Switch checked={p.allowFullPayment} disabled aria-label="Allow full payment" />
            Allow full payment (the customer can pay the full price now)
          </label>
        )}
      </div>
    </Card>
  );
}

// ---------------- Extras ----------------

const TYPES = [
  { value: "other", label: "Other" },
  { value: "guide", label: "Guide" },
  { value: "meal", label: "Meal" },
];
const PRICING = [
  { value: "perPerson", label: "Per person" },
  { value: "perGroup", label: "Per group" },
];

export function ExtrasSection({ draft, set, issues, changed, bad }: SectionProps & { bad: number }) {
  const edit = (key: string, change: Partial<ExtraRow>) => set("extras", (list) => list.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const GRID = "grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*112)_calc(var(--aw-px)*130)_minmax(0,1.2fr)_calc(var(--aw-px)*36)] gap-2";
  return (
    <Card id="extras" title="Perks (Optional)" sub="Things the customer can add on the form, like a camel ride. The total includes them." bad={bad} error={issues["section:extras"]}>
      <div className={cn("flex flex-col gap-2", changed.has("extras") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {draft.extras.length > 0 && (
          <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden")}>
            <span>Perk</span>
            <span>Type</span>
            <span>Pricing</span>
            <span>Price</span>
            <span />
          </div>
        )}
        {draft.extras.map((x) => {
          const guide = x.type === "guide";
          const e = (f: string) => issues[`extra:${x.key}:${f}`];
          return (
            <div key={x.key} className={cn(GRID, "items-start border-b pb-2 last:border-b-0 max-md:grid-cols-2 max-md:rounded-lg max-md:border max-md:p-2.5")}>
              <span className="max-md:col-span-2">
                <Input value={x.name} maxLength={60} placeholder="e.g. Camel ride" aria-label="Perk name" onChange={(ev) => edit(x.key, { name: ev.target.value })} aria-invalid={e("name") ? true : undefined} />
                {e("name") && <Err text={e("name")!} />}
              </span>
              {/* The guide is its own block in each option now (owner): "Guide" stays only on an older extra. */}
              <OptionSelect value={x.type} onChange={(v) => edit(x.key, { type: v as ExtraType, ...(v === "guide" ? { pricing: "perGroup" as const } : {}) })} options={guide ? TYPES : TYPES.filter((t) => t.value !== "guide")} label={`${x.name || "Perk"} type`} className="w-full" />
              {guide ? (
                <Tip label="A guide is always per group.">
                  <span className="flex h-8 items-center justify-between gap-2 rounded-lg border bg-muted/50 px-2.5 text-[calc(var(--aw-px)*13)] max-md:h-11">
                    Per group
                    <IconLock className="size-3.5 text-muted-foreground" />
                  </span>
                </Tip>
              ) : (
                <OptionSelect value={x.pricing} onChange={(v) => edit(x.key, { pricing: v as ExtraRow["pricing"] })} options={PRICING} label={`${x.name || "Perk"} pricing`} className="w-full" />
              )}
              <span className="max-md:col-span-2">
                  <MoneyBox value={x.price} onChange={(v) => edit(x.key, { price: v })} placeholder="0" label={`${x.name || "Perk"} price`} invalid={Boolean(e("price"))} />
                  {e("price") && <Err text={e("price")!} />}
              </span>
              <Tip label={`Remove ${x.name || "this perk"}`}>
                <button
                  type="button"
                  aria-label={`Remove ${x.name || "this perk"}`}
                  onClick={() => set("extras", (list) => list.filter((y) => y.key !== x.key))}
                  className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:col-span-2 max-md:h-11 max-md:w-full max-md:border"
                >
                  <IconTrash className="size-4" />
                </button>
              </Tip>
              {guide && <small className={cn(NOTE, "col-span-full")}>A guide is always per group.</small>}
              {e("prices") && (
                <span className="col-span-full">
                  <Err text={e("prices")!} />
                </span>
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          disabled={draft.extras.length >= 20}
          onClick={() => set("extras", (list) => [...list, { key: newKey(), id: null, name: "", type: "other", pricing: "perPerson", price: "", byType: {} }])}
        >
          <IconPlus />
          Add a perk
        </Button>
      </div>
    </Card>
  );
}
