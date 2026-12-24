"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { FillPage } from "@/components/app/data-table/fill-page";
import { IconCloudCross, RowMenu, type MenuItem } from "@/components/app/config/kit";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { PageHeader } from "@/components/app/page-ui";
import { Tip } from "@/components/app/tip";
import { HANDLE_CLASS, moved, useRowDrag } from "@/components/app/products/row-drag";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { integrationsApi, shownValue, statusOf, testable, type IntegrationKey, type ServiceStatus, type TestResult } from "@/lib/integrations";
import { CARD_LABEL, CARDS, cardsApi, kindOf, missingLabels, shownOf, SLOT_LABEL, SLOTS, slotTest, type Card, type CardId, type MapsCard, type ResendUsage, type Slot, type SlotCard, type SlotId, type SlotService, type SlotValue, normalizeOrder } from "@/lib/integrations-v2";
import { cn } from "@/lib/utils";
import { IconAddLine, IconChevron, IconClock, IconDanger, IconInfo, IconKey, IconOk, IconRename, IconReplace, IconShield, IconTest, IconTrash, IconDragHandle } from "./icons";
import { AddKeyDialog, keyError, RemoveKeyDialog, RenameKeyDialog, ReplaceKeyDialog, SwitchKeyDialog, type AddKeyValues } from "./key-dialogs";
import { ServiceLogo } from "./logos";
import { RemoveSlotValueDialog, ResendLimitsDialog, SetSlotValueDialog, SwitchSlotDialog } from "./slot-dialogs";

export const PAGE_TITLE = "Integrations";
export const PAGE_DESCRIPTION = "Keys for the outside services the back office uses. Only the owner sees this page.";

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

// ---------------- small parts ----------------

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
const when = (iso: string) => `${dayFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso))}`;
/** "today, 09:30" or "20 Dec 2026, 09:12". */
function whenShort(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? `today, ${timeFmt.format(d)}` : when(iso);
}
const quote = (s: string) => `“${s}”`;
const sentenceEnd = (m: string) => (/[.!?…]$/.test(m.trim()) ? m.trim() : `${m.trim()}.`);
const n = (x: number) => x.toLocaleString("en");

/** One status per service (owner, v3): Working (teal) · Failing (red) · Not set up (grey). */
const STATUS: Record<ServiceStatus, { label: string; className: string; dot: string }> = {
  ok: { label: "Working", className: "bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300", dot: "bg-teal-600" },
  error: { label: "Failing", className: "bg-destructive/10 text-destructive", dot: "bg-destructive" },
  none: { label: "Not set up", className: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/50" },
};

function StatusPill({ status, tip }: { status: ServiceStatus; tip: string }) {
  const s = STATUS[status];
  return (
    <TableTip label={tip} side="top">
      <span
        tabIndex={0}
        className={cn("relative z-10 inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring", T(11.5), s.className)}
      >
        <i aria-hidden className={cn("size-1.5 rounded-full", s.dot)} />
        {s.label}
      </span>
    </TableTip>
  );
}

const MODE_DOT: Record<SlotId, string> = { test: "bg-amber-500", live: "bg-violet-600" };

/** A slot service: "Not set up" while the active slot misses a required value; "Failing" when its last test failed. */
function slotStatus(c: SlotCard): ServiceStatus {
  const a = c.slots[c.activeSlot];
  if (!a.complete || !a.values.some((v) => v.set)) return "none";
  const t = slotTest(a);
  return t && !t.ok ? "error" : "ok";
}

/** The status and its tooltip: the full error lives here (and once on the failing slot), never in more places. */
function statusAndTip(c: Card): { status: ServiceStatus; tip: string } {
  if (!c.slotted) {
    const status = statusOf(c.keys);
    const on = c.keys.filter((k) => k.active);
    const bad = on.find((k) => k.lastTest && !k.lastTest.ok);
    if (status === "none") return { status, tip: "No key is on yet." };
    if (bad?.lastTest) return { status, tip: `${quote(bad.name)}: the test failed ${whenShort(bad.lastTest.at)}. ${sentenceEnd(bad.lastTest.message ?? "The service refused it")}` };
    return { status, tip: `${on.length} key${on.length > 1 ? "s" : ""} on.` };
  }
  const status = slotStatus(c);
  const slot = c.slots[c.activeSlot];
  const name = SLOT_LABEL[c.activeSlot];
  if (status === "none") {
    const missing = missingLabels(c, slot);
    return { status, tip: missing.length ? `The ${name} keys miss: ${missing.join(", ").toLowerCase()}.` : `No ${name} keys yet.` };
  }
  const t = slotTest(slot);
  if (!t) return { status, tip: `The ${name} keys are set. Not tested yet.` };
  return t.ok ? { status, tip: `The ${name} test worked ${whenShort(t.at)}.` } : { status, tip: `The ${name} test failed ${whenShort(t.at)}. ${sentenceEnd(t.message ?? "The service refused it")}` };
}

/** The masked value (or the whole id), cut with "…" when it is too long; the update in the tooltip. */
function Value({ service, v, muted }: { service: SlotService; v: SlotValue; muted?: boolean }) {
  const shown = shownOf(service, v);
  if (!shown) return <span className={cn("text-muted-foreground italic", T(12))}>Not set</span>;
  const by = v.updatedAt ? `Updated ${when(v.updatedAt)}${v.updatedBy ? ` · ${v.updatedBy.name}` : ""}` : v.value ? "An ID, shown in full." : "Only the last 4 characters are shown.";
  return (
    <TableTip label={by} side="top">
      <code
        tabIndex={0}
        className={cn(
          "block h-6 max-w-full min-w-0 truncate rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted/50 px-2 font-mono leading-[calc(var(--aw-px)*22)] outline-none focus-visible:ring-2 focus-visible:ring-ring",
          T(11.5),
          muted && "text-muted-foreground"
        )}
      >
        {shown}
      </code>
    </TableTip>
  );
}

/** One short line ("Failed · today, 02:29"); the service's full words only in the tooltip. */
function TestLine({ test, testing }: { test: TestResult | null; testing: boolean }) {
  if (testing)
    return (
      <span className={cn("text-muted-foreground", T(12))} aria-live="polite">
        Testing…
      </span>
    );
  if (!test) return <span className={cn("text-muted-foreground", T(12))}>Not tested yet</span>;
  const text = `${test.ok ? "Test worked" : "Failed"} · ${whenShort(test.at)}`;
  return (
    <TableTip label={test.message ?? (test.ok ? "The service accepted the keys." : "The test failed.")} side="top">
      <span
        tabIndex={0}
        aria-live="polite"
        className={cn("inline-flex min-w-0 items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0", T(12), test.ok ? "text-muted-foreground [&_svg]:text-teal-600" : "text-destructive")}
      >
        {test.ok ? <IconOk /> : <IconDanger />}
        <span className="truncate">
          {text}
          {/* A failure: the start of the service's words (cut with …; all of it in the tooltip). WhatsApp: the number. */}
          {test.message && (!test.ok || test.message.startsWith("+")) && ` · ${test.message}`}
        </span>
      </span>
    </TableTip>
  );
}

/** Test | Live: exactly one is on. A slot that misses a required value can't be picked (its reason in the tooltip). */
function ModeSwitch({ state, onPick }: { state: SlotCard; onPick: (s: SlotId) => void }) {
  return (
    <div role="radiogroup" aria-label={`${state.label}: keys in use`} className="inline-flex rounded-lg bg-muted p-0.5">
      {SLOTS.map((s) => {
        const on = state.activeSlot === s;
        const missing = missingLabels(state, state.slots[s]);
        const btn = (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={!on && missing.length > 0 ? true : undefined}
            onClick={() => !on && onPick(s)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-1 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex-1 max-md:py-1.5",
              T(12.5),
              on ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground",
              !on && missing.length > 0 && "opacity-60"
            )}
          >
            <i aria-hidden className={cn("size-1.5 rounded-full", on ? MODE_DOT[s] : "bg-muted-foreground/40")} />
            {SLOT_LABEL[s]}
          </button>
        );
        return !on && missing.length ? (
          <TableTip key={s} side="bottom" label={`Add the ${SLOT_LABEL[s]} ${missing.map((m) => m.toLowerCase()).join(" and ")} first.`}>
            {btn}
          </TableTip>
        ) : (
          btn
        );
      })}
    </div>
  );
}

/** One slot (Test or Live): its values, then its test. The one in use is teal-edged. */
function SlotPanel({
  state,
  slot,
  testing,
  onSet,
  onRemove,
  onTest,
}: {
  state: SlotCard;
  slot: Slot;
  testing: boolean;
  onSet: (v: SlotValue) => void;
  onRemove: (v: SlotValue) => void;
  onTest: () => void;
}) {
  const active = state.activeSlot === slot.slot;
  const tests = slot.values.filter((v) => v.set && testable({ service: state.service, kind: v.kind }));
  const canTest = tests.length > 0;
  const any = slot.values.some((v) => v.set);
  return (
    <div className={cn("@container/slot flex min-w-0 flex-col rounded-lg border", active ? "border-teal-600/45 bg-teal-50/40 dark:border-teal-500/40 dark:bg-teal-500/5" : "bg-background")}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <i aria-hidden className={cn("size-2 rounded-full", MODE_DOT[slot.slot])} />
        <b className={cn("font-semibold", T(13))}>{SLOT_LABEL[slot.slot]}</b>
        {active ? (
          <span className={cn("inline-flex h-[18px] items-center gap-1 rounded-full bg-teal-100 px-1.5 font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-300 [&_svg]:size-[calc(var(--aw-px)*11)]", T(10.5))}>
            <IconOk />
            In use
          </span>
        ) : (
          <span className={cn("inline-flex h-[18px] items-center rounded-full border px-1.5 text-muted-foreground", T(10.5))}>Not in use</span>
        )}
      </div>
      <ul className="divide-y">
        {slot.values.map((v) => {
          const label = kindOf(state, v.kind).label;
          const removeWhy = active ? `In use: switch ${state.label} to ${SLOT_LABEL[slot.slot === "live" ? "test" : "live"]} first.` : null;
          return (
            <li key={v.kind} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 @min-[440px]/slot:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto]">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={cn("min-w-0 truncate font-medium", T(12.5))} title={label}>
                  {label}
                </span>
                {!v.required && <span className={cn("shrink-0 text-muted-foreground", T(11))}>Optional</span>}
              </span>
              <span className="col-start-1 row-start-2 min-w-0 @min-[440px]/slot:col-start-auto @min-[440px]/slot:row-start-auto">
                <Value service={state.service} v={v} muted={!active} />
              </span>
              <span className="col-start-2 row-span-2 row-start-1 flex items-center gap-0.5 @min-[440px]/slot:col-start-auto @min-[440px]/slot:row-span-1 @min-[440px]/slot:row-start-auto">
                <Button variant="ghost" size="sm" onClick={() => onSet(v)} aria-label={`${v.set ? "Replace" : "Add"} the ${SLOT_LABEL[slot.slot]} ${label}`}>
                  {v.set ? <IconReplace /> : <IconAddLine />}
                  {v.set ? "Replace" : "Add"}
                </Button>
                {v.set && (
                  <TableTip label={removeWhy ?? "Remove"} side="top">
                    <button
                      type="button"
                      aria-label={`Remove the ${SLOT_LABEL[slot.slot]} ${label}`}
                      aria-disabled={removeWhy ? true : undefined}
                      onClick={() => !removeWhy && onRemove(v)}
                      className={cn(
                        "inline-grid size-7 place-items-center rounded-(--radius-control) outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-9 [&_svg]:size-[calc(var(--aw-px)*15)]",
                        removeWhy ? "cursor-not-allowed text-muted-foreground/45" : "text-destructive/80 hover:bg-destructive/10 hover:text-destructive"
                      )}
                    >
                      <IconTrash />
                    </button>
                  </TableTip>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex min-h-[calc(var(--aw-px)*40)] items-center gap-3 border-t px-3 py-1.5">
        <span className="flex min-w-0 flex-1">{any && canTest ? <TestLine test={slotTest(slot)} testing={testing} /> : <span className={cn("text-muted-foreground", T(12))}>{any ? "Can't be tested online" : "No keys yet"}</span>}</span>
        {canTest && (
          <Button variant="outline" size="sm" disabled={testing} onClick={onTest} className="bg-background">
            <IconTest />
            Test key{tests.length > 1 ? "s" : ""}
          </Button>
        )}
      </div>
    </div>
  );
}

function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-destructive [&>svg]:size-4">
      <IconCloudCross />
      <span className={cn("min-w-0 flex-1 font-medium", T(12.5))}>Could not load the {what}. The server did not answer.</span>
      <Button variant="outline" size="sm" className="bg-background" onClick={onRetry}>
        <IconRefresh />
        Try again
      </Button>
    </div>
  );
}

// ---------------- Google Maps: its list of keys ----------------

function MapsList({
  keys,
  onSwitch,
  onReplace,
  onRename,
  onRemove,
  onTest,
  onAdd,
  testing,
}: {
  keys: IntegrationKey[];
  onSwitch: (k: IntegrationKey, on: boolean) => void;
  onReplace: (k: IntegrationKey) => void;
  onRename: (k: IntegrationKey) => void;
  onRemove: (k: IntegrationKey) => void;
  onTest: (k: IntegrationKey) => void;
  onAdd: () => void;
  testing: string | null;
}) {
  if (!keys.length)
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center">
        <span className="grid size-9 place-items-center rounded-[var(--radius)] bg-muted text-muted-foreground [&_svg]:size-[18px]">
          <IconKey />
        </span>
        <p className={cn("font-semibold", T(13))}>No keys yet</p>
        <p className={cn("text-muted-foreground", T(12))}>Add a browser key and a server key. Until then, the server&apos;s own keys are used, if it has any.</p>
        <Button size="sm" onClick={onAdd} className="mt-1">
          <IconAddLine />
          Add the first key
        </Button>
      </div>
    );
  const sorted = [...keys].sort((a, b) => a.kind.localeCompare(b.kind) || Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const menu = (k: IntegrationKey): MenuItem[] => [
    { label: "Replace the key…", icon: <IconReplace />, onClick: () => onReplace(k) },
    { label: "Rename", icon: <IconRename />, onClick: () => onRename(k) },
    testable(k) ? { label: "Test this key", icon: <IconTest />, onClick: () => onTest(k) } : { label: "Test this key", icon: <IconTest />, disabled: true, reason: "Can't be tested online." },
    "separator",
    { label: "Remove…", icon: <IconTrash />, destructive: true, onClick: () => onRemove(k) },
  ];
  return (
    <>
      <ul className="divide-y rounded-lg border bg-background">
        {sorted.map((k) => {
          const failing = Boolean(k.active && k.lastTest && !k.lastTest.ok);
          return (
            <li
              key={k.id}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3.5 py-2.5 @min-[720px]:grid-cols-[minmax(0,1fr)_8rem_minmax(0,13rem)_auto]",
                k.active && "shadow-[inset_3px_0_0_var(--int-bar)] first:rounded-t-lg last:rounded-b-lg",
                failing ? "[--int-bar:var(--destructive)]" : "[--int-bar:var(--color-teal-600)]"
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn("min-w-0 truncate font-medium", T(13), !k.active && "text-muted-foreground")} title={k.name}>
                  {k.name}
                </span>
                {k.active ? (
                  <span className={cn("inline-flex h-[18px] shrink-0 items-center gap-1 rounded-full px-1.5 font-semibold [&_svg]:size-[calc(var(--aw-px)*11)]", T(10.5), failing ? "bg-destructive/10 text-destructive" : "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300")}>
                    {failing ? <IconDanger /> : <IconOk />}
                    {failing ? "In use · failing" : "In use"}
                  </span>
                ) : (
                  <span className={cn("inline-flex h-[18px] shrink-0 items-center rounded-full border px-1.5 text-muted-foreground", T(10.5))}>Off</span>
                )}
              </span>
              <span className={cn("col-start-1 row-start-2 min-w-0 truncate text-muted-foreground @min-[720px]:col-start-auto @min-[720px]:row-start-auto", T(12))}>
                {k.kindLabel}
                <span className="@min-[720px]:hidden"> · {shownValue(k)}</span>
              </span>
              <span className="hidden min-w-0 @min-[720px]:block">
                <TableTip label={`Updated ${when(k.updatedAt)}${k.updatedBy ? ` · ${k.updatedBy.name}` : ""}`} side="top">
                  <code tabIndex={0} className={cn("block h-6 truncate rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted/50 px-2 font-mono leading-[calc(var(--aw-px)*22)] outline-none focus-visible:ring-2 focus-visible:ring-ring", T(11.5), !k.active && "text-muted-foreground")}>
                    {shownValue(k)}
                  </code>
                </TableTip>
              </span>
              <span className="col-start-2 row-span-2 row-start-1 flex items-center gap-1.5 @min-[720px]:col-start-auto @min-[720px]:row-span-1 @min-[720px]:row-start-auto">
                {testing === k.id && <span className={cn("text-muted-foreground", T(11.5))}>Testing…</span>}
                <Switch checked={k.active} onCheckedChange={(on) => onSwitch(k, on)} aria-label={`${k.name} on`} />
                <RowMenu name={k.name} items={menu(k)} />
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------- Resend: the "Emails" block (design/integrations-v3, resend-usage-*) ----------------

const monthReset = () => {
  const d = new Date();
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)));
};
const dayReset = () => {
  const now = new Date();
  const ms = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
  const h = Math.floor(ms / 3_600_000);
  return `00:00 UTC (in ${h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60_000))} min`})`;
};

/** One limit: label, thin bar, % used, then "N of M sent · N left · resets …". Teal, amber over 80 %, red at the limit. */
function UsageBar({ label, used, limit, resets }: { label: string; used: number; limit: number; resets: string }) {
  const p = limit > 0 ? used / limit : 1;
  const level = used >= limit ? "full" : p > 0.8 ? "high" : "ok";
  const left = Math.max(limit - used, 0);
  const sep = <span aria-hidden className="text-muted-foreground/40">·</span>;
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 max-md:grid-cols-[minmax(0,1fr)_auto] [&+&]:border-t">
      <span className={cn("font-medium", T(12.5))}>{label}</span>
      <span
        role="progressbar"
        aria-label={`${label}: emails sent`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="h-2 overflow-hidden rounded-full bg-muted shadow-[inset_0_0_0_1px_rgb(0_0_0/0.03)] max-md:order-last max-md:col-span-2"
      >
        <i className={cn("block h-full rounded-full", level === "full" ? "bg-destructive" : level === "high" ? "bg-amber-500" : "bg-teal-600")} style={{ width: `${Math.min(p, 1) * 100}%` }} />
      </span>
      <span className={cn("text-right whitespace-nowrap tabular-nums", T(12.5), level === "full" ? "font-semibold text-destructive" : level === "high" ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
        {Math.min(100, Math.round(p * 100))}% used
      </span>
      <span className={cn("col-start-2 flex flex-wrap items-center gap-x-1.5 text-muted-foreground tabular-nums max-md:order-last max-md:col-span-2 max-md:col-start-1 [&_b]:font-semibold [&_b]:text-foreground [&_svg]:size-3.5", T(12))}>
        {level === "full" ? (
          <>
            <span className="inline-flex items-center gap-1 font-semibold text-destructive">
              <IconDanger />
              Limit reached
            </span>
            {sep}
            <span>
              <b>{n(used)}</b> of {n(limit)} sent
            </span>
          </>
        ) : (
          <>
            <span>
              <b>{n(used)}</b> of {n(limit)} sent
            </span>
            {sep}
            <span>
              <b>{n(left)}</b> left
            </span>
          </>
        )}
        {sep}
        <span>resets {resets}</span>
        {level === "high" && (
          <>
            {sep}
            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
              <IconDanger />
              Almost at the limit
            </span>
          </>
        )}
      </span>
    </div>
  );
}

/** Resend's open panel: emails sent this month and today against the limits, and Edit limits. */
function EmailsBlock({ u, onEdit }: { u: ResendUsage; onEdit: () => void }) {
  const month = u.monthlyUsed ?? 0;
  const day = u.dailyUsed ?? 0;
  const monthFull = month >= u.monthlyLimit;
  const dayFull = u.dailyLimit != null && day >= u.dailyLimit;
  // The backend: a refused email is lost (no retry, no queue). Monthly wins when both are reached.
  const reached = u.quotaReached === "monthly" || monthFull ? "monthly" : u.quotaReached === "daily" || dayFull ? "daily" : null;
  const limits = `${u.dailyLimit != null ? `${n(u.dailyLimit)} a day` : "No daily limit"} · ${n(u.monthlyLimit)} a month`;
  return (
    <section aria-labelledby="int-emails" className="mb-3 rounded-lg border bg-background">
      <div className="flex items-center gap-3 border-b px-3.5 py-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <b id="int-emails" className={cn("font-semibold", T(13))}>
            Emails
          </b>
          <span className={cn("truncate text-muted-foreground", T(12))}>Limits: {limits}</span>
        </span>
        <Button variant="outline" size="sm" onClick={onEdit}>
          <IconRename />
          Edit limits
        </Button>
      </div>
      <div className="px-3.5">
        <UsageBar label="This month" used={month} limit={u.monthlyLimit} resets={monthReset()} />
        {u.dailyLimit != null ? (
          <UsageBar label="Today" used={day} limit={u.dailyLimit} resets={dayReset()} />
        ) : (
          <div className={cn("grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-center gap-x-4 border-t py-2.5 text-muted-foreground", T(12))}>
            <span className={cn("font-medium text-foreground", T(12.5))}>Today</span>
            <span>
              No daily limit · <b className="font-semibold text-foreground">{n(day)}</b> sent today
            </span>
          </div>
        )}
      </div>
      {reached && (
        <p role="status" className={cn("mx-3.5 mb-2.5 flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-destructive [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0", T(12))}>
          <IconInfo />
          <span>
            {reached === "monthly"
              ? `Monthly limit reached. Emails until ${monthReset()} are not sent and will not be sent later.`
              : `Daily limit reached. Emails until ${dayReset()} are not sent and will not be sent later.`}
          </span>
        </p>
      )}
      <p className={cn("flex items-center gap-1.5 rounded-b-lg border-t bg-muted/30 px-3.5 py-1.5 text-muted-foreground [&_svg]:size-3.5 [&_svg]:text-muted-foreground/70", T(11.5))}>
        <IconClock />
        {u.monthlyUsed == null ? "No email counted yet: the counts start with the next email sent." : `As of ${u.asOf ? whenShort(u.asOf) : "the last email sent"} · updated after each email sent`}
      </p>
    </section>
  );
}

// ---------------- bones (the route's loader and the first load) ----------------

function RowBones({ i }: { i: number }) {
  return (
    <div className="flex h-[calc(var(--aw-px)*52)] items-center gap-3 pr-4 pl-2.5">
      <span className="grid h-10 w-6 shrink-0 place-items-center text-muted-foreground/30 [&_svg]:size-4">
        <IconDragHandle />
      </span>
      <Bone w={32} h={32} r={8} />
      <Bone w={[64, 58, 78, 92, 82][i % 5]} h={12} />
      <Bone w={66} h={20} r={10} />
      <Bone w={92} h={20} r={10} className="ml-auto max-md:hidden" />
      <Bone w={16} h={16} r={4} className="max-md:ml-auto" />
    </div>
  );
}

function PanelBones() {
  return (
    <div className="@container px-4 pt-3 pb-4 max-md:px-3">
      <div className="mb-3 flex items-center gap-3">
        <Bone w={78} h={12} />
        <Bone w={124} h={30} r={8} />
      </div>
      <div className="grid gap-3 @min-[760px]:grid-cols-2">
        {SLOTS.map((s) => (
          <div key={s} className="flex flex-col rounded-lg border bg-background">
            <div className="flex items-center gap-2 border-b px-3 py-2">
              <i aria-hidden className={cn("size-2 rounded-full", MODE_DOT[s])} />
              <b className={cn("font-semibold", T(13))}>{SLOT_LABEL[s]}</b>
              <Bone w={58} h={18} r={9} />
            </div>
            <ul className="divide-y">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex h-[calc(var(--aw-px)*41)] items-center gap-3 px-3">
                  <Bone w={96 - i * 12} h={11} />
                  <Bone w={150 - ((i * 29) % 50)} h={24} r={6} className="max-md:hidden" />
                  <Bone w={76} h={26} r={6} className="ml-auto" />
                </li>
              ))}
            </ul>
            <div className="mt-auto flex min-h-[calc(var(--aw-px)*40)] items-center justify-between gap-3 border-t px-3 py-1.5">
              <Bone w={150} h={10} />
              <Bone w={88} h={28} r={6} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MapsBones() {
  return (
    <ul className="divide-y rounded-lg border bg-background">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center gap-3 px-3.5 py-3">
          <Bone w={160 - i * 30} h={11} />
          <Bone w={48} h={18} r={9} />
          <Bone w={36} h={20} r={10} className="ml-auto" />
        </li>
      ))}
    </ul>
  );
}

// ---------------- the page ----------------

type Dlg =
  | { kind: "set"; card: SlotCard; slot: SlotId; value: SlotValue }
  | { kind: "remove-value"; card: SlotCard; slot: SlotId; value: SlotValue }
  | { kind: "switch-slot"; card: SlotCard; to: SlotId }
  | { kind: "limits"; card: SlotCard }
  | { kind: "add" }
  | { kind: "replace"; k: IntegrationKey }
  | { kind: "rename"; k: IntegrationKey }
  | { kind: "remove"; k: IntegrationKey }
  | { kind: "switch"; k: IntegrationKey; on: boolean; from: IntegrationKey | null }
  | null;

const isMaps = (c: Card | undefined): c is MapsCard => Boolean(c && !c.slotted);

/**
 * Settings › Integrations (owner redesign of v2): ONE card that always reaches the bottom of the
 * screen (FillPage) and never makes the page scroll. The open row takes all the height left; the
 * closed rows after it sit at the bottom of the card. Each service is one accordion row (drag ⠿, logo, name, one status, the keys
 * in use, chevron); one row is open at a time, the first in the user's own order on load. The open
 * row's panel scrolls inside when it is taller than the space left. Stripe, Resend, Turnstile and
 * WhatsApp: the Keys in use switch, then the Test and Live slots side by side (stacked on phones).
 * Google Maps keeps its list of keys. Resend also shows the Emails block (sent / left / resets).
 * The order is per user: drag, or ↑ ↓ on the handle; saved at once (design/batch-24 contract).
 */
export function IntegrationsView({ skeleton }: { /** The route's loader: the same card, every value a bone, nothing asked. */ skeleton?: boolean }) {
  const [cards, setCards] = useState<Card[] | "failed" | null>(null);
  const [order, setOrder] = useState<CardId[]>([...CARDS]);
  /** The open row; undefined = not picked yet: the first in the user's order. null = all closed. */
  const [picked, setPicked] = useState<CardId | null | undefined>(undefined);
  const [testing, setTesting] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);

  const load = useCallback(async () => {
    try {
      const list = await cardsApi.list();
      setCards(list);
      const next = normalizeOrderOf(list);
      setOrder(next);
      setPicked((p) => (p === undefined ? next[0] : p));
    } catch {
      setCards("failed");
    }
  }, []);
  useEffect(() => {
    if (skeleton) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load sets state after the answer, not synchronously
    void load();
  }, [load, skeleton]);

  /** A write answered the updated card: put it in place. */
  const put = (next: Card) => setCards((list) => (Array.isArray(list) ? list.map((c) => (c.service === next.service ? next : c)) : list));
  const reloadMaps = async () => put(await cardsApi.get("maps"));
  const list = Array.isArray(cards) ? cards : [];
  const mapsCard = list.find(isMaps);
  const mapsKeys = mapsCard?.keys ?? [];
  const mapsInUse = mapsKeys.filter((k) => k.active);
  const mapsCat = { service: "maps" as const, label: mapsCard?.label ?? CARD_LABEL.maps, logoUrl: mapsCard?.logoUrl, kinds: mapsCard?.kinds ?? [] };

  /** Test every testable value of a slot, one after the other (the newest card comes back each time). */
  const testSlot = async (card: SlotCard, slot: SlotId) => {
    setTesting(`${card.service}.${slot}`);
    try {
      let next: SlotCard = card;
      for (const v of card.slots[slot].values.filter((x) => x.set && testable({ service: card.service, kind: x.kind }))) next = await cardsApi.test(card.service, slot, v.kind);
      put(next);
      const t = slotTest(next.slots[slot]);
      if (t) say(t.ok ? `${card.label} ${SLOT_LABEL[slot]}: the test worked.` : `${card.label} ${SLOT_LABEL[slot]}: the test failed: ${sentenceEnd(t.message ?? "the service refused it")}`);
    } catch (err) {
      say(keyError(err));
    } finally {
      setTesting(null);
    }
  };
  const testMapsKey = async (k: IntegrationKey) => {
    setTesting(k.id);
    try {
      const t = await integrationsApi.test(k.id);
      await reloadMaps();
      say(t.lastTest?.ok ? `${quote(t.name)} works.` : `${quote(t.name)}: the test failed: ${sentenceEnd(t.lastTest?.message ?? "the service refused it")}`);
    } catch (err) {
      say(keyError(err));
    } finally {
      setTesting(null);
    }
  };

  // The user's own order: saved at once; on an error it goes back and says so (only the newest save counts).
  const orderSeq = useRef(0);
  const reorder = (id: CardId, to: number, focus = false) => {
    const from = order.indexOf(id);
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const prev = order;
    const next = moved(order, from, to);
    setOrder(next);
    // A keyboard move keeps the focus on the moved row's handle.
    if (focus) requestAnimationFrame(() => document.getElementById(`int-handle-${id}`)?.focus());
    const mine = ++orderSeq.current;
    cardsApi.order(next).then(
      () => mine === orderSeq.current && say(`Order saved: ${CARD_LABEL[id]} is now ${to + 1} of ${next.length}.`),
      (err) => {
        if (mine !== orderSeq.current) return;
        setOrder(prev);
        say(`Could not save the order: ${sentenceEnd(keyError(err))} It is back as it was.`);
      }
    );
  };
  const { listRef, over: dragOver, handle: dragHandle } = useRowDrag(order, (id, to) => reorder(id, to, true));

  const loading = skeleton || cards === null;
  const failed = cards === "failed";
  const openId = loading ? order[0] : picked === undefined ? order[0] : picked;

  /** The open row's panel. */
  const panel = (id: CardId) => {
    const c = list.find((x) => x.service === id);
    if (!c) return <LoadFailed what={`${CARD_LABEL[id]} keys`} onRetry={() => void load()} />;
    if (!c.slotted)
      return (
        <>
          <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className={cn("flex min-w-0 flex-1 basis-[calc(var(--aw-px)*260)] items-start gap-1.5 text-muted-foreground [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0", T(12))}>
              <IconInfo />
              <span>One key of each kind is on at a time. Turning a key on turns the other one off.</span>
            </p>
            {c.keys.length > 0 && (
              <Button size="sm" onClick={() => setDlg({ kind: "add" })} className="max-md:w-full">
                <IconAddLine />
                Add a key
              </Button>
            )}
          </div>
          <MapsList
            keys={c.keys}
            testing={testing}
            onAdd={() => setDlg({ kind: "add" })}
            onSwitch={(k, on) => setDlg({ kind: "switch", k, on, from: on ? (c.keys.find((x) => x.active && x.kind === k.kind && x.id !== k.id) ?? null) : null })}
            onReplace={(k) => setDlg({ kind: "replace", k })}
            onRename={(k) => setDlg({ kind: "rename", k })}
            onRemove={(k) => setDlg({ kind: "remove", k })}
            onTest={(k) => void testMapsKey(k)}
          />
        </>
      );
    return (
      <>
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className={cn("font-medium", T(12.5))}>Keys in use</span>
          <ModeSwitch state={c} onPick={(to) => setDlg({ kind: "switch-slot", card: c, to })} />
          <span className={cn("min-w-0 text-muted-foreground max-md:basis-full", T(12))}>The app uses only the {SLOT_LABEL[c.activeSlot]} keys.</span>
        </div>
        {c.usage && <EmailsBlock u={c.usage} onEdit={() => setDlg({ kind: "limits", card: c })} />}
        <div className="grid gap-3 @min-[760px]:grid-cols-2">
          {SLOTS.map((s) => (
            <SlotPanel
              key={s}
              state={c}
              slot={c.slots[s]}
              testing={testing === `${id}.${s}`}
              onSet={(value) => setDlg({ kind: "set", card: c, slot: s, value })}
              onRemove={(value) => setDlg({ kind: "remove-value", card: c, slot: s, value })}
              onTest={() => void testSlot(c, s)}
            />
          ))}
        </div>
      </>
    );
  };

  /** One accordion row: the head (one line) and, when open, its panel. */
  const row = (id: CardId, i: number) => {
    const c = list.find((x) => x.service === id);
    const label = c?.label ?? CARD_LABEL[id];
    const open = openId === id;
    const st = c ? statusAndTip(c) : null;
    const maps = isMaps(c) ? c : null;
    const on = maps ? maps.keys.filter((k) => k.active).length : 0;
    if (loading)
      return (
        <>
          <RowBones i={i} />
          {open && (
            <div className="min-h-0 flex-1 overflow-hidden border-t">
              {id === "maps" ? (
                <div className="px-4 pt-3 pb-4">
                  <MapsBones />
                </div>
              ) : (
                <PanelBones />
              )}
            </div>
          )}
        </>
      );
    return (
      <>
        <div className={cn("relative flex h-[calc(var(--aw-px)*52)] shrink-0 items-center gap-3 pr-4 pl-2.5 max-md:gap-2 max-md:pr-3 max-md:pl-1.5", open ? "bg-muted/30" : "hover:bg-muted/40")}>
          <Tip label="Drag to change the order. Keys: ↑ ↓">
            <button
              type="button"
              id={`int-handle-${id}`}
              aria-label={`Move ${label}, place ${i + 1} of ${order.length}. Up and down arrows move it.`}
              {...dragHandle(id, i)}
              className={cn(HANDLE_CLASS, "relative z-10 ml-0 h-10 w-6 [&_svg]:size-4")}
            >
              <IconDragHandle />
            </button>
          </Tip>
          <span className="grid size-[calc(var(--aw-px)*32)] shrink-0 place-items-center rounded-[var(--radius)] border bg-background">
            <ServiceLogo name={label} url={c?.logoUrl} size={20} />
          </span>
          <h2 className="flex min-w-0 shrink items-center">
            {/* The whole row opens it (the button's ::after covers the row); the handle and the status sit above. */}
            <button
              type="button"
              id={`int-${id}`}
              aria-expanded={open}
              aria-controls={`int-panel-${id}`}
              onClick={() => setPicked(open ? null : id)}
              className={cn("min-w-0 truncate text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset", T(14))}
            >
              {label}
            </button>
          </h2>
          {st && <StatusPill status={st.status} tip={st.tip} />}
          <span className={cn("ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground", T(12))}>
            {c?.slotted ? (
              <>
                <span className="max-md:hidden">Keys in use</span>
                <span className={cn("inline-flex h-5 items-center gap-1.5 rounded-full border bg-background px-2 font-medium text-foreground", T(11.5))}>
                  <span className="sr-only md:hidden">Keys in use: </span>
                  <i aria-hidden className={cn("size-1.5 rounded-full", MODE_DOT[c.activeSlot])} />
                  {SLOT_LABEL[c.activeSlot]}
                </span>
              </>
            ) : maps ? (
              <span className="max-md:hidden">
                {on} key{on === 1 ? "" : "s"} on
              </span>
            ) : null}
          </span>
          <IconChevron className={cn("size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
        </div>
        {open && (
          <div id={`int-panel-${id}`} role="region" aria-labelledby={`int-${id}`} className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain border-t px-4 pt-3 pb-4 max-md:px-3">
            {panel(id)}
          </div>
        )}
      </>
    );
  };

  return (
    <FillPage>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <p className={cn("-mt-3 mb-4 flex items-center gap-1.5 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-teal-600", T(12))}>
        <IconShield />
        <span className="min-w-0">Stored encrypted. The full key is never shown again after you save it.</span>
      </p>
      {failed ? (
        <LoadFailed what="integrations" onRetry={() => void load()} />
      ) : (
        <section aria-label="Services" aria-busy={loading || undefined} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
          <ul ref={listRef} className="flex min-h-0 flex-1 flex-col divide-y">
            {order.map((id, i) => {
              const over = dragOver;
              const dragged = over?.key === id;
              const from = over ? order.indexOf(over.key) : -1;
              // The drop line sits on the line above the row (moving up) or below it (moving down).
              const line = over && !dragged && over.to === i ? (over.to < from ? "top" : "bottom") : null;
              return (
                <li key={id} data-drag-row="" className={cn("relative flex flex-col", openId === id ? "min-h-0 flex-1" : "shrink-0", dragged && "bg-muted/60 opacity-70")}>
                  {line && <span aria-hidden className={cn("absolute inset-x-0 z-20 h-[calc(var(--aw-px)*3)] bg-primary", line === "top" ? "-top-[calc(var(--aw-px)*2)]" : "-bottom-[calc(var(--aw-px)*2)]")} />}
                  {row(id, i)}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {dlg?.kind === "set" && (
        <SetSlotValueDialog
          card={dlg.card}
          slot={dlg.slot}
          value={dlg.value}
          onClose={() => setDlg(null)}
          onSave={async (value, password) => {
            const { card: c, slot, value: v } = dlg;
            const next = await cardsApi.set(c.service, slot, v.kind, value, password);
            put(next);
            const t = next.slots[slot].values.find((x) => x.kind === v.kind)?.lastTest;
            const name = `${SLOT_LABEL[slot]} ${kindOf(c, v.kind).label.toLowerCase()}`;
            say(t && !t.ok ? `The ${name} is saved, but the test failed: ${sentenceEnd(t.message ?? "the service refused it")}` : `The ${name} is saved${t ? " and tested" : ""}.`);
          }}
        />
      )}
      {dlg?.kind === "remove-value" && (
        <RemoveSlotValueDialog
          card={dlg.card}
          slot={dlg.slot}
          value={dlg.value}
          onClose={() => setDlg(null)}
          onRemove={async (password) => {
            put(await cardsApi.remove(dlg.card.service, dlg.slot, dlg.value.kind, password));
            say(`The ${SLOT_LABEL[dlg.slot]} ${kindOf(dlg.card, dlg.value.kind).label.toLowerCase()} is removed.`);
          }}
        />
      )}
      {dlg?.kind === "switch-slot" && (
        <SwitchSlotDialog
          card={dlg.card}
          to={dlg.to}
          onClose={() => setDlg(null)}
          onSave={async (password) => {
            const next = await cardsApi.mode(dlg.card.service, dlg.to, password);
            put(next);
            say(`${next.label} uses the ${SLOT_LABEL[dlg.to]} keys now.`);
          }}
        />
      )}
      {dlg?.kind === "limits" && (
        <ResendLimitsDialog
          card={dlg.card}
          onClose={() => setDlg(null)}
          onSave={async (daily, monthly) => {
            put(await cardsApi.resendLimits(daily, monthly));
            say(`Limits saved: ${daily != null ? `${n(daily)} a day, ` : "no daily limit, "}${n(monthly)} a month.`);
          }}
        />
      )}

      {dlg?.kind === "add" && (
        <AddKeyDialog
          catalog={mapsCat}
          inUse={Object.fromEntries(mapsCat.kinds.map((x) => [x.kind, mapsInUse.find((k) => k.kind === x.kind)?.name]))}
          onClose={() => setDlg(null)}
          onSave={async (v: AddKeyValues) => {
            const from = mapsInUse.find((k) => k.kind === v.kind) ?? null;
            const k = await integrationsApi.add({ service: "maps", ...v });
            await reloadMaps();
            const off = k.active && from ? ` ${quote(from.name)} is off.` : "";
            say(!k.lastTest || k.lastTest.ok ? `Key saved and tested. It ends in ${k.last4}.${k.active ? ` ${quote(k.name)} is now in use.${off}` : ""}` : `${quote(k.name)} is saved, but the test failed: ${sentenceEnd(k.lastTest.message ?? "the service refused it")}${off}`);
          }}
        />
      )}
      {dlg?.kind === "replace" && (
        <ReplaceKeyDialog
          k={dlg.k}
          kind={mapsCat.kinds.find((x) => x.kind === dlg.k.kind) ?? { kind: dlg.k.kind, label: dlg.k.kindLabel, secret: true, showFull: false }}
          catalog={mapsCat}
          onClose={() => setDlg(null)}
          onSave={async (value, password) => {
            const k = await integrationsApi.replace(dlg.k.id, value, password);
            await reloadMaps();
            say(!k.lastTest || k.lastTest.ok ? `Key replaced and tested. It ends in ${k.last4}.` : `${quote(k.name)} is replaced, but the test failed: ${sentenceEnd(k.lastTest.message ?? "the service refused it")}`);
          }}
        />
      )}
      {dlg?.kind === "rename" && (
        <RenameKeyDialog
          k={dlg.k}
          onClose={() => setDlg(null)}
          onSave={async (name) => {
            await integrationsApi.rename(dlg.k.id, name);
            await reloadMaps();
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
            await reloadMaps();
            say(`${quote(dlg.k.name)} is removed.`);
          }}
        />
      )}
      {dlg?.kind === "switch" && (
        <SwitchKeyDialog
          catalog={mapsCat}
          k={dlg.k}
          on={dlg.on}
          from={dlg.from}
          onClose={() => setDlg(null)}
          onSave={async (password) => {
            const { k, on, from } = dlg;
            if (on) await integrationsApi.activate(k.id, password);
            else await integrationsApi.deactivate(k.id, password);
            await reloadMaps();
            say(on ? `${quote(k.name)} is now in use.${from ? ` ${quote(from.name)} is off.` : ""}` : `${quote(k.name)} is off.`);
          }}
        />
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </FillPage>
  );
}

/** The cards' order as the server sent it (the user's own), made safe. */
const normalizeOrderOf = (list: Card[]) => normalizeOrder(list.map((c) => c.service));
