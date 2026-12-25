"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import * as Isx from "iconsax-react";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { DataTable } from "@/components/app/data-table/data-table";
import { BusyList } from "@/components/app/data-table/busy-list";
import { IconNoMatch, IconOffline, IconRefresh } from "@/components/app/data-table/dt-icons";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { Pager } from "@/components/app/data-table/pager";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { useCan } from "@/components/app/permissions";
import { ReloadButton } from "@/components/app/reload-button";
import { Tip } from "@/components/app/tip";
import { SearchBox } from "@/components/app/users/user-filters";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/api";
import {
  PROMO_PAGE_SIZE,
  PROMO_STATUSES,
  PROMO_STATUS_LABEL,
  appliesSub,
  appliesText,
  discountText,
  promoApi,
  validText,
  type PromoAppliesFilter,
  type PromoCode,
  type PromoPage,
  type PromoSort,
  type PromoStatus,
} from "@/lib/promo-codes";
import { cn } from "@/lib/utils";
import { PromoDetails } from "./promo-details";
import { PromoSheet } from "./promo-sheet";

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;
const ic = (Icon: unknown, className = "size-4", variant: "Bulk" | "Linear" = "Bulk") => {
  const C = Icon as IconsaxIcon;
  return <C variant={variant} color="currentColor" aria-hidden className={cn("shrink-0", className)} />;
};

const TABLE_ID = "promo-codes";
const T12 = "text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]";
const SUB = "truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";

// ---------------- small parts ----------------

const STATUS_LOOK: Record<PromoStatus, { icon: unknown; cls: string }> = {
  active: { icon: Isx.TickCircle, cls: "text-emerald-700 dark:text-emerald-400" },
  scheduled: { icon: Isx.Clock, cls: "text-blue-700 dark:text-blue-400" },
  expired: { icon: Isx.CalendarRemove, cls: "text-muted-foreground" },
  off: { icon: Isx.Slash, cls: "text-muted-foreground" },
};
/** Icon + word (never colour alone). */
export function PromoBadge({ status, className }: { status: PromoStatus; className?: string }) {
  const s = STATUS_LOOK[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-medium whitespace-nowrap", T12, s.cls, className)}>
      {ic(s.icon, "size-3.5")}
      {PROMO_STATUS_LABEL[status]}
    </span>
  );
}

/** The code in a small grey box, mono (cut with … when long). */
/**
 * Owner: the code as plain text (no pill), and a small copy icon beside it: on hover / keyboard focus on
 * desktop, always on phones (no hover). Click = copy, the tooltip says "Copied". `inButton`: the phone
 * card is a button, so the icon is a span with role=button (no button inside a button).
 */
export function CodeText({ code, inButton = false }: { code: string; inButton?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    e.stopPropagation();
    e.preventDefault();
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    });
  };
  const label = copied ? "Copied" : `Copy ${code}`;
  const cls = cn(
    "inline-grid size-6 shrink-0 cursor-pointer place-items-center rounded-(--radius-control) text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
    !inButton && "md:opacity-0 md:group-hover/code:opacity-100 md:focus-visible:opacity-100",
    copied && "text-emerald-600 opacity-100 dark:text-emerald-400"
  );
  const icon = ic(copied ? Isx.TickCircle : Isx.Copy, "size-3.5", "Linear");
  return (
    <span className="group/code inline-flex max-w-full min-w-0 items-center gap-1">
      <span title={code} className="min-w-0 truncate font-medium">
        {code}
      </span>
      <TableTip label={label} side="top">
        {inButton ? (
          <span role="button" tabIndex={0} aria-label={label} className={cls} onClick={copy} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && copy(e)}>
            {icon}
          </span>
        ) : (
          <button type="button" aria-label={label} className={cls} onClick={copy}>
            {icon}
          </button>
        )}
      </TableTip>
    </span>
  );
}

/** "−10%" in a soft green pill. */
const Discount = ({ p }: { p: Pick<PromoCode, "type" | "value"> }) => (
  <b className="inline-flex h-[calc(var(--aw-px)*22)] items-center rounded-full bg-emerald-600/12 px-2 text-[calc(var(--aw-px)*12)] font-semibold whitespace-nowrap text-emerald-700 tabular-nums dark:bg-emerald-400/15 dark:text-emerald-300">{discountText(p)}</b>
);

/** "12 / 100" + a small bar (red when used up), or "34 / ∞". */
const num = (n: number) => n.toLocaleString("en");
type UseState = "none" | "normal" | "almost" | "full" | "unlimited";
function stateOf(p: Pick<PromoCode, "uses" | "maxUses">): UseState {
  if (p.maxUses == null) return "unlimited";
  if (p.uses >= p.maxUses) return "full";
  if (p.uses === 0) return "none";
  return p.uses / Math.max(1, p.maxUses) >= 0.8 ? "almost" : "normal";
}
const RING_TONE: Record<UseState, string> = { none: "", normal: "text-primary", almost: "text-amber-500", full: "text-destructive", unlimited: "" };

/** The thin progress ring (owner reference: a usage ring): faint track, the arc fills clockwise from the top. */
function UsesRing({ p, state }: { p: Pick<PromoCode, "uses" | "maxUses">; state: UseState }) {
  const pct = state === "full" ? 100 : p.maxUses ? Math.min(100, (p.uses / p.maxUses) * 100) : 0;
  return (
    <svg viewBox="0 0 18 18" aria-hidden className={cn("size-[calc(var(--aw-px)*18)] shrink-0 -rotate-90", RING_TONE[state])}>
      {state === "unlimited" ? (
        <>
          {/* No limit: a dotted ring with ∞ inside. */}
          <circle cx="9" cy="9" r="7.75" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.01 3.4" className="text-muted-foreground/60" />
          <text x="9" y="9" transform="rotate(90 9 9)" textAnchor="middle" dominantBaseline="central" fontSize="9" fill="currentColor" className="text-muted-foreground">
            ∞
          </text>
        </>
      ) : (
        <>
          <circle cx="9" cy="9" r="7.75" fill="none" strokeWidth="2.5" className="stroke-muted-foreground/20" />
          {pct > 0 && <circle cx="9" cy="9" r="7.75" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} />}
        </>
      )}
    </svg>
  );
}

/**
 * Uses (owner): only the ring (Art direction option A without the numbers). Accent colour; amber at 80%+;
 * red full ring at the limit; 0 = the empty track; no limit = a dotted ∞ ring. Hover (or a tap on phones)
 * shows the numbers in our tooltip ("Used 12 of 50 · 38 left"); the row's details show them too.
 */
function Uses({ p, inButton = false }: { p: Pick<PromoCode, "uses" | "maxUses">; inButton?: boolean }) {
  const [open, setOpen] = useState(false);
  const state = stateOf(p);
  const tip =
    state === "unlimited"
      ? `${num(p.uses)} ${p.uses === 1 ? "use" : "uses"} · no limit`
      : state === "full"
        ? `Limit reached (${num(p.uses)} of ${num(p.maxUses!)})`
        : `Used ${num(p.uses)} of ${num(p.maxUses!)} · ${num(p.maxUses! - p.uses)} left`;
  // A mouse uses hover (the tooltip's own); a tap (touch, pen) or the keyboard toggles it.
  const pointer = useRef("");
  const tap = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    e.stopPropagation();
    e.preventDefault();
    if (pointer.current !== "mouse") setOpen((o) => !o);
    pointer.current = "";
  };
  const down = (e: { pointerType: string; stopPropagation: () => void }) => {
    e.stopPropagation();
    pointer.current = e.pointerType;
  };
  // Owner: only the ring; the numbers are in the tooltip and in the row's details.
  const body = <UsesRing p={p} state={state} />;
  const cls = "inline-grid size-[calc(var(--aw-px)*26)] shrink-0 cursor-default place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    // A press toggles it (phones have no hover), so the tooltip's own "close on press" is skipped.
    <Tooltip open={open} onOpenChange={(o, ev) => !(o === false && ev.reason === "trigger-press") && setOpen(o)}>
      <TooltipTrigger
        render={
          inButton ? (
            <span role="button" tabIndex={0} aria-label={tip} className={cls} onPointerDown={down} onClick={tap} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && tap(e)} />
          ) : (
            <button type="button" aria-label={tip} className={cls} onPointerDown={down} onClick={tap} />
          )
        }
      >
        {body}
      </TooltipTrigger>
      <TooltipContent side="top" className="pointer-events-none">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}

/** Owner rule: no Delete anywhere. The Active switch turns a code off. */
type RowAct = "edit" | "copy" | "duplicate" | "bookings";
function RowMenu({ p, canEdit, run }: { p: PromoCode; canEdit: boolean; run: (p: PromoCode, a: RowAct) => void }) {
  return (
    <DropdownMenu>
      <TableTip label="Row actions" side="left">
        <DropdownMenuTrigger
          aria-label={`Actions for ${p.code}`}
          className="inline-grid size-7 place-items-center rounded-(--radius-control) text-muted-foreground opacity-55 outline-none group-hover/row:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:opacity-100 [&_svg]:size-4"
        >
          {ic(Isx.More, "size-4", "Linear")}
        </DropdownMenuTrigger>
      </TableTip>
      <DropdownMenuContent align="end" className="min-w-[calc(var(--aw-px)*200)]">
        {canEdit && (
          <DropdownMenuItem onClick={() => run(p, "edit")}>
            {ic(Isx.Edit2)}
            Edit
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => run(p, "copy")}>
          {ic(Isx.Copy)}
          Copy the code
        </DropdownMenuItem>
        {canEdit && (
          <DropdownMenuItem onClick={() => run(p, "duplicate")}>
            {ic(Isx.DocumentCopy)}
            Duplicate
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => run(p, "bookings")}>
          {ic(Isx.Ticket)}
          See its bookings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------- columns ----------------

const TWO = "flex min-w-0 flex-col gap-0.5 leading-tight";
/** Wide screens (≥ 1100px) show "Applies to" as its own column; tablets put it under Valid (design t01). */
const WIDE = "(min-width: 1100px)";
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(WIDE).matches,
    () => true
  );
}

/**
 * The Active switch (owner: the same as Brands, Channels, Categories): ON saves at once,
 * OFF asks in the small popover; a toast says it. Then the list reloads (the status follows).
 */
function ActiveSwitch({ p, canEdit, say, onSaved }: { p: PromoCode; canEdit: boolean; say: (t: string) => void; onSaved: () => void }) {
  return (
    <PopoverSwitch
      key={`${p.id}:${p.active}`}
      value={p.active}
      label={`${p.code} active`}
      lockedReason={canEdit ? null : "You can't turn promo codes on or off"}
      confirmTitle={`Turn off ${p.code}?`}
      confirmText={`Customers can't use it on the forms.${p.uses ? ` Its ${p.uses} ${p.uses === 1 ? "booking keeps" : "bookings keep"} the promo.` : ""} You can turn it on again.`}
      save={async (on) => {
        await promoApi.setActive(p.id, on);
        onSaved();
      }}
      onText={`${p.code} is on again.`}
      offText={`${p.code} is off. Customers can't use it.`}
      say={say}
    />
  );
}

function columns(sort: PromoSort, wide: boolean, active: (p: PromoCode) => ReactNode): DataTableColumn<PromoCode>[] {
  const all: DataTableColumn<PromoCode>[] = [
    {
      id: "code",
      label: "Code",
      width: wide ? "210px" : "150px",
      sortable: true,
      sort: sort === "code" ? "ascending" : "descending",
      cell: (p) => <CodeText code={p.code} />,
      csv: [{ label: "Code", value: (p) => p.code }],
      skeleton: (i) => <Bone w={90 - ((i * 17) % 30)} h={10} />,
    },
    {
      id: "discount",
      label: "Discount",
      width: "96px",
      cell: (p) => <Discount p={p} />,
      skeleton: () => <Bone w={44} h={11} />,
    },
    {
      id: "applies",
      label: "Applies to",
      minWidth: 200,
      cell: (p) => (
        <span className={TWO}>
          <span className="truncate" title={appliesText(p)}>
            {appliesText(p)}
          </span>
          <small className={SUB}>{appliesSub(p)}</small>
        </span>
      ),
      skeleton: (i) => <Bone w={170 - ((i * 31) % 70)} h={10} />,
    },
    {
      id: "valid",
      label: "Valid",
      width: "200px",
      ...(wide ? {} : { width: undefined, minWidth: 170 }),
      cell: (p) =>
        wide ? (
          <span className="truncate tabular-nums">{validText(p)}</span>
        ) : (
          <span className={TWO}>
            <span className="truncate tabular-nums">{validText(p)}</span>
            <small className={SUB} title={appliesText(p)}>
              {appliesText(p)}
            </small>
          </span>
        ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={140} h={10} />
          {!wide && <Bone w={80} h={8} />}
        </span>
      ),
    },
    {
      id: "uses",
      label: "Uses",
      width: "76px",
      cell: (p) => (
        <span className="flex justify-center">
          <Uses p={p} />
        </span>
      ),
      csv: [{ label: "Uses", value: (p) => (p.maxUses == null ? String(p.uses) : `${p.uses} / ${p.maxUses}`) }],
      skeleton: () => (
        <span className="flex justify-center">
          <Bone w={18} h={18} r={9} />
        </span>
      ),
    },
    {
      id: "active",
      label: "Active",
      width: "84px",
      cell: (p) => active(p),
      csv: [{ label: "Active", value: (p) => (p.active ? "Yes" : "No") }],
      skeleton: () => <Bone w={32} h={18} r={9} />,
    },
    // Owner: no Status column (the Active switch says it; Valid shows the dates). Old saved column
    // prefs with "status" are dropped by the table (normalizeOrder / normalizeHidden keep known ids only).
  ];
  const by = (id: string) => all.find((c) => c.id === id)!;
  // Owner: Uses comes first (right after the details arrow), then Code.
  if (wide) return [by("uses"), ...all.filter((c) => c.id !== "uses")];
  // Tablets: Uses · Code · Discount · Active in view, then Valid (with Applies to under it).
  return [by("uses"), by("code"), by("discount"), by("active"), by("valid")];
}

// ---------------- the page ----------------

type Filters = { search: string; status: PromoStatus[]; appliesTo: PromoAppliesFilter | ""; sort: PromoSort };
const START: Filters = { search: "", status: [], appliesTo: "", sort: "code" };
const APPLIES_OPTIONS: { value: PromoAppliesFilter; label: string }[] = [
  { value: "all", label: "All products" },
  { value: "products", label: "Chosen products" },
  { value: "categories", label: "Chosen categories" },
  { value: "none", label: "Transfers only" },
  { value: "transfers", label: "Works on transfers" },
];

/**
 * Products › Promo codes (design/batch-17 b01–b10, t01–t05): the standard table (Code · Discount ·
 * Applies to · Valid · Uses · Active · ⋯; no Status column, owner), search + Status (with counts) and Applies-to filters,
 * pager, a right sheet to create and edit, the row menu. Phones: cards. `loading` = the skeleton
 * (loading.tsx), the same frame with bones.
 */
export function PromoView({ loading, search = "" }: { loading?: boolean; /** ?search=: the list starts searched for it. */ search?: string }) {
  const router = useRouter();
  const canEdit = useCan("products.edit");
  const [f, setF] = useState<Filters>(() => ({ ...START, search: search.toUpperCase() }));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PromoPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [chip, setChip] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const tid = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++tid.current, text }), []);
  const [sheet, setSheet] = useState<{ key: number; edit: PromoCode | null; copyOf: PromoCode | null } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [tint, setTint] = useState<string | null>(null);
  const seq = useRef(0);

  const query = useMemo(() => ({ search: f.search, status: f.status, appliesTo: f.appliesTo ? [f.appliesTo] : [], sort: f.sort, page, size: PROMO_PAGE_SIZE }), [f, page]);
  // The query the rows on screen belong to: a newer query = loading again (busy, owner).
  const [shownKey, setShownKey] = useState("");
  const queryKey = JSON.stringify(query);
  const load = useCallback(() => {
    const n = ++seq.current;
    const key = JSON.stringify(query);
    return promoApi.list(query).then(
      (p) => {
        if (n !== seq.current) return;
        setData(p);
        setShownKey(key);
        setFailed(null);
      },
      (e) => {
        if (n !== seq.current) return;
        setFailed(errorMessage(e));
      }
    );
  }, [query]);
  useEffect(() => {
    if (loading) return;
    void load();
  }, [load, loading]);
  useEffect(() => {
    if (!tint) return;
    const t = setTimeout(() => setTint(null), 2000);
    return () => clearTimeout(t);
  }, [tint]);

  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(1);
  };
  const openSheet = (edit: PromoCode | null, copyOf: PromoCode | null = null) => {
    setSheet((s) => ({ key: (s?.key ?? 0) + 1, edit, copyOf }));
    setSheetOpen(true);
  };
  const onSaved = (p: PromoCode, created: boolean) => {
    say(created ? `${p.code} is created.` : `${p.code} is saved.`);
    setTint(p.id);
    void load();
  };
  const run = (p: PromoCode, a: RowAct) => {
    if (a === "edit") openSheet(p);
    else if (a === "duplicate") openSheet(null, p);
    else if (a === "bookings") router.push(`/bookings?promoCode=${encodeURIComponent(p.code)}`);
    else if (a === "copy")
      void navigator.clipboard.writeText(p.code).then(
        () => say(`${p.code} copied.`),
        () => say("Could not copy. Try again.")
      );
  };

  const filtered = Boolean(f.search || f.status.length || f.appliesTo);
  const rows = loading || !data ? null : data.items;
  const newButton = canEdit ? (
    <Tip label="New promo code">
      <Button onClick={() => openSheet(null)} className="max-md:size-11 max-md:px-0" aria-label="New promo code">
        {ic(Isx.Add, "size-4", "Linear")}
        <span className="max-md:sr-only">New promo code</span>
      </Button>
    </Tip>
  ) : undefined;

  const message = loading ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconOffline />}
      title="Could not load the promo codes"
      text="The server did not answer. Your filters are kept."
      action={
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : data && data.items.length === 0 ? (
    filtered ? (
      <TableMessage
        icon={<IconNoMatch />}
        title="No promo code matches"
        text="Try another search or filter."
        action={
          <Button variant="outline" size="sm" onClick={() => set({ ...START, sort: f.sort })}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <TableMessage
        icon={ic(Isx.TicketDiscount, "size-5")}
        title="No promo codes yet"
        text="Create a code like SUMMER10. Customers type it on the booking form to get money off."
        action={
          canEdit ? (
            <Button size="sm" onClick={() => openSheet(null)}>
              {ic(Isx.Add, "size-4", "Linear")}
              New promo code
            </Button>
          ) : undefined
        }
      />
    )
  ) : undefined;

  const counts = data?.counts;
  // Phone and desktop toolbars each have the chips: their own ids, so only the one clicked opens.
  const statusChip = (id: string) => (
    <Chip
      label="Status"
      value={f.status.length ? (f.status.length === 1 ? PROMO_STATUS_LABEL[f.status[0]] : `${f.status.length} statuses`) : undefined}
      onRemove={() => set({ status: [] })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <div className="flex flex-col">
          {PROMO_STATUSES.map((s) => {
            const on = f.status.includes(s);
            return (
              <label key={s} className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 hover:bg-muted has-focus-visible:bg-muted">
                <input type="checkbox" checked={on} onChange={() => set({ status: on ? f.status.filter((x) => x !== s) : [...f.status, s] })} className="size-4 accent-primary" />
                <PromoBadge status={s} />
                <span className="ml-auto text-[calc(var(--aw-px)*12)] text-muted-foreground tabular-nums">{counts ? counts[s] : "–"}</span>
              </label>
            );
          })}
          <span aria-hidden className="my-1 h-px bg-border" />
          <Button variant="ghost" size="sm" className="self-start" disabled={!f.status.length} onClick={() => set({ status: [] })}>
            Clear
          </Button>
        </div>
      }
    />
  );
  const appliesChip = (id: string) => (
    <Chip
      label="Applies to"
      value={f.appliesTo ? APPLIES_OPTIONS.find((o) => o.value === f.appliesTo)?.label : undefined}
      onRemove={() => set({ appliesTo: "" })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={APPLIES_OPTIONS}
          value={f.appliesTo}
          placeholder="Applies to"
          onPick={(v) => {
            setChip(null);
            set({ appliesTo: v as PromoAppliesFilter });
          }}
        />
      }
    />
  );
  const toolbar = (
    <>
      <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Search codes" className="w-[calc(var(--aw-px)*270)] max-lg:w-[calc(var(--aw-px)*190)]" />
      {statusChip("status")}
      {appliesChip("applies")}
      {filtered && (
        <button type="button" onClick={() => set({ ...START, sort: f.sort })} className="ml-1 rounded-sm text-xs font-medium whitespace-nowrap text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Clear all
        </button>
      )}
    </>
  );
  const pager = <Pager page={page} pageSize={PROMO_PAGE_SIZE} total={failed ? 0 : (data?.totalItems ?? 0)} noun={["code", "codes"]} href={() => "#"} onPage={setPage} loading={loading || !data} />;
  const wide = useWide();
  const active = useCallback((p: PromoCode) => <ActiveSwitch p={p} canEdit={canEdit} say={say} onSaved={() => void load()} />, [canEdit, say, load]);
  const cols = useMemo(() => columns(f.sort, wide, active), [f.sort, wide, active]);
  const details = (stacked: boolean) =>
    function renderPromoDetails(p: PromoCode) {
      return <PromoDetails p={p} canEdit={canEdit} onEdit={(x) => openSheet(x)} stacked={stacked} />;
    };

  return (
    <>
      <PageHeader title="Promo codes" description="Codes customers type on the booking forms to get money off." action={newButton} />
      {/* Phones: cards (the table is desktop and tablet). */}
      <div className="space-y-3 md:hidden">
        <div className="flex gap-2">
          <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Search codes" className="h-11 min-w-0 flex-1 text-sm" />
          <ReloadButton phone action={load} disabled={loading || !data} />
        </div>
        <div className="flex flex-wrap gap-2">
          {statusChip("status-phone")}
          {appliesChip("applies-phone")}
        </div>
        <BusyList busy={Boolean(data) && !failed && shownKey !== queryKey}>{message ?? <PhoneCards rows={rows} canEdit={canEdit} active={active} details={details(true)} run={run} />}</BusyList>
        {data && data.totalItems > PROMO_PAGE_SIZE && pager}
      </div>
      <div className="flex min-h-0 flex-1 flex-col max-md:hidden">
        <DataTable<PromoCode>
          busy={Boolean(data) && !failed && shownKey !== queryKey}
          tableId={TABLE_ID}
          label="Promo codes"
          columns={cols}
          rows={message ? [] : rows}
          rowKey={(p) => p.id}
          message={message}
          renderDetails={details(false)}
          rowClickOpens
          rowFaded={(p) => p.status === "expired" || p.status === "off"}
          rowTint={(p) => p.id === tint}
          renderRowActions={(p) => <RowMenu p={p} canEdit={canEdit} run={run} />}
          onSort={() => set({ sort: f.sort === "code" ? "-code" : "code" })}
          filters={toolbar}
          onReload={load}
          footer={pager}
          rowHeight={{ comfortable: 52, compact: 44 }}
        />
      </div>
      {sheet && <PromoSheet key={sheet.key} open={sheetOpen} onOpenChange={setSheetOpen} edit={sheet.edit} copyOf={sheet.copyOf} onSaved={onSaved} />}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

/** Phones: one card per code (code + discount, applies to, valid, uses, the Active switch); a tap opens its details (like Users). */
function PhoneCards({ rows, canEdit, active, details, run }: { rows: PromoCode[] | null; canEdit: boolean; active: (p: PromoCode) => ReactNode; details: (p: PromoCode) => ReactNode; run: (p: PromoCode, a: RowAct) => void }) {
  const [opened, setOpened] = useState<string | null>(null);
  if (!rows)
    return (
      <ul className="space-y-2.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="rounded-[calc(var(--radius)*1.2)] border">
            <span className="flex flex-col gap-2.5 p-3.5">
              <span className="flex justify-between">
                <Bone w={110} h={22} r={6} />
                <Bone w={44} h={14} />
              </span>
              <Bone w="70%" h={10} />
              <Bone w="50%" h={10} />
            </span>
            <span className="flex items-center justify-between border-t px-3.5 py-2">
              <Bone w={44} h={10} />
              <Bone w={32} h={18} r={9} />
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="space-y-2.5">
      {rows.map((p) => {
        const open = opened === p.id;
        return (
          <li key={p.id} className={cn("relative rounded-[calc(var(--radius)*1.2)] border bg-card", open && "bg-muted/40")}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpened(open ? null : p.id)}
              className={cn("flex w-full flex-col gap-2 p-3.5 pr-12 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", (p.status === "expired" || p.status === "off") && "*:opacity-60")}
            >
              <span className="flex min-w-0 items-center gap-2">
                <CodeText code={p.code} inButton />
                <Discount p={p} />
              </span>
              <span className="min-w-0 text-[calc(var(--aw-px)*13)]">
                <span className="block truncate">{appliesText(p)}</span>
                <small className={SUB}>{appliesSub(p)}</small>
              </span>
              <span className="flex items-end justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-[calc(var(--aw-px)*12.5)] tabular-nums">{validText(p)}</span>
                </span>
                <Uses p={p} inButton />
              </span>
            </button>
            <span className="absolute top-2.5 right-2.5">
              <RowMenu p={p} canEdit={canEdit} run={run} />
            </span>
            <div className="flex items-center gap-2 border-t px-3.5 py-2 text-[calc(var(--aw-px)*12.5)]">
              <span className="text-muted-foreground">Active</span>
              <span className="ml-auto">{active(p)}</span>
            </div>
            {open && <div className="border-t">{details(p)}</div>}
          </li>
        );
      })}
    </ul>
  );
}
