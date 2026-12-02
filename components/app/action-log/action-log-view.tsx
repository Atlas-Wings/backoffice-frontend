"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/app/data-table/data-table";
import { Pager } from "@/components/app/data-table/pager";
import { TableMessage } from "@/components/app/data-table/parts";
import { IconDocument, IconNoMatch, IconOffline, IconRefresh } from "@/components/app/data-table/dt-icons";
import { Button } from "@/components/ui/button";
import type { AuditEntry } from "@/lib/audit";
import { auditColumns } from "./cells";
import { EntryDetails } from "./details";
import { FilterChips } from "./filters";
import { activeFilterCount, NO_FILTERS, PAGE_SIZE, pageUrl, TABLE_ID, type AuditFilters, type Person } from "./model";
import { PhoneList } from "./phone-list";

export type ActionLogViewProps = {
  isOwner: boolean;
  /** null with `failed` = the backend did not answer. */
  entries: AuditEntry[] | null;
  total: number;
  page: number;
  filters: AuditFilters;
  people: Person[];
  /** id -> name, also for removed users found in the entries. */
  names: Record<string, string>;
  failed?: boolean;
  /** loading.tsx: the real frame with skeleton rows. */
  loading?: boolean;
};

// The row to open from a copied link ("…#e-<id>"). Empty on the server.
const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const readHash = () => (window.location.hash.startsWith("#e-") ? window.location.hash.slice(3) : "");

/** The Action log: filter chips, the standard table (desktop) and cards (phone). */
export function ActionLogView({
  isOwner,
  entries,
  total,
  page,
  filters,
  people,
  names,
  failed,
  loading,
}: ActionLogViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const linked = useSyncExternalStore(subscribeHash, readHash, () => "");
  // The link opened its row once: take the hash off (replace), so Back and coming back show it closed.
  useEffect(() => {
    if (linked) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, [linked]);
  const busy = Boolean(loading || pending);

  const go = useCallback((url: string) => startTransition(() => router.push(url, { scroll: false })), [router]);
  const onFilters = (next: AuditFilters) => go(pageUrl(next));
  const users = useMemo(() => people.map((p) => ({ value: p.id, label: p.name })), [people]);
  const peopleById = useMemo(() => Object.fromEntries(people.map((p) => [p.id, p])), [people]);
  const columns = useMemo(() => auditColumns(names), [names]);
  const filtered = activeFilterCount(filters);

  const details = (stacked: boolean) =>
    function renderEntryDetails(entry: AuditEntry) {
      return (
    <EntryDetails
      entry={entry}
      names={names}
      people={peopleById}
      stacked={stacked}
    />
      );
    };

  const message = busy ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconOffline />}
      title="Could not load the action log"
      text="The server did not answer. Your filters are kept."
      action={
        <Button variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : entries && entries.length === 0 ? (
    filtered > 0 ? (
      <TableMessage
        icon={<IconNoMatch />}
        title="No action matches"
        text={`Try other filters or dates. ${filtered} ${filtered === 1 ? "filter is" : "filters are"} on.`}
        action={
          <Button variant="outline" size="sm" onClick={() => onFilters(NO_FILTERS)}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <TableMessage
        icon={<IconDocument />}
        title="No actions yet"
        text={
          isOwner
            ? "Actions show here as people use the back office."
            : "Operations (bookings, payments…) will show here when those modules arrive."
        }
      />
    )
  ) : undefined;

  const rows = busy ? null : entries;
  // The pager is always at the bottom of the card (owner); disabled when there is nothing to page.

  return (
    <>
      <DataTable
        tableId={TABLE_ID}
        label="Action log, newest first"
        columns={columns}
        rows={message ? [] : rows}
        rowKey={(e) => e.id}
        skeletonRows={PAGE_SIZE}
        message={message}
        renderDetails={details(false)}
        defaultOpen={linked || null}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<FilterChips filters={filters} users={users} showCategory={isOwner} onChange={onFilters} />}
        // Export goes here later (not in v1): actions={<ExportButton … />}
        footer={
          (
            <Pager
              page={page}
              pageSize={PAGE_SIZE}
              total={failed ? 0 : total}
              noun={["action", "actions"]}
              href={(p) => pageUrl(filters, p)}
              onPage={(p) => go(pageUrl(filters, p))}
              loading={busy}
            />
          )
        }
      />
      <PhoneList
        key={pageUrl(filters, page)}
        entries={rows}
        total={total}
        page={page}
        filters={filters}
        users={users}
        showCategory={isOwner}
        names={names}
        loading={busy}
        message={message}
        details={details(true)}
        onFilters={onFilters}
      />
    </>
  );
}
