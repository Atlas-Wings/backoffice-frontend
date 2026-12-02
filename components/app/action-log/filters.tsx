"use client";

import { useState } from "react";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { IconCalendar, IconPeople } from "@/components/app/data-table/dt-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ACTIONS, CATEGORIES } from "@/lib/audit";
import { activeFilterCount, type AuditFilters } from "./model";

type Option = { value: string; label: string };
type Props = {
  filters: AuditFilters;
  users: Option[];
  showCategory: boolean;
  onChange: (filters: AuditFilters) => void;
};

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : dayFmt.format(d);
};

function DatesForm({ from, to, onApply }: { from: string; to: string; onApply: (from: string, to: string) => void }) {
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  return (
    <form
      className="space-y-2.5 p-1"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(f, t);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="al-from">From</Label>
        <Input id="al-from" type="date" value={f} onChange={(e) => setF(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="al-to">To (included)</Label>
        <Input id="al-to" type="date" value={t} min={f || undefined} onChange={(e) => setT(e.target.value)} />
      </div>
      <p className="text-[length:calc(11px*var(--aw-text-scale))] text-muted-foreground">Casablanca days.</p>
      <div className="flex justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={() => onApply("", "")}>
          Clear
        </Button>
        <Button type="submit" size="sm">
          Apply
        </Button>
      </div>
    </form>
  );
}

/** Desktop toolbar: Person, Action, Category (Owner only), Target, Dates + "Clear all". */
export function FilterChips({ filters, users, showCategory, onChange }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const set = (patch: Partial<AuditFilters>) => {
    setOpen(null);
    onChange({ ...filters, ...patch });
  };
  const openProps = (id: string) => ({ open: open === id, onOpenChange: (o: boolean) => setOpen(o ? id : null) });
  const userName = (id: string) => users.find((u) => u.value === id)?.label ?? "Removed user";
  const actions = Object.entries(ACTIONS).map(([value, label]) => ({ value, label }));
  const dates =
    filters.from && filters.to
      ? `${shortDay(filters.from)} – ${shortDay(filters.to)}`
      : filters.from
        ? `from ${shortDay(filters.from)}`
        : filters.to
          ? `until ${shortDay(filters.to)}`
          : undefined;

  return (
    <>
      <Chip
        label="Person"
        icon={<IconPeople />}
        value={filters.userId ? userName(filters.userId) : undefined}
        onRemove={() => set({ userId: "" })}
        {...openProps("person")}
        popover={
          <>
            <p className="px-2 pt-1 pb-1.5 text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">Did it or was changed</p>
            <OptionList options={users} value={filters.userId} onPick={(v) => set({ userId: v })} placeholder="Find a person" />
          </>
        }
      />
      <Chip
        label="Action"
        value={filters.action ? ACTIONS[filters.action] ?? filters.action : undefined}
        onRemove={() => set({ action: "" })}
        {...openProps("action")}
        popover={<OptionList options={actions} value={filters.action} onPick={(v) => set({ action: v })} placeholder="Find an action" />}
      />
      {showCategory && (
        <Chip
          label="Category"
          value={filters.category ? CATEGORIES.find((c) => c.value === filters.category)?.label : undefined}
          onRemove={() => set({ category: "" })}
          {...openProps("category")}
          popover={<OptionList options={CATEGORIES} value={filters.category} onPick={(v) => set({ category: v })} placeholder="Categories" />}
        />
      )}
      <Chip
        label="Target"
        value={filters.target ? userName(filters.target) : undefined}
        onRemove={() => set({ target: "" })}
        {...openProps("target")}
        popover={<OptionList options={users} value={filters.target} onPick={(v) => set({ target: v })} placeholder="Find a user" />}
      />
      <Chip
        label="Dates"
        icon={<IconCalendar />}
        value={dates}
        onRemove={() => set({ from: "", to: "" })}
        {...openProps("dates")}
        popover={<DatesForm from={filters.from} to={filters.to} onApply={(from, to) => set({ from, to })} />}
      />
      {activeFilterCount(filters) > 0 && (
        <button
          type="button"
          onClick={() => set({ userId: "", action: "", category: "", from: "", to: "", target: "" })}
          className="ml-1 rounded-sm text-xs font-medium whitespace-nowrap text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear all
        </button>
      )}
    </>
  );
}

/** Phone: every filter in one form (bottom sheet). Applies on "Show actions". */
export function FiltersForm({ filters, users, showCategory, onChange }: Props) {
  const [draft, setDraft] = useState(filters);
  const field = (key: keyof AuditFilters) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }),
  });
  const userOptions = users.map((u) => (
    <NativeSelectOption key={u.value} value={u.value}>
      {u.label}
    </NativeSelectOption>
  ));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(draft);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="pf-user">Person (did it or was changed)</Label>
        <NativeSelect id="pf-user" className="w-full" {...field("userId")}>
          <NativeSelectOption value="">Everyone</NativeSelectOption>
          {userOptions}
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pf-action">Action</Label>
        <NativeSelect id="pf-action" className="w-full" {...field("action")}>
          <NativeSelectOption value="">All actions</NativeSelectOption>
          {Object.entries(ACTIONS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {showCategory && (
        <div className="space-y-1.5">
          <Label htmlFor="pf-category">Category</Label>
          <NativeSelect id="pf-category" className="w-full" {...field("category")}>
            <NativeSelectOption value="">All categories</NativeSelectOption>
            {CATEGORIES.map((c) => (
              <NativeSelectOption key={c.value} value={c.value}>
                {c.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="pf-target">Target user</Label>
        <NativeSelect id="pf-target" className="w-full" {...field("target")}>
          <NativeSelectOption value="">Any target</NativeSelectOption>
          {userOptions}
        </NativeSelect>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="pf-from">From</Label>
          <Input id="pf-from" type="date" {...field("from")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-to">To (included)</Label>
          <Input id="pf-to" type="date" {...field("to")} />
        </div>
      </div>
      <div className="flex gap-3 pt-1">
        <Button type="button" variant="outline" size="lg" className="flex-1" onClick={() => onChange({ userId: "", action: "", category: "", from: "", to: "", target: "" })}>
          Clear all
        </Button>
        <Button type="submit" size="lg" className="flex-1">
          Show actions
        </Button>
      </div>
    </form>
  );
}
