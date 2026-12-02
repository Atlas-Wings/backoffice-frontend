"use client";

import { useEffect, useRef, useState } from "react";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { Kbd } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { StatusBadge, statusText } from "./cells";
import { activeFilterCount, INVITE_STATUSES, NO_FILTERS, STATUSES, type StatusCounts, type UiStatus, type UserFilters } from "./model";
import { IconInviteMail, IconSearchLine } from "./user-icons";

const ROLES = [
  { value: "OWNER", label: "Owner" },
  { value: "MANAGER", label: "Manager" },
  { value: "FLEET", label: "Fleet" },
];
const sameSet = (a: UiStatus[], b: UiStatus[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Search name or email: 300 ms after typing, kept in the URL. "/" focuses it. */
export function SearchBox({
  value,
  onSearch,
  className,
  placeholder = "Search name or email",
}: {
  value: string;
  onSearch: (q: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => onSearch(text.trim()), 300);
    return () => clearTimeout(t);
    // Only a new text starts a search (not a new onSearch identity).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || t.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <label
      data-aw-control
      className={cn(
        "flex h-[30px] items-center gap-2 rounded-(--radius-control) border bg-background px-2.5 text-xs text-muted-foreground focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        className
      )}
    >
      <IconSearchLine className="size-3.5" />
      <input
        ref={input}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoCapitalize="none"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="max-md:hidden">
        <Kbd>/</Kbd>
      </span>
    </label>
  );
}

/** Status: "Only invites" shortcut, then the 4 statuses with counts; Clear / Apply. */
function StatusPicker({ value, counts, onApply }: { value: UiStatus[]; counts?: StatusCounts; onApply: (v: UiStatus[]) => void }) {
  const [draft, setDraft] = useState<UiStatus[]>(value);
  const onlyInvites = sameSet(draft, INVITE_STATUSES);
  const inviteCount = counts ? (counts.INVITED ?? 0) + (counts.INVITE_EXPIRED ?? 0) : undefined;
  return (
    <div className="p-0.5">
      <p className="px-2 pt-1 pb-1.5 text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">Status</p>
      <button
        type="button"
        onClick={() => setDraft(onlyInvites ? [] : INVITE_STATUSES)}
        aria-pressed={onlyInvites}
        className={cn(
          "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[length:calc(12.5px*var(--aw-text-scale))] font-medium outline-none hover:bg-muted focus-visible:bg-muted",
          onlyInvites && "bg-primary-soft"
        )}
      >
        <IconInviteMail className="size-3.5" />
        Only invites
        {inviteCount !== undefined && <span className="ml-auto text-muted-foreground tabular-nums">{inviteCount}</span>}
      </button>
      <div className="my-1 border-t" />
      <ul>
        {STATUSES.map((s) => {
          const on = draft.includes(s);
          return (
            <li key={s}>
              <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-muted">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setDraft(on ? draft.filter((x) => x !== s) : STATUSES.filter((x) => x === s || draft.includes(x)))}
                  className="size-3.5 accent-primary"
                />
                <StatusBadge status={s} />
                {counts?.[s] !== undefined && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{counts[s]}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex justify-between border-t pt-1.5">
        <Button variant="ghost" size="sm" onClick={() => onApply([])}>
          Clear
        </Button>
        <Button size="sm" onClick={() => onApply(draft)}>
          Apply
        </Button>
      </div>
    </div>
  );
}

/** Desktop toolbar: search, Role (Owner only), Status, Clear all. */
export function UserFilterBar({
  filters,
  showRole,
  counts,
  onChange,
}: {
  filters: UserFilters;
  showRole: boolean;
  counts?: StatusCounts;
  onChange: (f: UserFilters) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const set = (patch: Partial<UserFilters>) => {
    setOpen(null);
    onChange({ ...filters, ...patch });
  };
  const openProps = (id: string) => ({ open: open === id, onOpenChange: (o: boolean) => setOpen(o ? id : null) });
  return (
    <>
      <SearchBox key={filters.q} value={filters.q} onSearch={(q) => q !== filters.q && set({ q })} className="w-[280px]" />
      {showRole && (
        <Chip
          label="Role"
          value={filters.role ? ROLES.find((r) => r.value === filters.role)?.label : undefined}
          onRemove={() => set({ role: "" })}
          {...openProps("role")}
          popover={<OptionList options={ROLES} value={filters.role} onPick={(role) => set({ role })} placeholder="Roles" />}
        />
      )}
      <Chip
        label="Status"
        value={filters.status.length ? filters.status.map(statusText).join(", ") : undefined}
        onRemove={() => set({ status: [] })}
        {...openProps("status")}
        popover={<StatusPicker value={filters.status} counts={counts} onApply={(status) => set({ status })} />}
      />
      {activeFilterCount(filters) > 0 && (
        <button
          type="button"
          onClick={() => set({ ...NO_FILTERS, sort: filters.sort })}
          className="ml-1 rounded-sm text-xs font-medium whitespace-nowrap text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear all
        </button>
      )}
    </>
  );
}

/** Phone: Role, Status and the "Only invites" shortcut in one form (bottom sheet). */
export function UserFiltersForm({ filters, showRole, onChange }: { filters: UserFilters; showRole: boolean; onChange: (f: UserFilters) => void }) {
  const [role, setRole] = useState(filters.role);
  const [status, setStatus] = useState<UiStatus[]>(filters.status);
  const onlyInvites = sameSet(status, INVITE_STATUSES);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onChange({ ...filters, role, status });
      }}
    >
      {showRole && (
        <div className="space-y-1.5">
          <Label htmlFor="uf-role">Role</Label>
          <NativeSelect id="uf-role" className="w-full" value={role} onChange={(e) => setRole(e.target.value)}>
            <NativeSelectOption value="">All roles</NativeSelectOption>
            {ROLES.map((r) => (
              <NativeSelectOption key={r.value} value={r.value}>
                {r.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium">Status</legend>
        <Button type="button" variant={onlyInvites ? "secondary" : "outline"} className="w-full justify-start" onClick={() => setStatus(onlyInvites ? [] : INVITE_STATUSES)}>
          <IconInviteMail />
          Only invites
        </Button>
        {STATUSES.map((s) => (
          <label key={s} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={status.includes(s)}
              onChange={() => setStatus(status.includes(s) ? status.filter((x) => x !== s) : STATUSES.filter((x) => x === s || status.includes(x)))}
              className="size-4 accent-primary"
            />
            <StatusBadge status={s} />
          </label>
        ))}
      </fieldset>
      <div className="flex gap-3 pt-1">
        <Button type="button" variant="outline" size="lg" className="flex-1" onClick={() => onChange({ ...NO_FILTERS, q: filters.q, sort: filters.sort })}>
          Clear all
        </Button>
        <Button type="submit" size="lg" className="flex-1">
          Show users
        </Button>
      </div>
    </form>
  );
}
