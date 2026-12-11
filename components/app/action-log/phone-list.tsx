"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconArrowRight, IconChevronDown, IconFilter } from "@/components/app/icons";
import { Bone, PHONE_SKELETON_CARDS, PHONE_SKELETON_HALF } from "@/components/app/data-table/parts";
import { IconRemove } from "@/components/app/data-table/dt-icons";
import { ReloadButton } from "@/components/app/reload-button";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { actionLabel, categoryLabel, deviceName, ipText, type AuditEntry } from "@/lib/audit";
import { toPage } from "@/lib/users";
import { cn } from "@/lib/utils";
import { Truncate } from "@/components/app/data-table/truncate";
import { AreaTag, Changes, Who } from "./cells";
import { FiltersForm } from "./filters";
import { activeFilterCount, auditQuery, PAGE_SIZE, targetName, whenParts, type AuditFilters } from "./model";

/** One entry as a card: action + area, time · who → target, the changes, IP · device, ▾ details. */
function EntryCard({ entry, names, details }: { entry: AuditEntry; names: Record<string, string>; details: (e: AuditEntry) => ReactNode }) {
  const [open, setOpen] = useState(false);
  // Leaving the page closes it (Next keeps left pages alive, hidden).
  useEffect(() => () => setOpen(false), []);
  const target = targetName(entry, names);
  const { time } = whenParts(entry.at);
  return (
    <li id={`m-${entry.id}`} className={cn("rounded-[calc(var(--radius)*1.2)] border bg-card text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]", open && "bg-muted/40")}>
      <div className="flex flex-col gap-1.5 px-3 pt-[calc(var(--aw-px)*11)]">
        <div className="flex items-center justify-between gap-2">
          <Truncate text={actionLabel(entry.action)} className="font-semibold" />
          <AreaTag category={entry.category} />
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap">
          <span className="text-muted-foreground tabular-nums">{time}</span>
          <span className="min-w-0 shrink">
            <Who entry={entry} small />
          </span>
          {target !== "—" && (
            <>
              <IconArrowRight aria-label="on" className="size-3 shrink-0 text-muted-foreground" />
              <Truncate text={target} />
            </>
          )}
        </div>
        {(entry.oldValue || entry.newValue) && (
          <div className="rounded-[calc(var(--radius)*0.7)] bg-muted px-2 py-1.5">
            <Changes entry={entry} lines={2} />
          </div>
        )}
      </div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="-mt-1.5 flex min-h-11 w-full items-center justify-between gap-2 rounded-b-[calc(var(--radius)*1.2)] px-3 text-left text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="truncate tabular-nums">
          {ipText(entry)} · {deviceName(entry.userAgent)}
        </span>
        <IconChevronDown className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        <span className="sr-only">{open ? "Hide details" : "Show details"}</span>
      </button>
      {open && <div className="border-t">{details(entry)}</div>}
    </li>
  );
}

export function PhoneSkeleton() {
  return (
    <ul className={cn("flex flex-col gap-2", PHONE_SKELETON_HALF)} aria-busy aria-label="Loading actions">
      {Array.from({ length: PHONE_SKELETON_CARDS }, (_, i) => (
        <li key={i} className="flex flex-col gap-2 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-3">
          <span className="flex items-center justify-between">
            <Bone w={140 - (i % 5) * 6} h={11} />
            <Bone w={54} h={18} r={6} />
          </span>
          <Bone w="60%" />
          <Bone w="75%" />
          <Bone w="50%" h={8} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Phone (< 768px): cards, a Filters button (bottom sheet) with the active
 * chips, and "Load 50 more" (no page numbers, no columns).
 */
export function PhoneList({
  entries,
  total,
  page,
  filters,
  users,
  names,
  loading,
  message,
  details,
  onFilters,
}: {
  entries: AuditEntry[] | null;
  total: number;
  page: number;
  filters: AuditFilters;
  users: { value: string; label: string }[];
  names: Record<string, string>;
  loading: boolean;
  message?: ReactNode;
  details: (e: AuditEntry) => ReactNode;
  onFilters: (f: AuditFilters) => void;
}) {
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState<{ items: AuditEntry[]; page: number; error: boolean; busy: boolean }>({ items: [], page, error: false, busy: false });
  const count = activeFilterCount(filters);
  const all = entries ? [...entries, ...more.items] : null;
  const userName = (id: string) => users.find((u) => u.value === id)?.label ?? "Removed user";
  const chips: { key: string; text: string; clear: Partial<AuditFilters> }[] = [
    filters.userId && { key: "p", text: userName(filters.userId), clear: { userId: "" } },
    filters.action && { key: "a", text: actionLabel(filters.action), clear: { action: "" } },
    filters.category && { key: "c", text: categoryLabel(filters.category), clear: { category: "" } },
    filters.target && { key: "t", text: `→ ${userName(filters.target)}`, clear: { target: "" } },
    (filters.from || filters.to) && { key: "d", text: [filters.from, filters.to].filter(Boolean).join(" – "), clear: { from: "", to: "" } },
  ].filter(Boolean) as { key: string; text: string; clear: Partial<AuditFilters> }[];

  const loadMore = async () => {
    setMore((m) => ({ ...m, busy: true, error: false }));
    try {
      const next = more.page + 1;
      const data = toPage(await api<Parameters<typeof toPage<AuditEntry>>[0]>(`/audit?${auditQuery(filters, next)}`));
      setMore((m) => ({ items: [...m.items, ...data.items], page: next, error: false, busy: false }));
    } catch {
      setMore((m) => ({ ...m, busy: false, error: true }));
    }
  };

  return (
    <div data-phone-list className="flex min-h-0 flex-1 flex-col md:hidden">
      <div className="mb-2.5 flex shrink-0 flex-wrap items-center gap-1.5">
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetTrigger render={<Button variant="outline" />}>
            <IconFilter />
            Filters
            {count > 0 && (
              <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-foreground text-[calc(var(--aw-px)*11)] font-semibold text-background">{count}</span>
            )}
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-[calc(var(--radius)*1.6)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetHeader className="px-0">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <FiltersForm
              filters={filters}
              users={users}
              onChange={(f) => {
                setSheet(false);
                onFilters(f);
              }}
            />
          </SheetContent>
        </Sheet>
        {chips.map((c) => (
          <span key={c.key} data-aw-control className="inline-flex h-9 items-center gap-1 rounded-(--radius-control) border border-primary/45 bg-primary-soft pr-0.5 pl-2.5 text-xs">
            <span className="max-w-[calc(var(--aw-px)*160)] truncate first-letter:uppercase">{c.text}</span>
            <button
              type="button"
              aria-label={`Remove the filter ${c.text}`}
              onClick={() => onFilters({ ...filters, ...c.clear })}
              className="grid size-8 place-items-center rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <IconRemove className="size-3.5" />
            </button>
          </span>
        ))}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {!loading && !message && (
            <span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
              {total} {total === 1 ? "action" : "actions"}
            </span>
          )}
          <ReloadButton phone disabled={loading} />
        </div>
      </div>

      {/* Full height: only the cards scroll; a message sits centred in the card. */}
      {message && !loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-[calc(var(--radius)*1.2)] border bg-card">{message}</div>
      ) : loading || !all ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <PhoneSkeleton />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="flex flex-col gap-2">
            {all.map((e) => (
              <EntryCard key={e.id} entry={e} names={names} details={details} />
            ))}
          </ul>
          {all.length < total - (page - 1) * PAGE_SIZE && (
            <div className="mt-3 flex flex-col items-center gap-2">
              <Button variant="outline" size="lg" className="w-full" onClick={loadMore} disabled={more.busy}>
                {more.busy ? "Loading…" : `Load ${Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE - all.length)} more`}
              </Button>
              {more.error && <p role="alert" className="text-xs text-destructive">Could not load more. Try again.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
