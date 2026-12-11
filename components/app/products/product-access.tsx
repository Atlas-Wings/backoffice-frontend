"use client";

import type { ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { BABIES_AGE_MAX, DIFFICULTIES } from "@/lib/products";
import { cn } from "@/lib/utils";
import { Card, Err, NOTE, NumberBox, type SectionProps } from "./product-fields";
import { Segmented } from "./product-option-more";
import { accessTodo, type AccessDraft } from "./product-model";

// Accessibility and fitness (design/product-accessibility): product level, right after Info and images.

const YES_NO: { value: "yes" | "no"; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const yn = (v: boolean | null) => (v === null ? null : v ? "yes" : "no");

/** One question: the text left, Yes / No right (stacked on phones). */
function Question({ text, value, onChange, children }: { text: string; value: boolean | null; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0">
      <div className="flex items-center justify-between gap-3 max-md:flex-col max-md:items-stretch">
        <span className="min-w-0 text-sm">{text}</span>
        <Segmented label={text} value={yn(value)} options={YES_NO} onChange={(v) => onChange(v === "yes")} className="shrink-0 [&>button]:min-w-16" />
      </div>
      {children}
    </div>
  );
}

export function AccessSection({ draft, set, issues, changed }: SectionProps) {
  const a = draft.access;
  const put = (change: Partial<AccessDraft>) => set("access", (x) => ({ ...x, ...change }));
  const todo = accessTodo(a);
  const ageErr = issues["access:babies"];
  const checks: { key: "back" | "pregnant" | "heart"; label: string }[] = [
    { key: "back", label: "People with back problems" },
    { key: "pregnant", label: "Pregnant travelers" },
    { key: "heart", label: "People with heart problems or severe medical conditions" },
  ];
  const row = "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-md px-1 py-1.5 text-sm hover:bg-muted/40 max-md:min-h-11";
  return (
    <Card id="access" title="Accessibility and fitness" sub="Shown on the form, so travelers know before they book." todo={todo} bad={ageErr ? 1 : 0} error={issues["section:access"]}>
      <div className={cn("flex flex-col gap-6", changed.has("access") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className="flex flex-col divide-y">
          <Question text="Is it wheelchair accessible?" value={a.wheelchair} onChange={(v) => put({ wheelchair: v, allSurfaces: v ? a.allSurfaces : null })}>
            {a.wheelchair && (
              <div className="ml-4 border-l-2 pl-4 max-md:ml-1 max-md:pl-3">
                <Question text="Are all surfaces wheelchair accessible?" value={a.allSurfaces} onChange={(v) => put({ allSurfaces: v })} />
              </div>
            )}
          </Question>
          <Question text="Is it stroller accessible?" value={a.stroller} onChange={(v) => put({ stroller: v })} />
          <Question text="Are service animals allowed?" value={a.animals} onChange={(v) => put({ animals: v })} />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Who is this activity not suitable for?</span>
          {/* Owner: no boxes; one choice per row, full width. The babies age sits at the row's right end. */}
          <div className="flex flex-col">
            <div className={cn(row, "cursor-default")}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 self-stretch">
                <input type="checkbox" checked={a.babies} onChange={(e) => put({ babies: e.target.checked })} className="size-4 shrink-0 accent-primary" />
                <span className="truncate">{a.babies ? "Babies under" : "Babies under a set age"}</span>
              </label>
              {a.babies && <NumberBox value={a.babiesAge} unit="years" label="Babies under (years)" placeholder="2" invalid={Boolean(ageErr)} onChange={(v) => put({ babiesAge: v.replace(/\D/g, "").slice(0, 2) })} className="ml-auto w-[calc(var(--aw-px)*112)] shrink-0" />}
            </div>
            {checks.map((c) => (
              <label key={c.key} className={row}>
                <input type="checkbox" checked={a[c.key]} onChange={(e) => put({ [c.key]: e.target.checked })} className="size-4 shrink-0 accent-primary" />
                <Truncate text={c.label} className="min-w-0" />
              </label>
            ))}
          </div>
          {ageErr ? <Err text={ageErr} /> : a.babies && <small className={NOTE}>0 to {BABIES_AGE_MAX} years.</small>}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Physical difficulty</span>
          {/* Owner: plain radio rows with signal bars (1 green, 2 amber, 3 red; the rest muted). */}
          <div role="radiogroup" aria-label="Physical difficulty" className="flex flex-col">
            {DIFFICULTIES.map((d, i) => {
              const on = a.difficulty === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => put({ difficulty: d.value })}
                  className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-md px-1 py-1.5 text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-full border", on ? "border-primary" : "border-muted-foreground/50")}>
                    {on && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <SignalBars level={i + 1} />
                  <span className="flex min-w-0 flex-col">
                    <span className={cn("text-sm", on ? "font-semibold" : "font-medium")}>{d.label}</span>
                    <span className="truncate text-xs text-muted-foreground" title={d.description}>{d.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** A phone-signal icon: `level` of 3 bars filled (1 green, 2 amber, 3 red), the others muted. */
const LEVEL_TONE = ["", "text-emerald-600 dark:text-emerald-400", "text-amber-500 dark:text-amber-400", "text-destructive"];
function SignalBars({ level }: { level: number }) {
  return (
    <span aria-hidden className={cn("flex h-4 shrink-0 items-end gap-[calc(var(--aw-px)*2)]", LEVEL_TONE[level])}>
      {["h-[45%]", "h-[72%]", "h-full"].map((h, i) => (
        <span key={h} className={cn("w-[calc(var(--aw-px)*4)] rounded-[calc(var(--aw-px)*1)]", h, i < level ? "bg-current" : "bg-muted-foreground/25")} />
      ))}
    </span>
  );
}

/** The section while loading: 3 questions, 4 check rows, 3 radio rows (the same sizes). */
export function AccessSkeleton() {
  return (
    <div>
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-2">
          <Bone w={16} h={16} r={4} />
          <Bone w={170} h={13} />
        </span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </span>
      <div className="mt-5 flex flex-col gap-6">
        <div className="flex flex-col divide-y">
          {[180, 160, 190].map((w, i) => (
            <span key={i} className="flex items-center justify-between gap-3 py-3 first:pt-0 max-md:flex-col max-md:items-stretch">
              <Bone w={w} h={11} />
              <Bone w={132} h={30} r={8} className="max-md:w-full" />
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <Bone w={220} h={11} />
          <div className="flex flex-col">
            {[120, 170, 130, 300].map((w, i) => (
              <span key={i} className="flex min-h-10 items-center gap-2.5 px-1 max-md:min-h-11">
                <Bone w={16} h={16} r={4} />
                <Bone w={w} h={10} className="max-w-[70%]" />
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Bone w={110} h={11} />
          <div className="flex flex-col">
            {[0, 1, 2].map((i) => (
              <span key={i} className="flex min-h-11 items-center gap-3 px-1">
                <Bone w={16} h={16} r={8} />
                <Bone w={14} h={16} r={2} />
                <span className="flex flex-col gap-1.5">
                  <Bone w={70} h={10} />
                  <Bone w={220} h={8} />
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
