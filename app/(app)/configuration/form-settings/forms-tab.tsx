"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/app/page-ui";
import { ConfigSheet, FIELD, Field, Section, SheetAlert } from "@/components/app/config/sheet-kit";
import { effectiveForm, walk } from "@/components/app/config/category-tree";
import { ConfigFilterBar, ConfigPhone, day, detailsGrid, HEAD, KV, IconCloudCross, IconEdit, IconForm, IconLogB, IconSearchStatus, MainButton, PAGE_SIZE, RowMenu, SMALL, useClientTable, type FilterSpec, type MenuItem } from "@/components/app/config/kit";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { FillPage } from "@/components/app/data-table/fill-page";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { IconDanger } from "@/components/app/icons";
import { useCanMany } from "@/components/app/permissions";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { Tip } from "@/components/app/tip";
import { useLoad } from "@/components/app/products/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, api, errorMessage } from "@/lib/api";
import { bookingFormsApi, FORM_DESCRIPTION_MAX, FORM_KEY, FORM_KEY_MAX, FORM_NAME_MAX, setBookingFormsCache, type BookingFormItem } from "@/lib/booking-forms";
import { actionLogUrl, CONFIG_PATHS, toList, type Category } from "@/lib/config";
import { formatDateTime } from "@/lib/users";
import { cn } from "@/lib/utils";
import { FormSettingsView } from "./form-settings-view";
import { preloadTransfer, TransferTab } from "./transfer-tab";
import { announceFormActive, FormActiveSwitch, subscribeFormActive, transferOnRefused, useFormActiveListener } from "./form-active";
import { TAB_LABELS, tabOf, type Tab } from "./parts";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { Textarea } from "@/components/app/textarea";

// Configuration › Form settings (batch-5 §5, batch-9 §3): Users-style tabs Settings | Forms (?tab=forms).
// Forms: a real data table like the other lists. Name, Key, URL (opens in a new tab), Categories (the
// count, a link to Categories filtered on it), Active (asks first when categories use it), Updated.
// "New form" sheet; row menu Edit / Show in action log (owner rule: no Delete). The row arrow opens its
// details (like Users): the form's facts and Edit, which opens its settings sheet.



export function FormSettingsTabs({ initialTab, initial }: { initialTab: Tab; initial: unknown }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // The address can change without a tab click (the "Form settings" breadcrumb, back / forward): the tab follows ?tab=.
  const urlTab = tabOf(useSearchParams().get("tab"));
  const [seenUrlTab, setSeenUrlTab] = useState(urlTab);
  if (urlTab !== seenUrlTab) {
    setSeenUrlTab(urlTab);
    setTab(urlTab);
  }
  // Owner (31 Dec): the open tab is the last breadcrumb; "Form settings" links to the page's first tab.
  usePageCrumbs([{ label: TAB_LABELS[tab] }]);
  const pick = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t !== "general") url.searchParams.set("tab", t);
    else url.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  };
  const tabs = (
    <Tabs value={tab} onValueChange={(v) => v !== tab && pick(v as Tab)} className="mb-4 shrink-0 max-md:mb-3">
      <TabsList
        data-aw-control
        aria-label="Forms, general settings, booking form or transfer form"
        className="rounded-(--radius-control) border bg-muted/50 p-0.5 group-data-[orientation=horizontal]/tabs:h-[calc(var(--aw-px)*30)] max-md:w-full max-md:group-data-[orientation=horizontal]/tabs:h-11"
      >
        {(["forms", "general", "booking", "transfer"] as const).map((k) => [k, TAB_LABELS[k]] as const).map(([k, label]) => (
          <TabsTrigger
            key={k}
            value={k}
            className="h-full rounded-[max(0px,calc(var(--radius-control)-calc(var(--aw-px)*3)))] px-2.5 py-0 text-xs font-normal text-muted-foreground data-active:font-semibold max-md:text-[calc(var(--aw-px)*13)] dark:data-active:border-transparent dark:data-active:bg-background"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
  // General settings + Booking form are one settings page (one draft, one save bar), split in two
  // tabs; it stays mounted (its draft and saved values survive a switch). Forms mounts only while shown (it is a
  // full-height table page; a hidden one would lock scrolling), but opens at once from the last list (cache),
  // which is fetched in the background as soon as the page opens.
  // Transfer form: a settings page like Settings, so once opened it stays mounted (its draft survives a switch).
  const [transferSeen, setTransferSeen] = useState(initialTab === "transfer");
  if (tab === "transfer" && !transferSeen) setTransferSeen(true);
  useEffect(() => {
    void loadForms();
    void loadCategories();
    void preloadTransfer();
  }, []);
  return (
    <>
      <div className={tab === "general" || tab === "booking" ? "contents" : "hidden"}>
        <FormSettingsView initial={initial} tabs={tabs} part={tab === "booking" ? "booking" : "general"} visible={tab === "general" || tab === "booking"} />
      </div>
      {tab === "forms" && <FormsTab tabs={tabs} />}
      {transferSeen && (
        <div className={tab === "transfer" ? "contents" : "hidden"}>
          <TransferTab tabs={tabs} visible={tab === "transfer"} />
        </div>
      )}
    </>
  );
}

// The last lists seen (this browser tab): the Forms tab shows them at once, then asks again.
const cache: { forms: BookingFormItem[] | null; categories: Category[] | null } = { forms: null, categories: null };
/** The saved help WhatsApp number (null = none): the Turn off question warns without one. */
const loadHelpNumber = () =>
  api<{ help?: { whatsappNumber?: string | null } | null }>("/config/form-settings")
    .then((s) => s?.help?.whatsappNumber || null)
    .catch(() => "unknown");
// The cached list follows an on/off from the Transfer form tab too (the table opens from it).
subscribeFormActive((key, on) => {
  cache.forms = cache.forms?.map((x) => (x.key === key ? { ...x, active: on } : x)) ?? null;
});
/** The two public forms (design/form-off): their switch closes the form to new requests. */
const PUBLIC_FORMS = new Set(["booking", "transfer"]);
const loadForms = () => bookingFormsApi.list().then((l) => (cache.forms = l));
const loadCategories = () =>
  api<unknown>(CONFIG_PATHS.categories)
    .then((d) => (cache.categories = toList<Category>(d)))
    .catch(() => cache.categories ?? ([] as Category[]));

const categoriesWord = (n: number) => `${n} ${n === 1 ? "category" : "categories"}`;
const hostOf = (url?: string | null) => (url ? url.replace(/^https?:\/\//, "").replace(/\/$/, "") : "");
const FILTERS: FilterSpec<BookingFormItem>[] = [{ id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (f) => (f.active ? "on" : "off") }];
const SORTS = { name: (f: BookingFormItem) => f.name, key: (f: BookingFormItem) => f.key, status: (f: BookingFormItem) => (f.active ? 0 : 1), updated: (f: BookingFormItem) => f.updatedAt ?? "" };
const search = (f: BookingFormItem) => `${f.name} ${f.key} ${f.url ?? ""} ${f.description ?? ""}`;
const noun: [string, string] = ["form", "forms"];

function KeyChip({ k }: { k: string }) {
  return <span className="inline-flex h-5 max-w-full items-center truncate rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted px-[calc(var(--aw-px)*7)] font-mono text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]">{k}</span>;
}
function UrlLink({ url }: { url?: string | null }) {
  if (!url) return <span className="text-muted-foreground">—</span>;
  return (
    <Tip label={`Open ${hostOf(url)} in a new tab`}>
      <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex min-w-0 items-center gap-1.5 hover:underline">
        <svg aria-hidden viewBox="0 0 24 24" className="size-3.5 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
        <Truncate text={hostOf(url)} />
      </a>
    </Tip>
  );
}

function FormsTab({ tabs }: { tabs: ReactNode }) {
  const router = useRouter();
  const may = useCanMany({ edit: "form-settings.edit", log: "action-log.view" });
  const forms = useLoad(loadForms, [], cache.forms);
  // The server's count when it sends one; else counted from the categories (the form each one really uses).
  const categories = useLoad(loadCategories, [], cache.categories);
  const [sheet, setSheet] = useState<{ open: boolean; item: BookingFormItem | null; n: number }>({ open: false, item: null, n: 0 });
  const [toast, setToast] = useState<ToastData | null>(null);
  const say = (text: ReactNode) => setToast({ id: Date.now(), text });
  const countOf = (f: BookingFormItem) => {
    if (typeof f.categoryCount === "number") return f.categoryCount;
    const roots = categories.data ?? [];
    let n = 0;
    walk(roots, (c) => {
      if (effectiveForm(roots, c.id).key === f.key) n += 1;
    });
    return n;
  };
  const changed = (f: BookingFormItem) => {
    forms.setData((l) => (l ? (l.some((x) => x.key === f.key) ? l.map((x) => (x.key === f.key ? { ...x, ...f } : x)) : [...l, f]) : l));
    setBookingFormsCache(null);
  };
  const help = useLoad(loadHelpNumber, []);
  /** Why the transfer form could not turn on (the server's reasons in plain words), or null. */
  const [refused, setRefused] = useState<ReactNode>(null);
  // The Transfer form tab saved its on/off: the row follows (one value, design/form-off).
  useFormActiveListener((key, on) => {
    forms.setData((l) => l?.map((x) => (x.key === key ? { ...x, active: on } : x)) ?? l);
    if (key === "transfer" && on) setRefused(null);
  });
  const table = useClientTable({ rows: forms.data, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "name", dir: "asc" } });
  const open = (item: BookingFormItem | null) => setSheet((s) => ({ open: true, item, n: s.n + 1 }));
  const catCell = (f: BookingFormItem) => {
    if (categories.loading && typeof f.categoryCount !== "number") return <Bone w={70} h={10} />;
    const n = countOf(f);
    return n ? (
      <Link href={`/products/categories?form=${encodeURIComponent(f.key)}`} onClick={(e) => e.stopPropagation()} className="tabular-nums underline-offset-2 hover:underline">
        {categoriesWord(n)}
      </Link>
    ) : (
      <span className="text-muted-foreground tabular-nums">{categoriesWord(0)}</span>
    );
  };
  const activeSwitch = (f: BookingFormItem) => {
    const n = countOf(f);
    // No WhatsApp number saved: the texts don't promise a WhatsApp button.
    const noNumber = !help.loading && help.data === null;
    if (PUBLIC_FORMS.has(f.key))
      return (
        <FormActiveSwitch
          key={`${f.key}:${f.active}`}
          value={f.active}
          label={`${f.name} active`}
          lockedReason={may.edit ? null : "You can't change the forms."}
          title={`Turn off the ${f.name}?`}
          text={`Clients can't send new requests. ${noNumber ? "They see a message." : "They see a message and your WhatsApp button."} Payments already started can finish.`}
          warning={
            noNumber ? (
              <>
                No WhatsApp number is saved, so clients get no WhatsApp button.{" "}
                <a href="/configuration/form-settings?tab=general#help" className="font-medium underline underline-offset-2">
                  Add one in General settings
                </a>
                .
              </>
            ) : undefined
          }
          save={async (on) => {
            if (f.key === "transfer") setRefused(null);
            const saved = await bookingFormsApi.setActive(f.key, on);
            changed(saved);
            announceFormActive(f.key, saved.active ?? on);
          }}
          onText={`The ${f.name} is on. Clients can send requests again.`}
          offText={`The ${f.name} is off. ${noNumber ? "Clients see a message." : "Clients see the WhatsApp message."}`}
          failText={
            f.key === "transfer"
              ? (err, on) => {
                  if (!on) return errorMessage(err);
                  // Refused turn-on: the switch went back; what is missing stays on the page (not a toast).
                  setRefused(transferOnRefused(err));
                  return null;
                }
              : undefined
          }
          say={say}
        />
      );
    return (
      <PopoverSwitch
        key={`${f.key}:${f.active}`}
        value={f.active}
        label={`${f.name} active`}
        lockedReason={may.edit ? null : "You can't change the forms."}
        confirmTitle={`Turn off ${f.name}?`}
        confirmText={n > 0 ? `${categoriesWord(n)} will be hidden from the forms. You can turn it on again.` : "No category uses it. You can turn it on again."}
        save={async (on) => changed(await bookingFormsApi.setActive(f.key, on))}
        onText={`${f.name} is on.`}
        offText={`${f.name} is off.`}
        say={say}
      />
    );
  };
  // Owner rule: no Delete anywhere in the back office; the Active switch turns a form off.
  const menu = (f: BookingFormItem): MenuItem[] => [
    ...(may.edit ? [{ label: "Edit", icon: <IconEdit />, onClick: () => open(f) }] : []),
    ...(may.log ? [{ label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(f.key)) }] : []),
  ];
  /** The opened row (Users look): the form's facts, then Edit (its settings sheet). No delete here. */
  const details = (stacked: boolean) =>
    function renderForm(f: BookingFormItem) {
      const none = <span className="text-muted-foreground">—</span>;
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Form" className="min-w-0">
            <h3 className={HEAD}>Form</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="min-w-0 truncate font-medium">{f.name}</dd>
              <dt className="text-muted-foreground">Description</dt>
              <dd className="min-w-0 truncate">{f.description || none}</dd>
              <dt className="text-muted-foreground">Form key</dt>
              <dd className="min-w-0">
                <KeyChip k={f.key} />
              </dd>
              <dt className="text-muted-foreground">Link</dt>
              <dd className="min-w-0">{f.url ? <UrlLink url={f.url} /> : none}</dd>
              <dt className="text-muted-foreground">Categories</dt>
              <dd className="min-w-0">{catCell(f)}</dd>
            </dl>
          </section>
          <section aria-label="Status" className="min-w-0">
            <h3 className={HEAD}>Status</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Active</dt>
              <dd>{f.active ? "On · customers can book on it" : <span className="text-muted-foreground">Off · its categories are hidden</span>}</dd>
              <dt className="text-muted-foreground">Last change</dt>
              <dd className="tabular-nums">
                {f.updatedAt ? formatDateTime(f.updatedAt) : none}
                {f.updatedAt && f.updatedBy?.name && <span className="text-muted-foreground"> by {f.updatedBy.name}</span>}
              </dd>
            </dl>
            {may.edit && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => open(f)}>
                  <IconEdit />
                  Edit
                </Button>
              </div>
            )}
          </section>
        </div>
      );
    };

  const columns: DataTableColumn<BookingFormItem>[] = [
    {
      id: "name",
      label: "Name",
      sortable: true,
      sort: table.sortOf("name"),
      minWidth: 220,
      cell: (f, { compact }) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <IconForm className="size-4 text-muted-foreground" />
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={f.name} className="font-medium" />
            {!compact && f.description && <Truncate text={f.description} className={SMALL} />}
          </span>
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*6)]">
          <Bone w={110 - ((i * 13) % 30)} h={10} />
          {!compact && <Bone w={190 - ((i * 23) % 50)} h={8} />}
        </span>
      ),
    },
    { id: "key", label: "Key", width: "130px", sortable: true, sort: table.sortOf("key"), cell: (f) => <KeyChip k={f.key} />, skeleton: () => <Bone w={60} h={18} r={6} /> },
    { id: "url", label: "URL", width: "220px", cell: (f) => <UrlLink url={f.url} />, skeleton: () => <Bone w={140} h={10} /> },
    { id: "categories", label: "Categories", width: "130px", cell: catCell, skeleton: () => <Bone w={70} h={10} /> },
    { id: "status", label: "Active", width: "96px", sortable: true, sort: table.sortOf("status"), cell: activeSwitch, skeleton: () => <Bone w={36} h={20} r={10} /> },
    { id: "updated", label: "Updated", width: "130px", sortable: true, sort: table.sortOf("updated"), cell: (f) => <span className="text-muted-foreground tabular-nums">{day(f.updatedAt)}</span>, skeleton: () => <Bone w={70} h={10} /> },
  ];
  const newButton = may.edit ? <MainButton label="New form" onClick={() => open(null)} /> : undefined;
  const busy = forms.loading;
  const message = busy ? undefined : forms.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load the forms"
      text={forms.error}
      action={
        <Button variant="outline" size="sm" onClick={forms.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : forms.data && forms.data.length === 0 ? (
    <TableMessage icon={<IconForm />} title="No forms yet" text="Add the first booking form, like the Booking form." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No form matches"
      text="Try another search or filter."
      action={
        <Button variant="outline" size="sm" onClick={table.clear}>
          Clear filters
        </Button>
      }
    />
  ) : undefined;
  const reload = () => Promise.all([forms.refresh(), categories.refresh()]);
  return (
    <FillPage>
      <PageHeader title="Form settings" description="Settings for every booking form, and the booking forms." action={newButton} />
      {tabs}
      {refused && (
        <p role="alert" className="mb-3 flex items-start gap-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-destructive">
          <IconDanger className="mt-px size-4 shrink-0" />
          <span>{refused}</span>
        </p>
      )}
      <DataTable
        tableId="config-booking-forms"
        label="Forms"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(f) => f.key}
        message={message}
        renderRowActions={(f) => (menu(f).length ? <RowMenu name={f.name} items={menu(f)} /> : null)}
        renderDetails={details(false)}
        rowClickOpens
        rowFaded={(f) => !f.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search name, key or URL" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={forms.error ? 0 : table.total} noun={noun} href={(p) => `?tab=forms&page=${p}`} onPage={table.setPage} loading={busy} />}
        onReload={reload}
      />
      <ConfigPhone
        onReload={reload}
        table={table}
        filters={FILTERS}
        placeholder="Search name, key or URL"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((f) => ({
            key: f.key,
            faded: !f.active,
            topText: f.name,
            top: <Truncate text={f.name} />,
            status: activeSwitch(f),
            line: f.description || undefined,
            meta: (
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                <KeyChip k={f.key} />
                <UrlLink url={f.url} />
                {catCell(f)}
              </span>
            ),
            menu: menu(f).length ? <RowMenu name={f.name} items={menu(f)} /> : null,
            details: details(true)(f),
          })) ?? null
        }
      />
      <FormSheet
        key={`s${sheet.n}`}
        open={sheet.open}
        onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
        item={sheet.item}
        count={sheet.item ? countOf(sheet.item) : 0}
        taken={(forms.data ?? []).map((f) => f.key)}
        onSaved={(f, created) => {
          changed(f);
          say(created ? `${f.name} is created.` : `${f.name} is saved.`);
        }}
      />
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </FillPage>
  );
}

/** New / Edit form (batch-9): key (new only, fixed after), name, description, URL, active. */
function FormSheet({
  open,
  onOpenChange,
  item,
  count,
  taken,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  item: BookingFormItem | null;
  count: number;
  taken: string[];
  onSaved: (f: BookingFormItem, created: boolean) => void;
}) {
  const edit = Boolean(item);
  const [key, setKey] = useState(item?.key ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [url, setUrl] = useState(item?.url ?? "https://");
  const [active, setActive] = useState(item?.active ?? true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<{ key?: string; name?: string; url?: string }>({});
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const clean = { key: key.trim(), name: name.trim(), description: description.trim(), url: url.trim() };
    const next: typeof errs = {};
    if (!edit && !FORM_KEY.test(clean.key)) next.key = `Small letters, numbers and - only, 2 to ${FORM_KEY_MAX}.`;
    else if (!edit && taken.includes(clean.key)) next.key = "Another form already uses this key.";
    if (!clean.name) next.name = "Enter a name.";
    else if (clean.name.length > FORM_NAME_MAX) next.name = `Use ${FORM_NAME_MAX} characters or fewer.`;
    if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(clean.url)) next.url = "Enter the site's address, like https://book.atlaswings.ma.";
    setErrs(next);
    if (Object.keys(next).length) return;
    setPending(true);
    setError(null);
    try {
      const body = { name: clean.name, description: clean.description, url: clean.url.replace(/\/$/, ""), active };
      const saved = item ? await bookingFormsApi.update(item.key, body) : await bookingFormsApi.create({ ...body, key: clean.key });
      onSaved(saved, !item);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "booking_form_key_taken") setErrs({ key: "Another form already uses this key." });
      else if (err instanceof ApiError && err.code === "invalid_booking_form" && Array.isArray(err.data?.reasons)) {
        // "url: an https address like …" → under the URL box; the others in the alert.
        const reasons = err.data.reasons as string[];
        const on = (f: string) => reasons.find((r) => r.startsWith(`${f}:`))?.replace(/^[a-z]+: /, "");
        setErrs({ key: on("key"), name: on("name"), url: on("url") });
        setError(`Could not save. ${reasons.join(", ")}`);
      } else setError(errorMessage(err));
    }
    setPending(false);
  }
  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={<IconForm />}
      title={edit ? "Edit form" : "New form"}
      sub={item ? item.name : "A booking form served on its own site."}
      pending={pending}
      submitLabel={edit ? "Save changes" : "Create form"}
      pendingLabel={edit ? "Saving…" : "Creating…"}
      onSubmit={submit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        {/* Owner: Name and the Active switch on one row (the switch at the end, with its label). Phones: stacked. */}
        <div className="flex items-start gap-4 max-sm:flex-col max-sm:items-stretch">
          <div className="min-w-0 flex-1">
            <Field id="bf-name" label="Name" help={`Shown on the form. ${FORM_NAME_MAX} characters at most.`} error={errs.name}>
              <Input id="bf-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={FORM_NAME_MAX + 10} placeholder="e.g. Booking form" autoFocus={!edit} autoComplete="off" readOnly={pending} aria-invalid={errs.name ? true : undefined} className={FIELD} />
            </Field>
          </div>
          <div className="shrink-0">
            <Field id="bf-active" label="Active">
              <span className="flex h-9 items-center gap-2 max-md:h-11">
                <Switch id="bf-active" checked={active} onCheckedChange={setActive} disabled={pending} />
                <span className="text-sm">{active ? "On" : "Off"}</span>
              </span>
            </Field>
          </div>
        </div>
        {!active && (
          <p className="-mt-1 text-xs text-muted-foreground">
            {item?.active && count > 0 ? `${categoriesWord(count)} will be hidden from the forms while it is off.` : "Off: the categories that use it are hidden from the forms."}
          </p>
        )}
        <Field id="bf-key" label="Key" help={edit ? "The key can't change after the form is created." : `Small letters, numbers and -. It can't change later.`} error={errs.key}>
          <Input id="bf-key" value={key} onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, FORM_KEY_MAX))} placeholder="e.g. booking" readOnly={pending || edit} disabled={edit} autoComplete="off" aria-invalid={errs.key ? true : undefined} className={cn(FIELD, "font-mono")} />
        </Field>
        <Field id="bf-url" label="URL" help="The site that serves this form." error={errs.url}>
          <Input id="bf-url" value={url} onChange={(e) => setUrl(e.target.value.trim())} maxLength={200} inputMode="url" placeholder="https://book.atlaswings.ma" autoComplete="off" readOnly={pending} aria-invalid={errs.url ? true : undefined} className={FIELD} />
        </Field>
        <Field id="bf-desc" label="Short description" help={`Optional. One line, ${FORM_DESCRIPTION_MAX} characters at most.`}>
          <Textarea
            id="bf-desc"
            rows={2}
            value={description}
            maxLength={FORM_DESCRIPTION_MAX}
            readOnly={pending}
            onChange={(e) => setDescription(e.target.value.replace(/\n/g, " "))}
            className="min-h-16 w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          />
        </Field>
      </Section>
    </ConfigSheet>
  );
}
