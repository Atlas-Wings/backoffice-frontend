"use client";

// Shared parts of the Configuration pages (design/configuration/SPEC.md §3):
// status, copy button, row menu, confirm + toast, the in-browser search / filter
// / sort / pages, the toolbar and the phone cards. The lists are small (tens of
// rows), so the page gets the whole list once and the browser does the rest.

import { useCallback, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import * as Isx from "iconsax-react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Chip, OptionList, type Option } from "@/components/app/data-table/filter-chip";
import { Bone, PHONE_SKELETON_CARDS, PHONE_SKELETON_HALF } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconFilter } from "@/components/app/icons";
import { ReloadButton, type ReloadAction } from "@/components/app/reload-button";
import { Tip } from "@/components/app/tip";
import { SearchBox } from "@/components/app/users/user-filters";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api, errorMessage } from "@/lib/api";
import { activePath, type ConfigKind } from "@/lib/config";
import { cn } from "@/lib/utils";

// ---------------- icons (Iconsax Bulk, text colour) ----------------
type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;
function make(Icon: unknown, variant: "Bulk" | "Linear" = "Bulk") {
  const C = Icon as IconsaxIcon;
  function ConfigIcon({ className }: { className?: string }) {
    return <C variant={variant} color="currentColor" aria-hidden className={cn("size-4 shrink-0", className)} />;
  }
  return ConfigIcon;
}
export const IconEdit = make(Isx.Edit2);
export const IconCopyB = make(Isx.Copy);
export const IconLogB = make(Isx.DocumentText);
export const IconOff = make(Isx.Slash);
export const IconOn = make(Isx.TickCircle);
export const IconLockB = make(Isx.Lock1);
export const IconAdd = make(Isx.Add, "Linear");
export const IconForm = make(Isx.ClipboardText);
export const IconGalleryAdd = make(Isx.GalleryAdd);
export const IconUpload = make(Isx.DocumentUpload);
export const IconInfoB = make(Isx.InfoCircle);
export const IconCategory = make(Isx.Category2);
export const IconGlobal = make(Isx.Global);
export const IconHierarchy = make(Isx.Hierarchy);
export const IconMoreLine = make(Isx.More, "Linear");
export const IconCloudCross = make(Isx.CloudCross);
export const IconSearchStatus = make(Isx.SearchStatus);

export const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const day = (v?: string | null) => (v ? dayFmt.format(new Date(v)) : "—");
export const time = (v?: string | null) => (v ? timeFmt.format(new Date(v)) : "");
export const count = (n: number) => n.toLocaleString("en");

// ---------------- small parts ----------------
/** Standard status: the word in text colour, only the icon coloured; Inactive is muted. */
export function ActiveStatus({ active, small }: { active: boolean; small?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 font-medium whitespace-nowrap",
        small ? "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]" : "text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]",
        !active && "text-muted-foreground"
      )}
    >
      {active ? <IconOn className="size-3 text-emerald-600 dark:text-emerald-400" /> : <IconOff className="size-3 text-muted-foreground" />}
      {active ? "Active" : "Inactive"}
    </span>
  );
}

/** A small copy icon button (tooltip; "Copied …" in the toast). */
export function CopyButton({ text, label, done, say, className }: { text: string; label: string; done: string; say: (t: string) => void; className?: string }) {
  return (
    <TableTip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => say(done),
            () => say("Could not copy. Select the text and copy it.")
          )
        }
        className={cn(
          "inline-grid size-6 shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-9 [&_svg]:size-3.5",
          className
        )}
      >
        <IconCopyB />
      </button>
    </TableTip>
  );
}

/** Name over one small line (cut with "…", full text in a tooltip). */
export function TwoLines({ top, sub, compact }: { top: ReactNode; topText: string; sub?: string | null; compact: boolean }) {
  return (
    <span className="flex min-w-0 flex-col leading-tight">
      {top}
      {!compact && sub && <Truncate text={sub} className={SMALL} />}
    </span>
  );
}

export const bones2 = (a: number, b: number) =>
  function TwoBones(i: number, { compact }: { compact: boolean }) {
    return (
      <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
        <Bone w={a - ((i * 13) % 40)} />
        {!compact && <Bone w={b - ((i * 23) % 70)} h={8} />}
      </span>
    );
  };

// ---------------- row menu ----------------
export type MenuItem =
  | "separator"
  | { label: string; icon: ReactNode; onClick?: () => void; disabled?: boolean; reason?: string; destructive?: boolean };

/** ⋯ menu. A disabled item shows its reason under it (works on phones too, no tooltip). */
export function RowMenu({ name, items }: { name: string; items: MenuItem[] }) {
  return (
    <DropdownMenu>
      <TableTip label="Row actions" side="left">
        <DropdownMenuTrigger
          aria-label={`Actions for ${name}`}
          className="inline-grid size-7 place-items-center rounded-(--radius-control) text-muted-foreground opacity-55 outline-none group-hover/row:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:opacity-100 pointer-coarse:opacity-100 max-md:size-11 [&_svg]:size-4"
        >
          <IconMoreLine />
        </DropdownMenuTrigger>
      </TableTip>
      <DropdownMenuContent align="end" className="min-w-[calc(var(--aw-px)*230)]">
        {items.map((it, i) =>
          it === "separator" ? (
            <DropdownMenuSeparator key={i} />
          ) : (
            <DropdownMenuItem key={it.label} onClick={it.onClick} disabled={it.disabled} variant={it.destructive ? "destructive" : undefined} className={cn(it.reason && "items-start")}>
              <span className={cn(it.reason && "mt-px")}>{it.icon}</span>
              <span className="flex min-w-0 flex-col">
                {it.label}
                {it.reason && <small className="mt-0.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] leading-snug whitespace-normal text-muted-foreground">{it.reason}</small>}
              </span>
            </DropdownMenuItem>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------- actions: activate, deactivate (no delete) ----------------
type Ask = { id: string; name: string; text: string };

/**
 * Activate saves at once. Deactivate asks first (the one-section dialog, red
 * like Disable on Users). Nothing in Configuration can be deleted (owner).
 * Every change goes to the action log on the server.
 */
export function useConfigActions(kind: ConfigKind, firstToast?: string) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [toast, setToast] = useState<ToastData | null>(firstToast ? { id: 0, text: firstToast } : null);
  const seq = useRef(0);
  // `undo`: the toast shows an Undo button (e.g. after a move).
  const say = useCallback((text: ReactNode, undo?: () => void) => setToast({ id: ++seq.current, text, undo }), []);
  const closeToast = useCallback(() => setToast(null), []);

  const activate = async (id: string, name: string) => {
    try {
      await api(activePath(kind, id, true), { method: "POST" });
      say(`${name} is active.`);
      router.refresh();
    } catch (err) {
      say(errorMessage(err));
    }
  };

  const dialogs = (
    <>
      {ask && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsk(null)}
          title={`Turn off ${ask.name}?`}
          description={ask.text}
          confirmLabel="Turn off"
          pendingLabel="Turning off…"
          destructive
          onConfirm={async () => {
            await api(activePath(kind, ask.id, false), { method: "POST" });
            say(`${ask.name} is inactive.`);
            router.refresh();
          }}
        />
      )}
      <TableToast toast={toast} onClose={closeToast} />
    </>
  );

  return {
    say,
    dialogs,
    activate,
    deactivate: (id: string, name: string, text: string) => setAsk({ id, name, text }),
  };
}
export type ConfigActions = ReturnType<typeof useConfigActions>;

// ---------------- search, filters, sort and pages (in the browser) ----------------
export const PAGE_SIZE = 20;
/** `match` (optional): a row matches a picked value some other way than `value(row) === picked` (e.g. a tree). */
export type FilterSpec<T> = { id: string; label: string; options: Option[]; value: (row: T) => string; match?: (row: T, picked: string) => boolean; render?: (value: string) => ReactNode };
export type SortSpec<T> = Record<string, (row: T) => string | number>;
export type ClientSort = { key: string; dir: "asc" | "desc" };

export function useClientTable<T>({
  rows,
  search,
  filters,
  sorts,
  defaultSort,
  initialPicked,
}: {
  rows: T[] | null;
  search: (row: T) => string;
  filters: FilterSpec<T>[];
  sorts: SortSpec<T>;
  defaultSort: ClientSort;
  /** Filters picked at first (e.g. from a link: Categories ?form=booking). */
  initialPicked?: Record<string, string>;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>(initialPicked ?? {});
  const [sort, setSort] = useState<ClientSort>(defaultSort);
  const [page, setPage] = useState(1);
  // Clear all empties the search box too (it keeps its own text while typing).
  const [version, setVersion] = useState(0);

  const filtered = useMemo(() => {
    if (!rows) return null;
    const needle = q.trim().toLowerCase();
    const list = rows.filter(
      (r) => (!needle || search(r).toLowerCase().includes(needle)) && filters.every((f) => !picked[f.id] || (f.match ? f.match(r, picked[f.id]) : f.value(r) === picked[f.id]))
    );
    const get = sorts[sort.key];
    if (get) {
      list.sort((a, b) => {
        const x = get(a);
        const y = get(b);
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { sensitivity: "base", numeric: true });
        return sort.dir === "asc" ? c : -c;
      });
    }
    return list;
  }, [rows, q, picked, sort, search, filters, sorts]);

  const total = filtered?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const at = Math.min(page, pages);
  const shown = filtered ? filtered.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE) : null;
  const active = (q.trim() ? 1 : 0) + Object.values(picked).filter(Boolean).length;

  return {
    q,
    setQ: (v: string) => {
      setQ(v);
      setPage(1);
    },
    picked,
    pick: (id: string, value: string) => {
      setPicked((p) => ({ ...p, [id]: value }));
      setPage(1);
    },
    clear: () => {
      setQ("");
      setPicked({});
      setPage(1);
      setVersion((v) => v + 1);
    },
    version,
    sort,
    onSort: (key: string) => setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" })),
    sortOf: (key: string): "ascending" | "descending" | undefined => (sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined),
    page: at,
    setPage,
    shown,
    all: filtered,
    total,
    active,
  };
}
export type ClientTable<T> = ReturnType<typeof useClientTable<T>>;

/** Toolbar left side: search ("/") + one chip per filter + Clear all. */
export function ConfigFilterBar<T>({ table, filters, placeholder, first }: { table: ClientTable<T>; filters: FilterSpec<T>[]; placeholder: string; first?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <SearchBox key={table.version} value={table.q} onSearch={table.setQ} placeholder={placeholder} className="w-[calc(var(--aw-px)*280)]" />
      {first}
      {filters.map((f) => {
        const v = table.picked[f.id];
        return (
          <Chip
            key={f.id}
            label={f.label}
            value={v ? (f.render?.(v) ?? f.options.find((o) => o.value === v)?.label) : undefined}
            onRemove={() => table.pick(f.id, "")}
            open={open === f.id}
            onOpenChange={(o) => setOpen(o ? f.id : null)}
            popover={
              <OptionList
                options={f.options}
                value={v ?? ""}
                placeholder={f.label}
                onPick={(value) => {
                  setOpen(null);
                  table.pick(f.id, value);
                }}
              />
            }
          />
        );
      })}
      {table.active > 0 && (
        <button
          type="button"
          onClick={table.clear}
          className="ml-1 rounded-sm text-xs font-medium whitespace-nowrap text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear all
        </button>
      )}
    </>
  );
}

/** The page head's main button ("New category"); icon only on phones. */
export function MainButton({ label, onClick, outline, icon }: { label: string; onClick: () => void; outline?: boolean; icon?: ReactNode }) {
  return (
    <Tip label={label}>
      <Button variant={outline ? "outline" : "default"} onClick={onClick} aria-label={label} className="max-md:size-11 max-md:px-0">
        {icon ?? <IconAdd />}
        <span className="max-md:sr-only">{label}</span>
      </Button>
    </Tip>
  );
}

// ---------------- phone ----------------
/** `meta` may use the card's open state (e.g. a "4 sub-categories ▾" toggle). `status` sits beside the tap area, so it can be a switch. */
export type PhoneCard = {
  key: string;
  faded: boolean;
  top: ReactNode;
  topText: string;
  status: ReactNode;
  line?: string | null;
  meta: ReactNode | ((card: { open: boolean; toggle: () => void }) => ReactNode);
  menu: ReactNode;
  details?: ReactNode;
};

/** Phone (< 768px): search + Filters (sheet), one card per row. */
export function ConfigPhone<T>({
  table,
  filters,
  placeholder,
  noun,
  cards,
  loading,
  message,
  countExtra,
  onReload,
}: {
  /** Next to the count (e.g. the date chip). */
  countExtra?: ReactNode;
  /** The toolbar's last item: Reload (the rows, not the page). */
  onReload?: ReloadAction;
  table: ClientTable<T>;
  filters: FilterSpec<T>[];
  placeholder: string;
  noun: [string, string];
  cards: PhoneCard[] | null;
  loading: boolean;
  message?: ReactNode;
}) {
  const [sheet, setSheet] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const chosen = Object.values(table.picked).filter(Boolean).length;
  return (
    <div data-phone-list className="flex min-h-0 flex-1 flex-col md:hidden">
      <div className="flex shrink-0 gap-1.5">
        {/* min-w-0: the search shrinks at 390 wide, so Filters and Reload keep their full size. */}
        <SearchBox key={table.version} value={table.q} onSearch={table.setQ} placeholder={placeholder} className="h-11 min-w-0 flex-1" />
        <Sheet
          open={sheet}
          onOpenChange={(o) => {
            if (o) setDraft(table.picked);
            setSheet(o);
          }}
        >
          <SheetTrigger render={<Button variant="outline" className="h-11 shrink-0" />}>
            <IconFilter />
            Filters
            {chosen > 0 && <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-foreground text-[calc(var(--aw-px)*11)] font-semibold text-background">{chosen}</span>}
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-[calc(var(--radius)*1.6)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetHeader className="px-0">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                filters.forEach((f) => table.pick(f.id, draft[f.id] ?? ""));
                setSheet(false);
              }}
            >
              {filters.map((f) => (
                <div key={f.id} className="space-y-1.5">
                  <Label htmlFor={`cf-${f.id}`}>{f.label}</Label>
                  <OptionSelect id={`cf-${f.id}`} className="w-full" value={draft[f.id] ?? ""} onChange={(v) => setDraft({ ...draft, [f.id]: v })} options={[{ value: "", label: "All" }, ...f.options]} />
                </div>
              ))}
              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    filters.forEach((f) => table.pick(f.id, ""));
                    setSheet(false);
                  }}
                >
                  Clear all
                </Button>
                <Button type="submit" size="lg" className="flex-1">
                  Show results
                </Button>
              </div>
            </form>
          </SheetContent>
        </Sheet>
        {onReload && <ReloadButton phone action={onReload} disabled={loading} />}
      </div>
      <div className={cn("mx-0.5 mt-2.5 mb-2 flex shrink-0 items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums", countExtra ? "min-h-8" : "h-4")}>
        {!loading && !message && (
          <span>
            {table.total} {table.total === 1 ? noun[0] : noun[1]}
            {countExtra && " ·"}
          </span>
        )}
        {countExtra}
      </div>
      {message && !loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-[calc(var(--radius)*1.2)] border bg-card">{message}</div>
      ) : loading || !cards ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <ul className={cn("flex flex-col gap-2", PHONE_SKELETON_HALF)} aria-busy aria-label={`Loading ${noun[1]}`}>
            {Array.from({ length: PHONE_SKELETON_CARDS }, (_, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-3">
                <span className="flex items-center justify-between">
                  <Bone w={140 - (i % 5) * 6} h={11} />
                  <Bone w={58} h={12} r={4} />
                </span>
                <Bone w="75%" />
                <Bone w="45%" h={8} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="flex flex-col gap-2">
            {cards.map((c) => {
              const open = opened === c.key;
              return (
                <li key={c.key} className={cn("rounded-[calc(var(--radius)*1.2)] border bg-card text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]", open && "bg-muted/40")}>
                  <div className={cn("flex flex-col gap-1 px-3 pt-[calc(var(--aw-px)*11)]", c.faded && "*:opacity-60")}>
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-expanded={c.details ? open : undefined}
                        onClick={() => c.details && setOpened(open ? null : c.key)}
                        className="flex min-w-0 flex-1 items-center gap-2 self-stretch text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {c.top}
                      </button>
                      {c.status}
                    </span>
                    {c.line && <Truncate text={c.line} className="text-xs text-muted-foreground" />}
                  </div>
                  <div className={cn("flex min-w-0 items-center gap-2 pr-1 pl-3 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]", c.faded && "[&>:not(:last-child)]:opacity-60")}>
                    {typeof c.meta === "function" ? c.meta({ open, toggle: () => setOpened(open ? null : c.key) }) : c.meta}
                    <span className="ml-auto">{c.menu}</span>
                  </div>
                  {open && c.details && <div className="border-t">{c.details}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------- opened row (same look as Users) ----------------
export const HEAD = "mb-1.5 flex items-baseline justify-between text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
export const KV = "grid grid-cols-[calc(var(--aw-px)*104)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1";
export const detailsGrid = (stacked: boolean) => cn("grid gap-3 text-xs", stacked ? "grid-cols-1 p-3" : "grid-cols-1 pt-1.5 pr-4 pb-3 pl-[calc(var(--aw-px)*52)] lg:grid-cols-2 lg:gap-x-6");
