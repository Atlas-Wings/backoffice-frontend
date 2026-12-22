"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { ConfigFilterBar, IconCloudCross, IconSearchStatus, MainButton, PAGE_SIZE, RowMenu, SMALL, useClientTable, type FilterSpec, type MenuItem } from "@/components/app/config/kit";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  CATALOG,
  integrationsApi,
  lastTestOf,
  SERVICE_COPY,
  inSentence,
  SERVICES,
  shownValue,
  TAB_LABEL,
  testable,
  statusOf,
  stripeMode,
  type IntegrationKey,
  type ServiceCatalog,
  type ServiceId,
  type ServiceStatus,
} from "@/lib/integrations";
import { cn } from "@/lib/utils";
import { IconAddLine, IconDanger, IconInfo, IconKey, IconNotSet, IconOk, IconRename, IconReplace, IconShield, IconTest, IconTrash } from "./icons";
import { AddKeyDialog, keyError, RemoveKeyDialog, RenameKeyDialog, ReplaceKeyDialog, SwitchKeyDialog, type AddKeyValues } from "./key-dialogs";
import { ServiceLogo } from "./logos";

export const PAGE_TITLE = "Integrations";
export const PAGE_DESCRIPTION = "Keys for the outside services the back office uses. Only the owner sees this page.";

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

// ---------------- small parts ----------------

/** Tablet (design v3): under 1100px "Updated" goes under the name and Kind is hidden. */
const NARROW = "(max-width: 1099px)";
function useNarrow() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(NARROW).matches,
    () => false
  );
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
const when = (iso: string) => `${dayFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso))}`;
/** "today, 09:30" or "20 Dec 2026, 09:12". */
function whenShort(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? `today, ${timeFmt.format(d)}` : when(iso);
}
const updatedText = (k: IntegrationKey) => (k.updatedBy ? `${when(k.updatedAt)} · ${k.updatedBy.name}` : when(k.updatedAt));
const quote = (s: string) => `“${s}”`;
/** The server's message as the end of a sentence (one final dot). */
const sentenceEnd = (m: string) => (/[.!?…]$/.test(m.trim()) ? m.trim() : `${m.trim()}.`);
const and = (list: string[]) => (list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);

const STATUS: Record<ServiceStatus, { label: string; icon: ReactNode; className: string; dot: string }> = {
  ok: { label: "Connected", icon: <IconOk />, className: "text-emerald-700 dark:text-emerald-400", dot: "bg-emerald-600" },
  none: { label: "Not set", icon: <IconNotSet />, className: "text-muted-foreground", dot: "bg-muted-foreground/40" },
  error: { label: "Error", icon: <IconDanger />, className: "text-destructive", dot: "bg-destructive" },
};

function StatusBadge({ status }: { status: ServiceStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium [&_svg]:size-3", T(11.5), s.className)}>
      {s.icon}
      {s.label}
    </span>
  );
}

function ModeBadge({ mode }: { mode: "live" | "test" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-full px-2 font-medium",
        T(11.5),
        mode === "live" ? "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
      )}
    >
      <i className={cn("size-1.5 rounded-full", mode === "live" ? "bg-violet-600" : "bg-amber-600")} />
      {mode === "live" ? "Live mode" : "Test mode"}
    </span>
  );
}

/** "In use" (green), "In use · failing" (red) or "Off". */
function UseTag({ k }: { k: IntegrationKey }) {
  const failing = Boolean(k.active && k.lastTest && !k.lastTest.ok);
  if (!k.active)
    return <span className={cn("ml-2 inline-flex h-[18px] shrink-0 items-center rounded-full border px-1.5 text-muted-foreground", T(10.5))}>Off</span>;
  return (
    <span
      className={cn(
        "ml-2 inline-flex h-[18px] shrink-0 items-center gap-1 rounded-full px-1.5 font-semibold [&_svg]:size-[calc(var(--aw-px)*11)]",
        T(10.5),
        failing ? "bg-destructive/10 text-destructive" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
      )}
    >
      {failing ? <IconDanger /> : <IconOk />}
      {failing ? "In use · failing" : "In use"}
    </span>
  );
}

function MaskedKey({ k }: { k: IntegrationKey }) {
  return (
    <TableTip label={k.value ? "An ID, shown in full." : "Only the last 4 characters are shown."} side="top">
      <code className={cn("inline-flex h-6 max-w-full items-center truncate rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted/50 px-2 font-mono", T(11.5), !k.active && "text-muted-foreground")}>
        {shownValue(k)}
      </code>
    </TableTip>
  );
}

// ---------------- tabs ----------------

function ServiceTabs({ tab, catalog, byService, onTab }: { tab: ServiceId; catalog: ServiceCatalog[]; byService: Partial<Record<ServiceId, IntegrationKey[] | "failed">>; onTab: (t: ServiceId) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const move = (by: number) => {
    const i = (SERVICES.indexOf(tab) + by + SERVICES.length) % SERVICES.length;
    onTab(SERVICES[i]);
    refs.current[SERVICES[i]]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Services"
      className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[calc(var(--radius)*1.1)] border bg-muted/50 p-0.5"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(1);
        else if (e.key === "ArrowLeft") move(-1);
      }}
    >
      {SERVICES.map((id) => {
        const on = id === tab;
        const list = byService[id];
        const st = Array.isArray(list) ? statusOf(list) : list === "failed" ? "error" : null;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`int-tab-${id}`}
            aria-selected={on}
            aria-controls="int-panel"
            tabIndex={on ? 0 : -1}
            onClick={() => onTab(id)}
            className={cn(
              "inline-flex h-[calc(var(--aw-px)*34)] shrink-0 items-center gap-2 rounded-[calc(var(--radius)*0.9)] px-3 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
              T(13),
              on ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ServiceLogo name={TAB_LABEL[id] ?? catalog.find((c) => c.service === id)?.label ?? id} url={catalog.find((c) => c.service === id)?.logoUrl} size={16} />
            {TAB_LABEL[id] ?? catalog.find((c) => c.service === id)?.label ?? id}
            {st && <i aria-label={STATUS[st].label} role="img" className={cn("size-1.5 rounded-full", STATUS[st].dot)} />}
          </button>
        );
      })}
    </div>
  );
}

// ---------------- the page ----------------

type Dlg =
  | { kind: "add" }
  | { kind: "replace"; k: IntegrationKey }
  | { kind: "rename"; k: IntegrationKey }
  | { kind: "remove"; k: IntegrationKey }
  | { kind: "switch"; k: IntegrationKey; on: boolean; from: IntegrationKey | null }
  | null;

type KeysByService = Partial<Record<ServiceId, IntegrationKey[] | "failed">>;

/**
 * Settings › Integrations (design/batch-14/integrations/v3, contract batch-15). One tab per
 * service; each tab: the service head (status, Live/Test, last test, Test, Add a key), the red
 * box when a key in use failed its test, the "one key of each kind" line and the house data
 * table of its keys. The server tests a key by itself after an add or a replace; Test (head)
 * tests the keys in use, "Test this key" one key.
 */
export function IntegrationsView({ initialTab, skeleton }: { initialTab: ServiceId; /** The route's loader: the same page, every value a bone, nothing asked. */ skeleton?: boolean }) {
  const [catalog, setCatalog] = useState<ServiceCatalog[]>(CATALOG);
  const [byService, setByService] = useState<KeysByService>({});
  const [tab, setTab] = useState<ServiceId>(initialTab);
  const [testing, setTesting] = useState<ServiceId | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);

  const loadKeys = useCallback(async (service: ServiceId) => {
    try {
      const list = await integrationsApi.keys(service);
      setByService((m) => ({ ...m, [service]: list }));
    } catch {
      setByService((m) => ({ ...m, [service]: "failed" }));
    }
  }, []);
  useEffect(() => {
    if (skeleton) return;
    // First load: the catalog and every service's keys (the tabs show a status dot each).
    // Client-side until the backend is live; each call sets state after its answer.
    integrationsApi.services().then(
      (c) => setCatalog(SERVICES.map((id) => c.find((x) => x.service === id) ?? CATALOG.find((x) => x.service === id)!)),
      () => undefined
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loadKeys sets state after the answer, not synchronously
    for (const id of SERVICES) void loadKeys(id);
  }, [loadKeys, skeleton]);

  const onTab = (t: ServiceId) => {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    url.searchParams.delete("page");
    window.history.replaceState(window.history.state, "", url);
  };

  const raw = byService[tab];
  const failed = raw === "failed";
  const keys = Array.isArray(raw) ? raw : null;
  const loading = raw === undefined;
  const cat = catalog.find((c) => c.service === tab) ?? CATALOG[0];
  const copy = SERVICE_COPY[tab];
  const kindOf = (k: IntegrationKey) => cat.kinds.find((x) => x.kind === k.kind) ?? { kind: k.kind, label: k.kindLabel, secret: true, showFull: false };

  /** Test some keys one after the other; the newest results come back with the list. */
  const testKeys = useCallback(
    async (service: ServiceId, list: IntegrationKey[]) => {
      setTesting(service);
      try {
        const out: IntegrationKey[] = [];
        for (const k of list) out.push(await integrationsApi.test(k.id));
        await loadKeys(service);
        return out;
      } catch (err) {
        say(keyError(err));
        return null;
      } finally {
        setTesting(null);
      }
    },
    [loadKeys, say]
  );
  const failText = (k: IntegrationKey) => `the test failed: ${sentenceEnd(k.lastTest?.message ?? "the service refused it")}`;

  const onSwitch = (k: IntegrationKey, on: boolean) => {
    const from = on ? ((Array.isArray(byService[k.service]) ? (byService[k.service] as IntegrationKey[]) : []).find((x) => x.active && x.kind === k.kind && x.id !== k.id) ?? null) : null;
    setDlg({ kind: "switch", k, on, from });
  };

  const inUse = (keys ?? []).filter((k) => k.active);
  const toTest = inUse.filter(testable);
  // A kind with no key on: the server uses its own key (env), contract "Runtime".
  const serverKinds = cat.kinds.filter((x) => !inUse.some((k) => k.kind === x.kind)).map((x) => x.label);
  const status = statusOf(keys);
  const lastTest = lastTestOf(keys);
  const failingKey = inUse.find((k) => k.lastTest && !k.lastTest.ok) ?? null;
  const backup = failingKey ? ((keys ?? []).find((k) => !k.active && k.kind === failingKey.kind) ?? null) : null;
  const mode = tab === "stripe" ? stripeMode(keys) : null;
  const empty = Boolean(keys && keys.length === 0);

  const head = (
    <div className="mb-3 flex flex-wrap items-center gap-3 border-b pb-3.5">
      <span className="grid size-[calc(var(--aw-px)*46)] shrink-0 place-items-center rounded-[calc(var(--radius)*1.1)] border bg-card">
        <ServiceLogo name={cat.label} url={cat.logoUrl} size={30} />
      </span>
      <span className="flex min-w-[calc(var(--aw-px)*240)] flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2.5">
          <b className={cn("font-semibold", T(17))}>{TAB_LABEL[tab] ?? cat.label}</b>
          {loading ? <Bone w={84} h={18} r={9} /> : !failed && <StatusBadge status={status} />}
          {mode && !loading && <ModeBadge mode={mode} />}
        </span>
        <span className={cn("text-muted-foreground", T(12.5))}>{copy.purpose}</span>
      </span>
      <span className="ml-auto flex flex-wrap items-center gap-2.5 max-[1099px]:w-full max-[1099px]:justify-end">
        {loading ? (
          <Bone w={150} h={10} />
        ) : testing === tab ? (
          <span className={cn("text-muted-foreground", T(12))} aria-live="polite">
            Testing…
          </span>
        ) : lastTest && toTest.length ? (
          <TableTip label={lastTest.message ?? (lastTest.ok ? "The service accepted the keys in use." : "The test failed.")} side="bottom">
            <span tabIndex={0} className={cn("inline-flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5", T(12), lastTest.ok ? "text-muted-foreground [&_svg]:text-emerald-600" : "text-destructive")} aria-live="polite">
              {lastTest.ok ? <IconOk /> : <IconDanger />}
              {lastTest.ok ? "Test worked" : "Failed"} · {whenShort(lastTest.at)}
              {/* WhatsApp: the number and its verified name (pilot). */}
              {lastTest.ok && tab === "whatsapp" && lastTest.message && <span className="max-w-[calc(var(--aw-px)*260)] truncate">· {lastTest.message}</span>}
            </span>
          </TableTip>
        ) : inUse.length && !toTest.length ? (
          <span className={cn("text-muted-foreground", T(12))}>Can&apos;t be tested online</span>
        ) : null}
        {!empty && !failed && (
          <Button
            variant="outline"
            disabled={loading || testing === tab || !toTest.length}
            onClick={async () => {
              const out = await testKeys(tab, toTest);
              if (!out) return;
              const bad = out.filter((k) => k.lastTest && !k.lastTest.ok);
              say(bad.length ? `Test failed for ${quote(bad[0].name)}: ${sentenceEnd(bad[0].lastTest?.message ?? "the service refused it")}` : `Test worked: ${and(out.map((k) => quote(k.name)))} ${out.length > 1 ? "work" : "works"}.`);
            }}
          >
            <IconTest />
            Test
          </Button>
        )}
        <MainButton label="Add a key" onClick={() => setDlg({ kind: "add" })} />
      </span>
    </div>
  );

  return (
    <>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <ServiceTabs tab={tab} catalog={catalog} byService={byService} onTab={onTab} />
        <span className={cn("inline-flex items-center gap-1.5 text-muted-foreground [&_svg]:size-4 [&_svg]:text-emerald-600", T(12))}>
          <IconShield />
          Stored encrypted. The full key is never shown again after you save it.
        </span>
      </div>
      <div id="int-panel" role="tabpanel" aria-labelledby={`int-tab-${tab}`} className="flex min-h-0 flex-1 flex-col">
        {head}
        {failingKey?.lastTest && (
          <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-[var(--radius)] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-destructive [&>svg]:size-4">
            <IconDanger />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className={cn("font-semibold", T(12.5))}>
                Test failed for {quote(failingKey.name)}: {sentenceEnd(failingKey.lastTest.message ?? "the service refused it")}
              </b>
              <small className={cn("text-foreground/80", T(11.5))}>Turn on another {inSentence(failingKey.kindLabel)}, or replace this one.</small>
            </span>
            {backup ? (
              <Button variant="outline" size="sm" className="ml-auto bg-background" onClick={() => onSwitch(backup, true)}>
                Use {quote(backup.name)}
              </Button>
            ) : (
              <Button variant="outline" size="sm" className="ml-auto bg-background" onClick={() => setDlg({ kind: "replace", k: failingKey })}>
                Replace the key
              </Button>
            )}
          </div>
        )}
        {loading ? (
          <p className="mb-3 flex items-center gap-2">
            <Bone w={14} h={14} r={7} />
            <Bone w={460} h={10} />
          </p>
        ) : (
          !empty &&
          !failed && (
            <p className={cn("mb-3 flex items-start gap-1.5 text-muted-foreground [&_svg]:mt-px [&_svg]:size-3.5", T(12))}>
              <IconInfo />
              <span>
                One key of each kind is on at a time. Turning a key on turns the other one off.{" "}
                {inUse.length ? (
                  <>
                    Now in use: <b className="font-semibold text-foreground">{and(inUse.map((k) => k.name))}</b>.
                    {serverKinds.length > 0 && (
                      <>
                        {" "}
                        {and(serverKinds)}: <b className="font-semibold text-foreground">using the server&apos;s key</b>.
                      </>
                    )}
                  </>
                ) : (
                  <b className="font-semibold text-foreground">No key is on: using the server&apos;s keys.</b>
                )}
              </span>
            </p>
          )
        )}
        <KeysTable
          key={tab}
          catalog={cat}
          keys={keys}
          loading={loading}
          failed={failed}
          onReload={() => loadKeys(tab)}
          onAdd={() => setDlg({ kind: "add" })}
          onSwitch={onSwitch}
          onReplace={(k) => setDlg({ kind: "replace", k })}
          onRename={(k) => setDlg({ kind: "rename", k })}
          onRemove={(k) => setDlg({ kind: "remove", k })}
          onTest={async (k) => {
            const out = await testKeys(k.service, [k]);
            const t = out?.[0];
            if (t) say(t.lastTest?.ok ? `${quote(t.name)} works.` : `${quote(t.name)}: ${failText(t)}`);
          }}
        />
      </div>

      {dlg?.kind === "add" && (
        <AddKeyDialog
          catalog={cat}
          inUse={Object.fromEntries(cat.kinds.map((x) => [x.kind, inUse.find((k) => k.kind === x.kind)?.name]))}
          onClose={() => setDlg(null)}
          onSave={async (v: AddKeyValues) => {
            const from = inUse.find((k) => k.kind === v.kind) ?? null;
            const k = await integrationsApi.add({ service: tab, ...v });
            await loadKeys(tab);
            const off = k.active && from ? ` ${quote(from.name)} is off.` : "";
            const end = kindOf(k).showFull ? "" : ` It ends in ${k.last4}.`;
            const saved = testable(k) ? "Key saved and tested." : "Key saved (format checked; it can't be tested online).";
            say(!k.lastTest || k.lastTest.ok ? `${saved}${end}${k.active ? ` ${quote(k.name)} is now in use.${off}` : ""}` : `${quote(k.name)} is saved, but ${failText(k)}${off}`);
          }}
        />
      )}
      {dlg?.kind === "replace" && (
        <ReplaceKeyDialog
          k={dlg.k}
          kind={kindOf(dlg.k)}
          catalog={cat}
          onClose={() => setDlg(null)}
          onSave={async (value, password) => {
            const k = await integrationsApi.replace(dlg.k.id, value, password);
            await loadKeys(k.service);
            say(!k.lastTest || k.lastTest.ok ? `Key replaced${testable(k) ? " and tested" : ""}.${kindOf(k).showFull ? "" : ` It ends in ${k.last4}.`}` : `${quote(k.name)} is replaced, but ${failText(k)}`);
          }}
        />
      )}
      {dlg?.kind === "rename" && (
        <RenameKeyDialog
          k={dlg.k}
          onClose={() => setDlg(null)}
          onSave={async (name) => {
            await integrationsApi.rename(dlg.k.id, name);
            await loadKeys(dlg.k.service);
            say(`Renamed to ${quote(name)}.`);
          }}
        />
      )}
      {dlg?.kind === "remove" && (
        <RemoveKeyDialog
          k={dlg.k}
          onClose={() => setDlg(null)}
          onRemove={async (password) => {
            await integrationsApi.remove(dlg.k.id, password);
            await loadKeys(dlg.k.service);
            say(`${quote(dlg.k.name)} is removed.`);
          }}
        />
      )}
      {dlg?.kind === "switch" && (
        <SwitchKeyDialog
          catalog={cat}
          k={dlg.k}
          on={dlg.on}
          from={dlg.from}
          onClose={() => setDlg(null)}
          onSave={async (password) => {
            const { k, on, from } = dlg;
            if (!on) {
              await integrationsApi.deactivate(k.id, password);
              await loadKeys(k.service);
              return say(`${quote(k.name)} is off.`);
            }
            await integrationsApi.activate(k.id, password);
            await loadKeys(k.service);
            const off = from ? ` ${quote(from.name)} is off.` : "";
            if (!testable(k)) return say(`${quote(k.name)} is now in use.${off}`);
            say(`${quote(k.name)} is now in use.${off} Testing…`);
            // The test after a switch (owner: it runs by itself after each save).
            void testKeys(k.service, [k]).then((out) => {
              const t = out?.[0];
              if (t) say(t.lastTest?.ok ? `${quote(t.name)} is now in use and the test worked.${off}` : `${quote(t.name)} is now in use, but ${failText(t)}`);
            });
          }}
        />
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

// ---------------- the table ----------------

const noun: [string, string] = ["key", "keys"];
const search = (k: IntegrationKey) => `${k.name} ${k.kindLabel} ${shownValue(k)}`;
const ACTIVE_FILTER: FilterSpec<IntegrationKey> = {
  id: "active",
  label: "Active",
  options: [
    { value: "on", label: "On" },
    { value: "off", label: "Off" },
  ],
  value: (k) => (k.active ? "on" : "off"),
};

function KeysTable({
  catalog,
  keys,
  loading,
  failed,
  onReload,
  onAdd,
  onSwitch,
  onReplace,
  onRename,
  onRemove,
  onTest,
}: {
  catalog: ServiceCatalog;
  keys: IntegrationKey[] | null;
  loading: boolean;
  failed: boolean;
  onReload: () => Promise<void>;
  onAdd: () => void;
  onSwitch: (k: IntegrationKey, on: boolean) => void;
  onReplace: (k: IntegrationKey) => void;
  onRename: (k: IntegrationKey) => void;
  onRemove: (k: IntegrationKey) => void;
  onTest: (k: IntegrationKey) => void;
}) {
  const service = catalog.service;
  const narrow = useNarrow();
  const kinds = catalog.kinds.length > 1;
  const filters = useMemo<FilterSpec<IntegrationKey>[]>(
    () => [...(kinds ? [{ id: "kind", label: "Kind", options: catalog.kinds.map((k) => ({ value: k.kind, label: k.label })), value: (k: IntegrationKey) => k.kind }] : []), ACTIVE_FILTER],
    [kinds, catalog.kinds]
  );
  const sorts = useMemo(
    () => ({
      name: (k: IntegrationKey) => k.name,
      kind: (k: IntegrationKey) => k.kindLabel,
      updated: (k: IntegrationKey) => k.updatedAt,
      active: (k: IntegrationKey) => (k.active ? 0 : 1),
    }),
    []
  );
  const table = useClientTable({ rows: keys, search, filters, sorts, defaultSort: { key: "name", dir: "asc" } });

  const columns: DataTableColumn<IntegrationKey>[] = [
    {
      id: "name",
      label: "Name",
      sortable: true,
      sort: table.sortOf("name"),
      minWidth: 220,
      cell: (k, { compact }) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="flex min-w-0 items-center">
            <Truncate text={k.name} className={cn("font-medium", !k.active && "text-muted-foreground")} />
            <UseTag k={k} />
          </span>
          {narrow && !compact && <Truncate text={`Updated ${updatedText(k)}`} className={SMALL} />}
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <span className="flex items-center gap-2">
            <Bone w={150 - ((i * 23) % 60)} h={11} />
            <Bone w={48} h={18} r={9} />
          </span>
          {narrow && !compact && <Bone w={150} h={8} />}
        </span>
      ),
    },
    ...(kinds && !narrow
      ? [
          {
            id: "kind",
            label: "Kind",
            width: "150px",
            sortable: true,
            sort: table.sortOf("kind"),
            cell: (k: IntegrationKey) => <Truncate text={k.kindLabel} className="text-muted-foreground" />,
            skeleton: () => <Bone w={90} h={10} />,
          },
        ]
      : []),
    { id: "key", label: "Key", width: narrow ? "176px" : "220px", cell: (k) => <MaskedKey k={k} />, skeleton: () => <Bone w={narrow ? 140 : 168} h={24} r={6} /> },
    ...(!narrow
      ? [
          {
            id: "updated",
            label: "Updated",
            width: "230px",
            sortable: true,
            sort: table.sortOf("updated"),
            cell: (k: IntegrationKey) => <Truncate text={updatedText(k)} className={cn(!k.active && "text-muted-foreground")} />,
            skeleton: () => <Bone w={190} h={10} />,
          },
        ]
      : []),
    {
      id: "active",
      label: "Active",
      // The switch, then the trash icon at the end (the row's ⋯ column is the table's fixed 48px).
      width: narrow ? "104px" : "118px",
      sortable: true,
      sort: table.sortOf("active"),
      cell: (k) => (
        <span className="flex items-center justify-between gap-2">
          <Switch checked={k.active} onCheckedChange={(on) => onSwitch(k, on)} aria-label={`${k.name} active`} onClick={(e) => e.stopPropagation()} />
          <TableTip label="Remove" side="top">
            <button
              type="button"
              aria-label={`Remove ${k.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(k);
              }}
              className="inline-grid size-7 place-items-center rounded-(--radius-control) text-destructive/80 outline-none hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-[calc(var(--aw-px)*15)]"
            >
              <IconTrash />
            </button>
          </TableTip>
        </span>
      ),
      skeleton: () => (
        <span className="flex items-center justify-between gap-2">
          <Bone w={36} h={20} r={10} />
          <Bone w={16} h={16} r={4} />
        </span>
      ),
    },
  ];

  const menu = (k: IntegrationKey): MenuItem[] => [
    { label: "Replace the key…", icon: <IconReplace />, onClick: () => onReplace(k) },
    { label: "Rename", icon: <IconRename />, onClick: () => onRename(k) },
    testable(k)
      ? { label: "Test this key", icon: <IconTest />, onClick: () => onTest(k) }
      : { label: "Test this key", icon: <IconTest />, disabled: true, reason: "Can't be tested online: its format is checked when you save it." },
    "separator",
    { label: "Remove…", icon: <IconTrash />, destructive: true, onClick: () => onRemove(k) },
  ];

  const addFirst = (
    <Button onClick={onAdd}>
      <IconAddLine />
      Add the first key
    </Button>
  );
  const message = loading ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load the keys"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={() => void onReload()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : keys && keys.length === 0 ? (
    <TableMessage icon={<IconKey />} title="No keys yet" text={`Add the ${catalog.label} ${catalog.kinds.length > 1 ? "keys" : inSentence(catalog.kinds[0]?.label ?? "key")}${catalog.kinds.length > 1 ? `: ${and(catalog.kinds.map((k) => k.label))}` : ""}. Until then, the server's own keys are used, if it has any.`} action={addFirst} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No key matches"
      text="Try another search or filter."
      action={
        <Button variant="outline" size="sm" onClick={table.clear}>
          Clear filters
        </Button>
      }
    />
  ) : undefined;

  return (
    <DataTable
      tableId={`integrations-${service}`}
      label={`${catalog.label} keys`}
      columns={columns}
      rows={loading ? null : message ? [] : table.shown}
      rowKey={(k) => k.id}
      message={message}
      rowFaded={(k) => !k.active}
      rowClassName={(k) =>
        k.active ? cn("[&>td:first-child]:shadow-[inset_3px_0_0_var(--int-bar)]", k.lastTest && !k.lastTest.ok ? "[--int-bar:var(--destructive)]" : "[--int-bar:var(--color-emerald-600)]") : undefined
      }
      renderRowActions={(k) => <RowMenu name={k.name} items={menu(k)} />}
      onSort={table.onSort}
      rowHeight={{ comfortable: 52, compact: 36 }}
      filters={<ConfigFilterBar table={table} filters={filters} placeholder="Search keys" />}
      footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?tab=${service}&page=${p}`} onPage={table.setPage} loading={loading} />}
      onReload={onReload}
    />
  );
}
