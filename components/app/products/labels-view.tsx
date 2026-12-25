"use client";

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ConfigSheet, FIELD, Field, Section, SheetAlert } from "@/components/app/config/sheet-kit";
import {
  ConfigFilterBar,
  ConfigPhone,
  count,
  day,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconEdit,
  IconSearchStatus,
  KV,
  MainButton,
  PAGE_SIZE,
  RowMenu,
  useClientTable,
  type FilterSpec,
  type MenuItem,
} from "@/components/app/config/kit";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { useCanMany } from "@/components/app/permissions";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, errorMessage } from "@/lib/api";
import { byName, colourName, DEFAULT_LABEL_COLOUR, isHexColour, LABEL_COLOURS, TAG_KINDS, tagApi, type LabelColour, type LabelItem, type TagColour, type TagKind } from "@/lib/labels";
import { IconLabels } from "./icons";
import { ColourDot, ColourPicker, LabelChip } from "./labels";
import { useLoad } from "./parts";

const FILTERS: FilterSpec<LabelItem>[] = [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (l) => (l.active ? "on" : "off") },
  {
    id: "colour",
    label: "Colour",
    options: [...LABEL_COLOURS.map((c) => ({ value: c, label: colourName(c), icon: <ColourDot colour={c} /> })), { value: "custom", label: "Custom" }],
    value: (l) => (isHexColour(l.colour) ? "custom" : l.colour),
  },
];
const SORTS = {
  name: (l: LabelItem) => l.name,
  colour: (l: LabelItem) => (isHexColour(l.colour) ? LABEL_COLOURS.length : LABEL_COLOURS.indexOf(l.colour as LabelColour)),
  products: (l: LabelItem) => l.productCount,
  status: (l: LabelItem) => (l.active ? 0 : 1),
};
const search = (l: LabelItem) => l.name;
const products = (n: number) => `${count(n)} ${n === 1 ? "product" : "products"}`;

/**
 * Workspace › Products › Labels (design/labels): the shared table, like Categories and
 * Vehicle classes (search, filters, pager, Reload, phone cards). Name (the chip) ·
 * Colour · Products · Active (OFF asks; products keep it) · ⋯ Edit (owner rule: no Delete).
 * Buttons follow the permissions: labels.create, labels.edit.
 */
export function LabelsView({ loading: forceLoading, kind = "labels", tabs }: { loading?: boolean; /** batch-5 §4: Labels or Destinations (the same page). */ kind?: TagKind; /** The Labels | Destinations tabs, under the header. */ tabs?: ReactNode }) {
  const K = TAG_KINDS[kind];
  const api = tagApi(kind);
  const noun: [string, string] = [K.one, K.many];
  const can = useCanMany({ create: `${K.perm}.create`, edit: `${K.perm}.edit` });
  const labels = useLoad(() => (forceLoading ? new Promise<LabelItem[]>(() => {}) : api.list()), [kind]);
  const [sheet, setSheet] = useState<{ open: boolean; item: LabelItem | null; n: number }>({ open: false, item: null, n: 0 });
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  const open = (item: LabelItem | null) => setSheet((s) => ({ open: true, item, n: s.n + 1 }));
  const list = labels.data;
  const table = useClientTable({ rows: list, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "name", dir: "asc" } });

  const activeSwitch = (l: LabelItem) => (
    <PopoverSwitch
      key={`${l.id}:${l.active}`}
      value={l.active}
      label={`${l.name} active`}
      lockedReason={can.edit ? null : `You can't change ${K.many}.`}
      confirmTitle={`Turn off ${l.name}?`}
      confirmText={`It stays on the ${products(l.productCount)} that have it, but can't be added again. You can turn it on again.`}
      save={async (on) => {
        const saved = await api.setActive(l.id, on);
        labels.setData((x) => x?.map((y) => (y.id === l.id ? { ...y, ...saved } : y)) ?? x);
      }}
      onText={`${l.name} is on.`}
      offText={`${l.name} is off.`}
      say={say}
    />
  );
  // Owner rule: no Delete anywhere in the back office; the Active switch turns one off.
  const menu = (l: LabelItem): MenuItem[] => [...(can.edit ? [{ label: "Edit", icon: <IconEdit />, onClick: () => open(l) }] : [])];
  const hasMenu = can.edit;

  const columns: DataTableColumn<LabelItem>[] = [
    {
      id: "name",
      label: "Name",
      minWidth: 220,
      sortable: true,
      sort: table.sortOf("name"),
      cell: (l) => (
        <span className="flex min-w-0 items-center">
          <LabelChip label={l} className="max-w-full" />
        </span>
      ),
      skeleton: (i) => <Bone w={96 - ((i * 17) % 40)} h={20} r={6} />,
    },
    {
      id: "colour",
      label: "Colour",
      width: "150px",
      sortable: true,
      sort: table.sortOf("colour"),
      cell: (l) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <ColourDot colour={l.colour} />
          {colourName(l.colour)}
        </span>
      ),
      skeleton: (i) => (
        <span className="flex items-center gap-2">
          <Bone w={10} h={10} r={5} />
          <Bone w={44 - ((i * 7) % 14)} h={10} />
        </span>
      ),
    },
    {
      id: "products",
      label: "Products",
      width: "130px",
      sortable: true,
      sort: table.sortOf("products"),
      cell: (l) => <span className="whitespace-nowrap tabular-nums">{products(l.productCount)}</span>,
      skeleton: () => <Bone w={64} h={10} />,
    },
    { id: "status", label: "Active", width: "96px", sortable: true, sort: table.sortOf("status"), cell: activeSwitch, skeleton: () => <Bone w={36} h={20} r={10} /> },
  ];

  // Show details (owner: like Categories, the ▸ in its own column on the left): what the row can't fit.
  const details = (stacked: boolean) =>
    function renderLabel(l: LabelItem) {
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label={`This ${K.one}`} className="min-w-0">
            <h3 className={HEAD}>This {K.one}</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Looks like</dt>
              <dd className="flex min-w-0">
                <LabelChip label={l} className="max-w-full" />
              </dd>
              <dt className="text-muted-foreground">Colour</dt>
              <dd className="inline-flex min-w-0 items-center gap-2">
                <ColourDot colour={l.colour} />
                {colourName(l.colour)}
              </dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd>{l.active ? "On" : "Off: it stays on its products, but can't be added again"}</dd>
            </dl>
          </section>
          <section aria-label="Use" className="min-w-0">
            <h3 className={HEAD}>Use</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Products</dt>
              <dd className="tabular-nums">{products(l.productCount)}</dd>
              <dt className="text-muted-foreground">Added</dt>
              <dd className="tabular-nums">{day(l.createdAt)}</dd>
              <dt className="text-muted-foreground">Last change</dt>
              <dd className="tabular-nums">{day(l.updatedAt)}</dd>
            </dl>
          </section>
        </div>
      );
    };

  const newButton = can.create ? <MainButton label={`New ${K.one}`} onClick={() => open(null)} /> : undefined;
  const busy = labels.loading;
  const message = busy ? undefined : labels.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title={`Could not load ${K.many}`}
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={labels.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : list && list.length === 0 ? (
    <TableMessage icon={<IconLabels />} title={`No ${K.many} yet`} text={can.create ? `Add your first ${K.one}, like ${K.example}.` : `${K.Many} will show here.`} action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title={`No ${K.one} matches`}
      text="Try another search or filter."
      action={
        <Button variant="outline" size="sm" onClick={table.clear}>
          Clear filters
        </Button>
      }
    />
  ) : undefined;

  return (
    <>
      <PageHeader title="Labels & destinations" description={K.description} action={newButton} />
      {tabs}
      <DataTable
        tableId={`products-${kind}`}
        label={K.Many}
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(l) => l.id}
        message={message}
        renderDetails={details(false)}
        renderRowActions={hasMenu ? (l) => <RowMenu name={l.name} items={menu(l)} /> : undefined}
        rowFaded={(l) => !l.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder={`Search ${K.many}`} />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={labels.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={labels.refresh}
      />
      <ConfigPhone
        onReload={labels.refresh}
        table={table}
        filters={FILTERS}
        placeholder={`Search ${K.many}`}
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((l) => ({
            key: l.id,
            faded: !l.active,
            topText: l.name,
            top: <LabelChip label={l} className="max-w-full" />,
            status: activeSwitch(l),
            meta: (
              <span className="flex min-w-0 flex-1 items-center gap-2 py-2 text-muted-foreground">
                <ColourDot colour={l.colour} />
                {colourName(l.colour)} · {products(l.productCount)}
              </span>
            ),
            menu: hasMenu ? <RowMenu name={l.name} items={menu(l)} /> : null,
            details: details(true)(l),
          })) ?? null
        }
      />
      <LabelSheet
        kind={kind}
        key={sheet.n}
        open={sheet.open}
        onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
        item={sheet.item}
        onSaved={(saved, text) => {
          labels.setData((l) => (l ? (l.some((x) => x.id === saved.id) ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved].sort(byName)) : l));
          say(text);
        }}
      />
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

function LabelSheet({ kind, open, onOpenChange, item, onSaved }: { kind: TagKind; open: boolean; onOpenChange: (o: boolean) => void; item: LabelItem | null; onSaved: (l: LabelItem, text: string) => void }) {
  const K = TAG_KINDS[kind];
  const api = tagApi(kind);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [colour, setColour] = useState<TagColour>(item?.colour ?? DEFAULT_LABEL_COLOUR);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const clean = name.trim();
    setError(null);
    if (!clean) {
      setNameError("Enter a name.");
      return;
    }
    if (clean.length > K.nameMax) {
      setNameError(`Use ${K.nameMax} characters or fewer.`);
      return;
    }
    setNameError(null);
    if (item && clean === item.name && colour === item.colour) {
      onOpenChange(false);
      return;
    }
    setPending(true);
    try {
      const saved = item
        ? await api.update(item.id, { ...(clean !== item.name ? { name: clean } : {}), ...(colour !== item.colour ? { colour } : {}) })
        : await api.create({ name: clean, colour });
      onSaved(saved, item ? `${clean} is saved.` : `${clean} is created.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === K.taken) setNameError(`A ${K.one} with this name already exists.`);
      else setError(errorMessage(err));
    }
    setPending(false);
  }
  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? `Edit ${K.one}` : `New ${K.one}`}
      sub={item ? item.name : `Add a new ${K.one}`}
      pending={pending}
      submitLabel={item ? "Save changes" : `Create ${K.one}`}
      pendingLabel={item ? "Saving…" : "Creating…"}
      onSubmit={submit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        <Field id="lb-name" label="Name" help={`Each ${K.one} has its own name. ${K.nameMax} characters at most.`} error={nameError}>
          <Input
            id="lb-name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`e.g. ${K.example}`}
            maxLength={K.nameMax}
            autoFocus={!item}
            autoComplete="off"
            readOnly={pending}
            aria-invalid={nameError ? true : undefined}
            className={FIELD}
          />
        </Field>
        <Field id="lb-colour" label="Colour" help="How the chip looks on the products.">
          <ColourPicker id="lb-colour" value={colour} onChange={setColour} disabled={pending} />
        </Field>
      </Section>
      <Section title="Preview">
        <LabelChip label={{ name: name.trim() || `${K.One} name`, colour }} className="max-w-full" />
      </Section>
    </ConfigSheet>
  );
}

/**
 * Products › Labels & destinations (batch-5 §4): Users-style tabs Labels | Destinations (?tab=);
 * switching swaps the whole page (toolbar, table, actions). Each tab shows only with its view key.
 */
export function TagsPage({ initial, show, loading }: { initial: TagKind; show: Record<TagKind, boolean>; loading?: boolean }) {
  const [tab, setTab] = useState<TagKind>(initial);
  const pick = (t: TagKind) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "destinations") url.searchParams.set("tab", t);
    else url.searchParams.delete("tab");
    url.searchParams.delete("page");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  };
  const kinds = (["labels", "destinations"] as TagKind[]).filter((k) => show[k]);
  const tabs =
    kinds.length > 1 ? (
      <Tabs value={tab} onValueChange={(v) => v !== tab && pick(v as TagKind)} className="mb-3 shrink-0 max-md:mb-2.5">
        <TabsList
          data-aw-control
          aria-label="Labels or destinations"
          className="rounded-(--radius-control) border bg-muted/50 p-0.5 group-data-[orientation=horizontal]/tabs:h-[calc(var(--aw-px)*30)] max-md:w-full max-md:group-data-[orientation=horizontal]/tabs:h-11"
        >
          {kinds.map((k) => (
            <TabsTrigger
              key={k}
              value={k}
              className="h-full gap-1.5 rounded-[max(0px,calc(var(--radius-control)-calc(var(--aw-px)*3)))] px-2.5 py-0 text-xs font-normal text-muted-foreground data-active:font-semibold max-md:text-[calc(var(--aw-px)*13)] dark:data-active:border-transparent dark:data-active:bg-background"
            >
              {TAG_KINDS[k].Many}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    ) : null;
  return <LabelsView key={tab} kind={tab} tabs={tabs} loading={loading} />;
}
