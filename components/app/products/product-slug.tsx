"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconSuccess } from "@/components/app/icons";
import { Input } from "@/components/ui/input";
import { productsApi, SLUG_MAX, SLUG_MIN, SLUG_RESERVED, SLUG_RULE, slugify, type SlugCheck } from "@/lib/products";
import { cn } from "@/lib/utils";
import { CHANGED, Err, Field, NOTE, type SectionProps } from "./product-fields";

// The product's URL name on the future website (design/product-slug), e.g. "valet-eureka".
// Separate from the booking link (that one keeps the product id).

type Checked = { slug: string; result: SlugCheck | null };

/**
 * The URL box, shared (products, legal pages): only the value, no prefix. Cleaned as you
 * type (lower case, no accents, spaces → "-"), the last "-" dropped on leaving the box.
 * `check` runs 400 ms after typing (Available / the reason); `savedSlug` needs no check.
 */
export function SlugInput({
  id,
  value,
  onType,
  onClean,
  check,
  checkKey = "",
  savedSlug,
  min = SLUG_MIN,
  reserved,
  takenText,
  help,
  serverError,
  changed,
  placeholder,
  action,
}: {
  id: string;
  value: string;
  /** Typed (already cleaned for typing). */
  onType: (next: string) => void;
  /** On leaving the box: the fully cleaned value (only called when it differs). */
  onClean: (next: string) => void;
  check: (slug: string) => Promise<SlugCheck>;
  /** Anything else the check depends on (e.g. the brand): a change asks again. */
  checkKey?: string;
  savedSlug: string | null;
  min?: number;
  reserved?: Set<string>;
  takenText: string;
  help: string;
  serverError?: string;
  changed?: boolean;
  placeholder?: string;
  /** A small action at the right of the label (products: "Generate from name"). */
  action?: ReactNode;
}) {
  const slug = value.trim();
  const formatOk = slug.length >= min && slug.length <= SLUG_MAX && SLUG_RULE.test(slug) && !reserved?.has(slug);
  const ask = formatOk && slug !== savedSlug ? slug : null;
  const asked = ask ? `${ask}|${checkKey}` : null;
  const [checked, setChecked] = useState<Checked | null>(null);
  useEffect(() => {
    if (!ask || !asked) return;
    let live = true;
    const t = setTimeout(() => {
      check(ask).then(
        (result) => live && setChecked({ slug: asked, result }),
        // No answer: say nothing (the save checks again).
        () => live && setChecked({ slug: asked, result: null })
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // `check` may be a new function each render; `asked` holds what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const result = asked && checked?.slug === asked ? checked.result : null;
  const checking = Boolean(asked) && checked?.slug !== asked;
  const error = serverError ?? (result && !result.available ? (result.reason === "taken" ? takenText : result.reason === "reserved" ? "This word is reserved. Pick another." : "Use a-z, 0-9 and single hyphens.") : undefined);

  return (
    <Field id={id} label={action ? undefined : "URL"}>
      {action && (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <label htmlFor={id} className="text-[calc(var(--aw-px)*13)] font-medium">
            URL
          </label>
          {action}
        </div>
      )}
      <Input
        id={id}
        value={value}
        maxLength={SLUG_MAX + 20}
        placeholder={placeholder}
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        onChange={(e) => onType(slugify(e.target.value, true))}
        onBlur={() => value !== slugify(value) && onClean(slugify(value))}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-help`}
        className={cn("font-mono text-[calc(var(--aw-px)*13)] max-md:text-base", changed && !error && CHANGED)}
      />
      {error ? (
        <Err id={`${id}-error`} text={error} />
      ) : (
        <p id={`${id}-help`} className={cn(NOTE, "flex min-w-0 items-center gap-x-1.5 overflow-hidden whitespace-nowrap")} title={help}>
          <span>{help}</span>
          {checking && <span aria-live="polite">· Checking…</span>}
          {result?.available && (
            <span aria-live="polite" className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              · <IconSuccess className="size-3" />
              Available
            </span>
          )}
        </p>
      )}
    </Field>
  );
}

/**
 * The product's URL. A new product's URL follows its name until it is edited by hand (see
 * InfoSection); a saved product's URL never follows (links stay).
 */
export function SlugField({ draft, set, issues, changed, productId, savedSlug }: SectionProps & { productId: string | null; savedSlug: string | null }) {
  const fromName = slugify(draft.name);
  // Owner: "Generate from name" puts the name's URL back. A new product then follows the name again; a saved one
  // only takes it now (its URL never changes by itself).
  const regenerate = () => {
    set("slug", fromName);
    set("slugTouched", Boolean(productId));
  };
  const synced = draft.slug === fromName;
  return (
    <SlugInput
      id="p-slug"
      value={draft.slug}
      onType={(next) => {
        // Cleared: it follows the name again (a new product only).
        set("slugTouched", Boolean(next) || Boolean(productId));
        set("slug", next);
      }}
      onClean={(next) => set("slug", next)}
      check={(slug) => productsApi.slugAvailable(slug, productId)}
      checkKey={productId ?? ""}
      savedSlug={savedSlug}
      reserved={SLUG_RESERVED}
      takenText={draft.slugTouched ? "Already used by another product." : "Already used by another product. Saving adds a number, like -2."}
      help="Used in the product's web address."
      serverError={issues.slug}
      changed={changed.has("slug")}
      placeholder="e.g. ourika-valley-day-trip"
      action={
        <button
          type="button"
          onClick={regenerate}
          disabled={!fromName || synced}
          className="h-5 shrink-0 rounded-sm text-[calc(var(--aw-px)*12)] font-medium text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 max-md:h-8"
        >
          {synced && !draft.slugTouched ? "Follows the name" : "Generate from name"}
        </button>
      }
    />
  );
}
