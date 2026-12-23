"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import * as Isx from "iconsax-react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconNoMatch, IconOffline, IconRefresh } from "@/components/app/data-table/dt-icons";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Pager } from "@/components/app/data-table/pager";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { useCan } from "@/components/app/permissions";
import { ReloadButton } from "@/components/app/reload-button";
import { SearchBox } from "@/components/app/users/user-filters";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { eur, timeText } from "@/lib/bookings";
import { LEAD_PAGE_SIZE, LEAD_STATUSES, LEAD_STATUS_LABEL, leadPeople, leadsApi, type BookingLead, type LeadContact, type LeadPage, type LeadStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";
import { IconMail, IconUnfinished, IconWhatsapp, Thumb, phoneText, received, tripDay, waLink } from "./parts";

const TABLE_ID = "booking-leads";
const TWO = "flex min-w-0 flex-col gap-0.5 leading-tight";
const SUB = "truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const ic = (Icon: unknown, className = "size-4") => {
  const C = Icon as React.ComponentType<{ variant: "Bulk"; color: string; className?: string; "aria-hidden"?: boolean }>;
  return <C variant="Bulk" color="currentColor" aria-hidden className={cn("shrink-0", className)} />;
};
const stampFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca" });
type Open = Exclude<LeadStatus, "CONVERTED">;

/** "Step 2 · trip chosen" / "Step 3 · their details". */
const stepText = (l: BookingLead) => (l.lastStep === 3 ? "Step 3 · details" : "Step 2 · trip");
const tripText = (l: BookingLead) => [l.date ? tripDay(l.date) : null, l.date ? timeText(l.time) : null, leadPeople(l)].filter(Boolean).join(" · ");
const SAFETY: Record<string, string> = { child_seat: "Child seat", booster: "Booster seat" };
/** "Child seat × 1 · 1 add-on · pickup later": what they picked besides tickets. */
const choicesText = (l: BookingLead) => {
  const c = l.choices;
  if (!c) return "";
  const extras = (c.extras ?? []).filter((x) => x.quantity > 0);
  return [
    ...(c.safety ?? []).filter((x) => x.quantity > 0).map((x) => `${SAFETY[x.kind] ?? x.kind} × ${x.quantity}`),
    extras.length ? (extras.length === 1 && extras[0].name ? extras[0].name : `${extras.length} add-on${extras.length === 1 ? "" : "s"}`) : null,
    c.pickup === "later" ? "pickup later" : null,
  ]
    .filter(Boolean)
    .join(" · ");
};
/** WhatsApp text: a short hello about the trip they chose. */
const hello = (l: BookingLead) =>
  `Hello${l.fullName ? ` ${l.fullName.split(/[\s,]/)[0]}` : ""}, this is ${"Atlas Wings"}. You started a booking for ${l.product.name}${l.date ? ` on ${tripDay(l.date)}` : ""}. Can we help you finish it?`;

/** WhatsApp + email links (or "No contact"). */
function ContactLinks({ l }: { l: BookingLead }) {
  if (!l.phone && !l.email) return <span className={SUB}>No contact</span>;
  const btn = "inline-grid size-7 shrink-0 place-items-center rounded-(--radius-control) border outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5";
  return (
    <span className="flex items-center gap-1.5">
      {l.phone && (
        <TableTip label={`WhatsApp ${phoneText(l.phone)}`}>
          <a href={waLink(l.phone, hello(l))} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${l.fullName ?? "the client"}`} className={cn(btn, "text-emerald-700 dark:text-emerald-400")}>
            <IconWhatsapp />
          </a>
        </TableTip>
      )}
      {l.email && (
        <TableTip label={`Email ${l.email}`}>
          <a href={`mailto:${l.email}?subject=${encodeURIComponent(`Your booking: ${l.product.name}`)}`} aria-label={`Email ${l.fullName ?? "the client"}`} className={cn(btn, "text-muted-foreground hover:text-foreground")}>
            <IconMail />
          </a>
        </TableTip>
      )}
    </span>
  );
}

/** Wide screens (≥ 1100px): the full order. Tablets: who and what to do first (Client · Status · Contact), then the trip. */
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
const NARROW_ORDER = ["client", "status", "contact", "trip", "total", "captured", "step"];

function columns(canEdit: boolean, setStatus: (l: BookingLead, s: Open) => void, wide = true): DataTableColumn<BookingLead>[] {
  const all: DataTableColumn<BookingLead>[] = [
    {
      id: "captured",
      label: "Captured",
      width: "112px",
      csv: [{ label: "Captured", value: (l) => stampFmt.format(new Date(l.createdAt)).replace(",", "") }],
      cell: (l) => (
        <span className={TWO}>
          <b className="font-medium whitespace-nowrap">{received(l.createdAt)}</b>
          <small className={cn(SUB, "tabular-nums")}>{stampFmt.format(new Date(l.createdAt)).replace(",", "")}</small>
        </span>
      ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={60} h={10} />
          <Bone w={80} h={8} />
        </span>
      ),
    },
    {
      id: "trip",
      label: "Trip",
      minWidth: 240,
      csv: [
        { label: "Product", value: (l) => l.product.name },
        { label: "Option", value: (l) => l.optionName ?? "" },
        { label: "Trip", value: (l) => tripText(l) },
        { label: "Choices", value: (l) => choicesText(l) },
      ],
      cell: (l) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <Thumb url={null} />
          <span className={TWO}>
            <Truncate text={[l.product.name, l.optionName].filter(Boolean).join(" · ")} className="font-medium" />
            <Truncate text={[tripText(l) || "No date yet", choicesText(l)].filter(Boolean).join(" · ")} className={SUB} />
          </span>
        </span>
      ),
      skeleton: (i) => (
        <span className="flex items-center gap-2.5">
          <Bone w={36} h={36} r={8} />
          <span className="flex flex-col gap-1.5">
            <Bone w={180 - ((i * 13) % 50)} h={10} />
            <Bone w={120} h={8} />
          </span>
        </span>
      ),
    },
    {
      id: "total",
      label: "Est. total",
      width: "92px",
      csv: [{ label: "Estimated total", value: (l) => (l.estimatedTotal != null ? eur(l.estimatedTotal) : "") }],
      cell: (l) => <span className="block text-right font-semibold tabular-nums">{l.estimatedTotal != null ? eur(l.estimatedTotal) : "—"}</span>,
      skeleton: () => <Bone w={40} h={10} className="ml-auto" />,
    },
    {
      id: "client",
      label: "Client",
      minWidth: 220,
      csv: [
        { label: "Name", value: (l) => l.fullName ?? "" },
        { label: "Email", value: (l) => l.email ?? "" },
        { label: "Phone", value: (l) => (l.phone ? phoneText(l.phone) : "") },
      ],
      cell: (l) =>
        l.fullName || l.email || l.phone ? (
          <span className={TWO}>
            <Truncate text={l.fullName ?? "No name"} className={cn("font-medium", !l.fullName && "text-muted-foreground")} />
            <Truncate text={[l.email, l.phone ? phoneText(l.phone) : null].filter(Boolean).join(" · ") || "No contact"} className={SUB} />
          </span>
        ) : (
          <span className={TWO}>
            <span className="text-muted-foreground">No contact</span>
            <small className={SUB}>Left before their details</small>
          </span>
        ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={110} h={10} />
          <Bone w={150} h={8} />
        </span>
      ),
    },
    {
      id: "step",
      label: "Last step",
      width: "128px",
      csv: [{ label: "Last step", value: stepText }],
      cell: (l) => <span className={cn("whitespace-nowrap", l.lastStep === 3 ? "" : "text-muted-foreground")}>{stepText(l)}</span>,
      skeleton: () => <Bone w={90} h={10} />,
    },
    {
      id: "status",
      label: "Status",
      width: "158px",
      csv: [{ label: "Status", value: (l) => LEAD_STATUS_LABEL[l.status] }],
      cell: (l) =>
        canEdit && l.status !== "CONVERTED" ? (
          // The select's own clicks never open anything else in the row.
          <span onClick={(e) => e.stopPropagation()}>
            <OptionSelect
              label={`Status of ${l.fullName ?? "this client"}`}
              value={l.status}
              onChange={(v) => setStatus(l, v as Open)}
              options={LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))}
              className={cn("h-[calc(var(--aw-px)*28)] w-[calc(var(--aw-px)*136)] text-xs", l.status === "NEW" && "border-amber-500/50 bg-amber-500/[0.08]")}
            />
          </span>
        ) : (
          <span className="text-xs">{LEAD_STATUS_LABEL[l.status]}</span>
        ),
      skeleton: () => <Bone w={120} h={26} r={6} />,
    },
    {
      id: "contact",
      label: "Contact",
      width: "100px",
      cell: (l) => <ContactLinks l={l} />,
      skeleton: () => (
        <span className="flex gap-1.5">
          <Bone w={28} h={28} r={6} />
          <Bone w={28} h={28} r={6} />
        </span>
      ),
    },
  ];
  if (wide) return all;
  return NARROW_ORDER.map((id) => all.find((c) => c.id === id)!).map((c) => (c.id === "client" ? { ...c, minWidth: 170 } : c.id === "trip" ? { ...c, minWidth: 200 } : c));
}

type Filters = { search: string; status: Open | ""; contact: LeadContact };
const START: Filters = { search: "", status: "", contact: "" };
const CONTACT_OPTIONS = [
  { value: "yes", label: "Has a phone or email" },
  { value: "no", label: "No contact" },
];

/**
 * Bookings › Unfinished bookings (batch 21): clients who chose a trip on the booking form (step 2) and left
 * before sending. The owner decides who to contact: status (New / Contacted / Not contacting), WhatsApp and
 * email links, delete one or several. Sent requests leave the list. `loading` = the skeleton (loading.tsx).
 */
export function LeadsView({ loading }: { loading?: boolean }) {
  const canEdit = useCan("bookings.edit");
  const [f, setF] = useState<Filters>(START);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<LeadPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [chip, setChip] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [del, setDel] = useState<BookingLead[] | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  // A new id per toast without a ref (the columns get `say` through setStatus).
  const say = useCallback((text: ReactNode) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text })), []);
  const seq = useRef(0);
  const query = useMemo(() => ({ status: f.status, search: f.search, contact: f.contact, page, size: LEAD_PAGE_SIZE }), [f, page]);
  const load = useCallback(() => {
    const n = ++seq.current;
    return leadsApi.list(query).then(
      (p) => {
        if (n !== seq.current) return;
        setData(p);
        setFailed(null);
      },
      (e) => n === seq.current && setFailed(errorMessage(e))
    );
  }, [query]);
  useEffect(() => {
    if (loading) return;
    void load();
  }, [load, loading]);
  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(1);
    setPicked(new Set());
  };
  const setStatus = useCallback(
    (l: BookingLead, s: Open) => {
      if (s === l.status) return;
      // At once in the row; back if the server says no.
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === l.id ? { ...x, status: s } : x)) } : d));
      leadsApi.setStatus(l.id, s).then(
        () => {
          say(`${l.fullName ?? "Client"}: ${LEAD_STATUS_LABEL[s]}.`);
          // The Status filter's counts follow (no reload: the row stays where it is).
          setData((d) => (d?.counts ? { ...d, counts: { ...d.counts, [l.status]: Math.max(0, (d.counts[l.status] ?? 1) - 1), [s]: (d.counts[s] ?? 0) + 1 } } : d));
        },
        (e) => {
          setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === l.id ? { ...x, status: l.status } : x)) } : d));
          say(errorMessage(e));
        }
      );
    },
    [say]
  );
  const wide = useWide();
  const cols = useMemo(() => columns(canEdit, setStatus, wide), [canEdit, setStatus, wide]);
  const filtered = Boolean(f.search || f.status || f.contact);
  const rows = loading || !data ? null : data.items;
  const counts = data?.counts;

  const message = loading ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconOffline />}
      title="Could not load the unfinished bookings"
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
      <TableMessage icon={<IconNoMatch />} title="Nothing matches" text="Try another search or filter." action={<Button variant="outline" size="sm" onClick={() => set(START)}>Clear filters</Button>} />
    ) : (
      <TableMessage icon={<IconUnfinished />} title="No unfinished bookings" text="When a client chooses a trip on the booking form and leaves before sending, they show here." />
    )
  ) : undefined;

  const statusChip = (id: string) => (
    <Chip
      key={id}
      label="Status"
      value={f.status ? LEAD_STATUS_LABEL[f.status] : undefined}
      onRemove={() => set({ status: "" })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={LEAD_STATUSES.map((s) => ({ value: s, label: `${LEAD_STATUS_LABEL[s]}${counts?.[s] != null ? ` · ${counts[s]}` : ""}` }))}
          value={f.status}
          placeholder="Status"
          onPick={(v) => {
            setChip(null);
            set({ status: v as Open });
          }}
        />
      }
    />
  );
  const contactChip = (id: string) => (
    <Chip
      key={id}
      label="Contact"
      value={f.contact ? CONTACT_OPTIONS.find((o) => o.value === f.contact)?.label : undefined}
      onRemove={() => set({ contact: "" })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={CONTACT_OPTIONS}
          value={f.contact}
          placeholder="Contact"
          onPick={(v) => {
            setChip(null);
            set({ contact: v as LeadContact });
          }}
        />
      }
    />
  );
  const pickedRows = (data?.items ?? []).filter((l) => picked.has(l.id));
  const bulk =
    canEdit && picked.size > 0 ? (
      <Button variant="outline" size="sm" className="h-[calc(var(--aw-px)*30)] text-destructive hover:text-destructive" onClick={() => setDel(pickedRows)}>
        {ic(Isx.Trash, "size-3.5")}
        Delete selected ({picked.size})
      </Button>
    ) : undefined;
  const pager = <Pager page={page} pageSize={LEAD_PAGE_SIZE} total={failed ? 0 : (data?.totalItems ?? 0)} noun={["unfinished booking", "unfinished bookings"]} href={() => "#"} onPage={setPage} loading={loading || !data} />;

  return (
    <>
      {/* A sub-page of Bookings: the back link like the Archive. */}
      <div className="mb-6 min-w-0 space-y-1">
        <Link href="/bookings" className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:text-[calc(var(--aw-px)*14)]">
          {ic(Isx.ArrowLeft2, "size-3.5")}
          Bookings
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Unfinished bookings</h1>
        <p className="text-sm text-muted-foreground">Clients who chose a trip on the booking form but did not send it. Contact them if you want.</p>
      </div>
      {/* Phones: cards. */}
      <div className="space-y-3 md:hidden">
        <div className="flex gap-2">
          <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Name, email or phone" className="h-11 min-w-0 flex-1 text-sm" />
          <ReloadButton phone action={load} disabled={loading || !data} />
        </div>
        <div className="flex flex-wrap gap-2">
          {statusChip("status-phone")}
          {contactChip("contact-phone")}
        </div>
        {message ?? <LeadCards rows={rows} canEdit={canEdit} setStatus={setStatus} onDelete={(l) => setDel([l])} />}
        {data && data.totalItems > LEAD_PAGE_SIZE && pager}
      </div>
      <div className="flex min-h-0 flex-1 flex-col max-md:hidden">
        <DataTable<BookingLead>
          tableId={TABLE_ID}
          label="Unfinished bookings"
          columns={cols}
          rows={message ? [] : rows}
          rowKey={(l) => l.id}
          message={message}
          rowFaded={(l) => l.status === "NOT_CONTACTING"}
          rowClassName={(l) => (l.status === "NEW" ? "[&>td]:bg-amber-500/[0.05]" : undefined)}
          renderRowActions={
            canEdit
              ? (l) => (
                  <TableTip label="Delete" side="left">
                    <button
                      type="button"
                      aria-label={`Delete the unfinished booking of ${l.fullName ?? "this client"}`}
                      onClick={() => setDel([l])}
                      className="inline-grid size-7 place-items-center rounded-(--radius-control) text-muted-foreground opacity-60 outline-none group-hover/row:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {ic(Isx.Trash, "size-4")}
                    </button>
                  </TableTip>
                )
              : undefined
          }
          selection={canEdit ? { selected: picked, onChange: setPicked } : undefined}
          filters={
            <>
              <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Name, email or phone" className="w-[calc(var(--aw-px)*260)] max-lg:w-[calc(var(--aw-px)*190)]" />
              {statusChip("status")}
              {contactChip("contact")}
            </>
          }
          actions={bulk}
          onReload={load}
          footer={pager}
          rowHeight={{ comfortable: 58, compact: 48 }}
        />
      </div>
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        destructive
        title={del && del.length > 1 ? `Delete ${del.length} unfinished bookings?` : "Delete this unfinished booking?"}
        description={del && del.length > 1 ? "They leave the list for everyone. This can't be undone." : `${del?.[0]?.fullName ?? "The client"}'s trip choice leaves the list. This can't be undone.`}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          if (!del) return;
          await leadsApi.removeMany(del.map((l) => l.id));
          say(del.length > 1 ? `${del.length} unfinished bookings deleted.` : "Unfinished booking deleted.");
          setPicked(new Set());
          void load();
        }}
      />
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

/** Phones: one card per lead. */
function LeadCards({ rows, canEdit, setStatus, onDelete }: { rows: BookingLead[] | null; canEdit: boolean; setStatus: (l: BookingLead, s: Open) => void; onDelete: (l: BookingLead) => void }) {
  if (!rows)
    return (
      <ul className="space-y-2.5" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="space-y-2.5 rounded-(--radius) border p-3.5">
            <Bone w="60%" h={12} />
            <Bone w="80%" h={10} />
            <Bone w="40%" h={10} />
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="space-y-2.5">
      {rows.map((l) => (
        <li key={l.id} className={cn("space-y-2 rounded-(--radius) border bg-card p-3.5", l.status === "NEW" && "border-amber-500/30 bg-amber-500/[0.06]", l.status === "NOT_CONTACTING" && "opacity-60")}>
          <span className="flex items-start justify-between gap-2">
            <span className={TWO}>
              <b className="truncate font-semibold">{l.product.name}</b>
              <small className={SUB}>{tripText(l)}</small>
            </span>
            <b className="shrink-0 tabular-nums">{l.estimatedTotal != null ? eur(l.estimatedTotal) : ""}</b>
          </span>
          <span className={cn(TWO, "text-sm")}>
            <span className="truncate">{l.fullName ?? <span className="text-muted-foreground">No name</span>}</span>
            <small className={SUB}>{[l.email, l.phone ? phoneText(l.phone) : null].filter(Boolean).join(" · ") || "No contact"} · {stepText(l)} · {received(l.createdAt)}</small>
          </span>
          <span className="flex items-center gap-2">
            {canEdit ? (
              <OptionSelect label="Status" value={l.status} onChange={(v) => setStatus(l, v as Open)} options={LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))} className="h-10 min-w-0 flex-1 text-sm" />
            ) : (
              <span className="flex-1 text-sm">{LEAD_STATUS_LABEL[l.status]}</span>
            )}
            <ContactLinks l={l} />
            {canEdit && (
              <Button variant="outline" size="icon" aria-label="Delete" className="size-10 text-muted-foreground hover:text-destructive" onClick={() => onDelete(l)}>
                {ic(Isx.Trash, "size-4")}
              </Button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
