"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { ConfigSheet, FIELD, Field, Section, SheetAlert } from "@/components/app/config/sheet-kit";
import {
  ConfigFilterBar,
  ConfigPhone,
  count,
  IconCloudCross,
  IconEdit,
  IconSearchStatus,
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
import { ApiError, errorMessage } from "@/lib/api";
import { byName, colourName, DEFAULT_LABEL_COLOUR, LABEL_COLOURS, LABEL_NAME_MAX, labelsApi, type LabelColour, type LabelItem } from "@/lib/labels";
import { IconLabels, IconTrash } from "./icons";
import { ColourDot, ColourPicker, LabelChip } from "./labels";
import { useLoad } from "./parts";

const TITLE = "Labels";
const DESCRIPTION = "Small coloured tags on products, like Best seller or New. A product can have many.";
const FILTERS: FilterSpec<LabelItem>[] = [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (l) => (l.active ? "on" : "off") },
  {
    id: "colour",
    label: "Colour",
    options: LABEL_COLOURS.map((c) => ({ value: c, label: colourName(c), icon: <ColourDot colour={c} /> })),
    value: (l) => l.colour,
  },
];
const SORTS = {
  name: (l: LabelItem) => l.name,
  colour: (l: LabelItem) => LABEL_COLOURS.indexOf(l.colour),
  products: (l: LabelItem) => l.productCount,
  status: (l: LabelItem) => (l.active ? 0 : 1),
};
const search = (l: LabelItem) => l.name;
const noun: [string, string] = ["label", "labels"];
const products = (n: number) => `${count(n)} ${n === 1 ? "product" : "products"}`;

/**
 * Workspace › Products › Labels (design/labels): the shared table, like Categories and
 * Vehicle classes (search, filters, pager, Reload, phone cards). Name (the chip) ·
 * Colour · Products · Active (OFF asks; products keep it) · ⋯ Edit, Delete.
 * Buttons follow the permissions: labels.create, labels.edit, labels.delete.
 */
export function LabelsView({ loading: forceLoading }: { loading?: boolean }) {
  const can = useCanMany({ create: "labels.create", edit: "labels.edit", remove: "labels.delete" });
  const labels = useLoad(() => (forceLoading ? new Promise<LabelItem[]>(() => {}) : labelsApi.list()));
  const [sheet, setSheet] = useState<{ open: boolean; item: LabelItem | null; n: number }>({ open: false, item: null, n: 0 });
  const [asking, setAsking] = useState<LabelItem | null>(null);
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
      lockedReason={can.edit ? null : "You can't change labels."}
      confirmTitle={`Turn off ${l.name}?`}
      confirmText={`It stays on the ${products(l.productCount)} that have it, but can't be added again. You can turn it on again.`}
      save={async (on) => {
        const saved = await labelsApi.setActive(l.id, on);
        labels.setData((x) => x?.map((y) => (y.id === l.id ? { ...y, ...saved } : y)) ?? x);
      }}
      onText={`${l.name} is on.`}
      offText={`${l.name} is off.`}
      say={say}
    />
  );
  const menu = (l: LabelItem): MenuItem[] => [
    ...(can.edit ? [{ label: "Edit", icon: <IconEdit />, onClick: () => open(l) }] : []),
    ...(can.edit && can.remove ? ["separator" as const] : []),
    ...(can.remove ? [{ label: "Delete", icon: <IconTrash />, destructive: true, onClick: () => setAsking(l) }] : []),
  ];
  const hasMenu = can.edit || can.remove;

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

  const newButton = can.create ? <MainButton label="New label" onClick={() => open(null)} /> : undefined;
  const busy = labels.loading;
  const message = busy ? undefined : labels.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load labels"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={labels.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : list && list.length === 0 ? (
    <TableMessage icon={<IconLabels />} title="No labels yet" text={can.create ? "Add your first label, like Best seller." : "Labels will show here."} action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No label matches"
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
      <PageHeader title={TITLE} description={DESCRIPTION} action={newButton} />
      <DataTable
        tableId="products-labels"
        label="Labels"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(l) => l.id}
        message={message}
        renderRowActions={hasMenu ? (l) => <RowMenu name={l.name} items={menu(l)} /> : undefined}
        rowFaded={(l) => !l.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search labels" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={labels.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={labels.refresh}
      />
      <ConfigPhone
        onReload={labels.refresh}
        table={table}
        filters={FILTERS}
        placeholder="Search labels"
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
          })) ?? null
        }
      />
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={asking.productCount > 0 ? `Remove from ${products(asking.productCount)}?` : `Delete “${asking.name}”?`}
          description={
            asking.productCount > 0
              ? `“${asking.name}” is on ${products(asking.productCount)}. Deleting it removes it from them. This can't be undone.`
              : "No product has it. This can't be undone."
          }
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          destructive
          onConfirm={async () => {
            const l = asking;
            const res = await labelsApi.remove(l.id);
            labels.setData((x) => x?.filter((y) => y.id !== l.id) ?? x);
            const n = res?.removedFromProducts ?? 0;
            say(n > 0 ? `${l.name} is deleted and removed from ${products(n)}.` : `${l.name} is deleted.`);
          }}
        />
      )}
      <LabelSheet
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

function LabelSheet({ open, onOpenChange, item, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; item: LabelItem | null; onSaved: (l: LabelItem, text: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [colour, setColour] = useState<LabelColour>(item?.colour ?? DEFAULT_LABEL_COLOUR);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const clean = name.trim();
    setError(null);
    if (!clean) {
      setNameError("Enter a name.");
      return;
    }
    if (clean.length > LABEL_NAME_MAX) {
      setNameError(`Use ${LABEL_NAME_MAX} characters or fewer.`);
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
        ? await labelsApi.update(item.id, { ...(clean !== item.name ? { name: clean } : {}), ...(colour !== item.colour ? { colour } : {}) })
        : await labelsApi.create({ name: clean, colour });
      onSaved(saved, item ? `${clean} is saved.` : `${clean} is created.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "label_name_taken") setNameError("A label with this name already exists.");
      else setError(errorMessage(err));
    }
    setPending(false);
  }
  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? "Edit label" : "New label"}
      sub={item ? item.name : "Add a new label"}
      pending={pending}
      submitLabel={item ? "Save changes" : "Create label"}
      pendingLabel={item ? "Saving…" : "Creating…"}
      onSubmit={submit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        <Field id="lb-name" label="Name" help={`Each label has its own name. ${LABEL_NAME_MAX} characters at most.`} error={nameError}>
          <Input
            id="lb-name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Best seller"
            maxLength={LABEL_NAME_MAX}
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
        <LabelChip label={{ name: name.trim() || "Label name", colour }} className="max-w-full" />
      </Section>
    </ConfigSheet>
  );
}
