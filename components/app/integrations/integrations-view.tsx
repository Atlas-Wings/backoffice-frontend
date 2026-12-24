"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { IconCloudCross, RowMenu, type MenuItem } from "@/components/app/config/kit";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { PageHeader } from "@/components/app/page-ui";
import { Tip } from "@/components/app/tip";
import { HANDLE_CLASS, moved, useRowDrag } from "@/components/app/products/row-drag";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { integrationsApi, SERVICE_COPY, shownValue, statusOf, testable, type IntegrationKey, type ServiceId, type ServiceStatus, type TestResult } from "@/lib/integrations";
import { CARD_LABEL, CARDS, cardsApi, kindOf, missingLabels, shownOf, SLOT_KINDS, SLOT_LABEL, SLOTS, slotTest, type Card, type CardId, type MapsCard, type ResendUsage, type Slot, type SlotCard, type SlotId, type SlotService, type SlotValue, normalizeOrder } from "@/lib/integrations-v2";
import { cn } from "@/lib/utils";
import { IconAddLine, IconDanger, IconInfo, IconKey, IconNotSet, IconOk, IconRename, IconReplace, IconShield, IconTest, IconTrash, IconDragHandle, IconMoveDown, IconMoveUp } from "./icons";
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

const STATUS: Record<ServiceStatus, { label: string; icon: ReactNode; className: string }> = {
  ok: { label: "Connected", icon: <IconOk />, className: "text-emerald-700 dark:text-emerald-400" },
  none: { label: "Not set", icon: <IconNotSet />, className: "text-muted-foreground" },
  error: { label: "Error", icon: <IconDanger />, className: "text-destructive" },
};

function StatusBadge({ status }: { status: ServiceStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 font-medium whitespace-nowrap [&_svg]:size-3", T(11.5), s.className)}>
      {s.icon}
      {s.label}
    </span>
  );
}

const MODE_DOT: Record<SlotId, string> = { test: "bg-amber-500", live: "bg-violet-600" };

/** A slot service: "Not set" while the active slot misses a required value; "Error" when its last test failed. */
function slotStatus(c: SlotCard): ServiceStatus {
  const a = c.slots[c.activeSlot];
  if (!a.complete || !a.values.some((v) => v.set)) return "none";
  const t = slotTest(a);
  return t && !t.ok ? "error" : "ok";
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

function TestLine({ test, testing, wide }: { test: TestResult | null; testing: boolean; wide?: boolean }) {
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
        className={cn("inline-flex min-w-0 items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0", T(12), test.ok ? "text-muted-foreground [&_svg]:text-emerald-600" : "text-destructive")}
      >
        {test.ok ? <IconOk /> : <IconDanger />}
        <span className="truncate">
          {text}
          {/* WhatsApp: the number and its verified name; a failure: the service's words. */}
          {wide && test.message && (!test.ok || test.message.startsWith("+")) && ` · ${test.message}`}
        </span>
      </span>
    </TableTip>
  );
}

// ---------------- the card ----------------

function Card({
  id,
  logoUrl,
  status,
  extra,
  right,
  handle,
  menu,
  children,
}: {
  id: ServiceId;
  /** The drag handle (before the logo) and the ⋯ menu with Move up / Move down (end of the head). */
  handle?: ReactNode;
  menu?: ReactNode;
  logoUrl?: string | null;
  /** null = a bone (loading). */
  status: ServiceStatus | null | "hidden";
  extra?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  const label = CARD_LABEL[id];
  return (
    <section aria-labelledby={`int-${id}`} className="group/row @container rounded-xl border bg-card">
      <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-3 pt-4 pr-4 pb-3.5 max-md:pr-3", handle ? "pl-2.5 max-md:pl-2" : "pl-4 max-md:pl-3.5")}>
        {handle}
        <span className="grid size-[calc(var(--aw-px)*40)] shrink-0 place-items-center rounded-[calc(var(--radius)*1.05)] border bg-background">
          <ServiceLogo name={label} url={logoUrl} size={24} />
        </span>
        <span className="flex min-w-0 flex-1 basis-[calc(var(--aw-px)*220)] flex-col gap-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 id={`int-${id}`} className={cn("min-w-0 truncate font-semibold", T(15))}>
              {label}
            </h2>
            {status === null ? <Bone w={74} h={14} r={7} /> : status !== "hidden" && <StatusBadge status={status} />}
            {extra}
          </span>
          <span className={cn("line-clamp-2 text-muted-foreground", T(12.5))}>{SERVICE_COPY[id].purpose}</span>
        </span>
        {right && <span className="ml-auto flex shrink-0 items-center gap-2 max-md:order-last max-md:w-full max-md:[&>*]:flex-1">{right}</span>}
        {menu && <span className="-mr-1 shrink-0 max-md:ml-auto">{menu}</span>}
      </header>
      <div className="border-t px-4 pt-3.5 pb-4 max-md:px-3.5">{children}</div>
    </section>
  );
}

/** Test | Live: exactly one is on. A slot that misses a required value can't be picked (its reason in the tooltip). */
function ModeSwitch({ state, onPick, bones }: { state: SlotCard | null; onPick: (s: SlotId) => void; bones?: boolean }) {
  if (bones || !state) return <Bone w={132} h={32} r={8} className="max-md:w-full!" />;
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
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex-1 max-md:py-2",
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

/** One slot (Test or Live): its values, then its test. The active one is green-edged. */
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
    <div className={cn("@container/slot flex min-w-0 flex-col rounded-lg border", active ? "border-emerald-600/45 bg-emerald-50/40 dark:border-emerald-500/40 dark:bg-emerald-500/5" : "bg-background")}>
      <div className="flex items-center gap-2 border-b px-3.5 py-2.5">
        <i aria-hidden className={cn("size-2 rounded-full", MODE_DOT[slot.slot])} />
        <b className={cn("font-semibold", T(13))}>{SLOT_LABEL[slot.slot]}</b>
        {active ? (
          <span className={cn("inline-flex h-[18px] items-center gap-1 rounded-full bg-emerald-100 px-1.5 font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 [&_svg]:size-[calc(var(--aw-px)*11)]", T(10.5))}>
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
            <li key={v.kind} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3.5 py-2.5 @min-[440px]/slot:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_auto]">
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
      <div className="mt-auto flex min-h-[calc(var(--aw-px)*44)] items-center gap-3 border-t px-3.5 py-2">
        <span className="flex min-w-0 flex-1">{any && canTest ? <TestLine test={slotTest(slot)} testing={testing} wide /> : <span className={cn("text-muted-foreground", T(12))}>{any ? "Can't be tested online" : "No keys yet"}</span>}</span>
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

function SlotBones({ service }: { service: SlotService }) {
  return (
    <div className="grid gap-3 @min-[760px]:grid-cols-2">
      {SLOTS.map((s) => (
        <div key={s} className="flex flex-col rounded-lg border bg-background">
          <div className="flex items-center gap-2 border-b px-3.5 py-2.5">
            <i aria-hidden className={cn("size-2 rounded-full", MODE_DOT[s])} />
            <b className={cn("font-semibold", T(13))}>{SLOT_LABEL[s]}</b>
            <Bone w={58} h={18} r={9} />
          </div>
          <ul className="divide-y">
            {SLOT_KINDS[service].map((label, i) => (
              <li key={label} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className={cn("w-[9.5rem] min-w-0 shrink-0 truncate font-medium max-md:w-auto max-md:flex-1", T(12.5))}>{label}</span>
                <Bone w={150 - ((i * 29) % 50)} h={24} r={6} className="max-md:hidden" />
                <Bone w={76} h={26} r={6} className="ml-auto" />
              </li>
            ))}
          </ul>
          <div className="mt-auto flex min-h-[calc(var(--aw-px)*44)] items-center justify-between gap-3 border-t px-3.5 py-2">
            <Bone w={150} h={10} />
            <Bone w={88} h={28} r={6} />
          </div>
        </div>
      ))}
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
      <p className={cn("mb-2.5 flex items-start gap-1.5 text-muted-foreground [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0", T(12))}>
        <IconInfo />
        <span>One key of each kind is on at a time. Turning a key on turns the other one off.</span>
      </p>
      <ul className="divide-y rounded-lg border bg-background">
        {sorted.map((k) => {
          const failing = Boolean(k.active && k.lastTest && !k.lastTest.ok);
          return (
            <li
              key={k.id}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3.5 py-2.5 @min-[720px]:grid-cols-[minmax(0,1fr)_8rem_minmax(0,13rem)_auto]",
                k.active && "shadow-[inset_3px_0_0_var(--int-bar)] first:rounded-t-lg last:rounded-b-lg",
                failing ? "[--int-bar:var(--destructive)]" : "[--int-bar:var(--color-emerald-600)]"
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn("min-w-0 truncate font-medium", T(13), !k.active && "text-muted-foreground")} title={k.name}>
                  {k.name}
                </span>
                {k.active ? (
                  <span className={cn("inline-flex h-[18px] shrink-0 items-center gap-1 rounded-full px-1.5 font-semibold [&_svg]:size-[calc(var(--aw-px)*11)]", T(10.5), failing ? "bg-destructive/10 text-destructive" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300")}>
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

// ---------------- Resend: emails left + the plan limits ----------------

const n = (x: number) => x.toLocaleString("en");

/** The head chip: "N left this month · N left today", or "Daily quota reached" (red). Nothing before the first counted send. */
function UsageChip({ u }: { u: ResendUsage }) {
  const chip = cn("inline-flex h-5 max-w-full min-w-0 shrink items-center gap-1 rounded-full px-2 font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0", T(11.5));
  if (u.quotaReached)
    return (
      <span className={cn(chip, "bg-destructive/10 text-destructive")}>
        <IconDanger />
        <span className="truncate">{u.quotaReached === "daily" ? "Daily quota reached" : "Monthly quota reached"}</span>
      </span>
    );
  if (u.monthlyLeft == null) return null;
  const text = `${n(u.monthlyLeft)} left this month${u.dailyLeft != null ? ` · ${n(u.dailyLeft)} left today` : ""}`;
  return (
    <TableTip label={u.asOf ? `As of ${whenShort(u.asOf)} (the last email sent).` : "From the last email sent."} side="top">
      <span tabIndex={0} className={cn(chip, "bg-muted text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
        <span className="truncate">{text}</span>
      </span>
    </TableTip>
  );
}

/** Under the Resend head: the counts in words, the limits, and "Edit limits". */
function UsageRow({ u, onEdit }: { u: ResendUsage; onEdit: () => void }) {
  const limits = `${u.dailyLimit != null ? `${n(u.dailyLimit)} a day · ` : "No daily limit · "}${n(u.monthlyLimit)} a month`;
  const used =
    u.monthlyUsed == null
      ? "No email counted yet: the counts start with the next email sent."
      : `${n(u.monthlyUsed)} of ${n(u.monthlyLimit)} sent this month${u.dailyLimit != null && u.dailyUsed != null ? `, ${n(u.dailyUsed)} of ${n(u.dailyLimit)} today` : ""}${u.asOf ? ` · as of ${whenShort(u.asOf)}` : ""}.`;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-background px-3.5 py-2.5">
      <span className="flex min-w-0 flex-1 basis-[calc(var(--aw-px)*260)] flex-col gap-0.5">
        <span className={cn("font-medium", T(12.5))}>
          Email limits: <span className="font-normal text-muted-foreground">{limits}</span>
        </span>
        <span className={cn(u.quotaReached ? "text-destructive" : "text-muted-foreground", T(12))}>
          {u.quotaReached ? `Resend stopped sending: the ${u.quotaReached === "daily" ? "daily" : "monthly"} quota is reached until the ${u.quotaReached === "daily" ? "day" : "month"} ends (UTC).` : used}
        </span>
      </span>
      <Button variant="outline" size="sm" onClick={onEdit} className="max-md:w-full">
        <IconRename />
        Edit limits
      </Button>
    </div>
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
 * Settings › Integrations v2 (design/batch-24/integrations-v2-contract.md, FINAL): ONE page, one card
 * per service in the user's own order (drag ⠿, ↑ ↓ on it, or ⋯ Move up / Move down; saved at once).
 * Stripe, Resend, Turnstile and WhatsApp: a Test slot and a Live slot and a Test | Live switch; the app
 * uses only the active slot. Google Maps keeps its list of keys (one on per kind). Resend: emails left
 * and the plan limits.
 */
export function IntegrationsView({ skeleton }: { /** The route's loader: the same page, every value a bone, nothing asked. */ skeleton?: boolean }) {
  const [cards, setCards] = useState<Card[] | "failed" | null>(null);
  const [order, setOrder] = useState<CardId[]>([...CARDS]);
  const [testing, setTesting] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);

  const load = useCallback(async () => {
    try {
      const list = await cardsApi.list();
      setCards(list);
      setOrder(normalizeOrderOf(list));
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

  // The user's own card order: saved at once; on an error it goes back and says so (only the newest save counts).
  const orderSeq = useRef(0);
  const reorder = (id: CardId, to: number, focus = false) => {
    const from = order.indexOf(id);
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const prev = order;
    const next = moved(order, from, to);
    setOrder(next);
    // A keyboard move keeps the focus on the moved card's handle.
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
  const orderParts = (id: CardId, i: number) => {
    const label = CARD_LABEL[id];
    const handle = (
      <Tip label="Drag to change the order. Keys: ↑ ↓">
        <button
          type="button"
          id={`int-handle-${id}`}
          aria-label={`Move ${label}, place ${i + 1} of ${order.length}. Up and down arrows move it.`}
          disabled={skeleton}
          {...(skeleton ? {} : dragHandle(id, i))}
          className={cn(HANDLE_CLASS, "ml-0 h-10 w-6 [&_svg]:size-4")}
        >
          <IconDragHandle />
        </button>
      </Tip>
    );
    const menu = skeleton ? (
      <Bone w={28} h={28} r={6} />
    ) : (
      <RowMenu
        name={label}
        items={[
          i > 0 ? { label: "Move up", icon: <IconMoveUp />, onClick: () => reorder(id, i - 1) } : { label: "Move up", icon: <IconMoveUp />, disabled: true, reason: "It is already first." },
          i < order.length - 1 ? { label: "Move down", icon: <IconMoveDown />, onClick: () => reorder(id, i + 1) } : { label: "Move down", icon: <IconMoveDown />, disabled: true, reason: "It is already last." },
        ]}
      />
    );
    return { handle, menu };
  };

  const loading = skeleton || cards === null;
  const failed = cards === "failed";

  const card = (id: CardId, i: number) => {
    const c = list.find((x) => x.service === id);
    if (id === "maps") {
      const m = isMaps(c) ? c : null;
      return (
        <Card
          {...orderParts(id, i)}
          id={id}
          logoUrl={c?.logoUrl}
          status={loading ? null : m ? statusOf(m.keys) : "hidden"}
          right={
            m && m.keys.length > 0 ? (
              <Button onClick={() => setDlg({ kind: "add" })} className="max-md:h-10">
                <IconAddLine />
                Add a key
              </Button>
            ) : undefined
          }
        >
          {loading ? (
            <MapsBones />
          ) : !m ? (
            <LoadFailed what="Google Maps keys" onRetry={() => void load()} />
          ) : (
            <MapsList
              keys={m.keys}
              testing={testing}
              onAdd={() => setDlg({ kind: "add" })}
              onSwitch={(k, on) => setDlg({ kind: "switch", k, on, from: on ? (m.keys.find((x) => x.active && x.kind === k.kind && x.id !== k.id) ?? null) : null })}
              onReplace={(k) => setDlg({ kind: "replace", k })}
              onRename={(k) => setDlg({ kind: "rename", k })}
              onRemove={(k) => setDlg({ kind: "remove", k })}
              onTest={(k) => void testMapsKey(k)}
            />
          )}
        </Card>
      );
    }
    const state = c && c.slotted ? c : null;
    const usage = state?.usage;
    return (
      <Card
        {...orderParts(id, i)}
        id={id}
        logoUrl={c?.logoUrl}
        status={loading ? null : state ? slotStatus(state) : "hidden"}
        extra={usage && !loading ? <UsageChip u={usage} /> : undefined}
        right={loading || state ? <ModeSwitch state={state} bones={loading} onPick={(to) => state && setDlg({ kind: "switch-slot", card: state, to })} /> : undefined}
      >
        {loading ? (
          <SlotBones service={id} />
        ) : !state ? (
          <LoadFailed what={`${CARD_LABEL[id]} keys`} onRetry={() => void load()} />
        ) : (
          <>
            {usage && <UsageRow u={usage} onEdit={() => setDlg({ kind: "limits", card: state })} />}
            <div className="grid gap-3 @min-[760px]:grid-cols-2">
              {SLOTS.map((s) => (
                <SlotPanel
                  key={s}
                  state={state}
                  slot={state.slots[s]}
                  testing={testing === `${id}.${s}`}
                  onSet={(value) => setDlg({ kind: "set", card: state, slot: s, value })}
                  onRemove={(value) => setDlg({ kind: "remove-value", card: state, slot: s, value })}
                  onTest={() => void testSlot(state, s)}
                />
              ))}
            </div>
          </>
        )}
      </Card>
    );
  };

  return (
    <>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <p className={cn("-mt-3 mb-4 flex items-center gap-1.5 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600", T(12))}>
        <IconShield />
        <span className="min-w-0">Stored encrypted. The full key is never shown again after you save it.</span>
      </p>
      {failed ? (
        <LoadFailed what="integrations" onRetry={() => void load()} />
      ) : (
        <ul ref={listRef} aria-label="Services" className="flex flex-col gap-4 pb-8">
          {order.map((id, i) => {
            const over = dragOver;
            const dragged = over?.key === id;
            const from = over ? order.indexOf(over.key) : -1;
            // The drop line sits in the gap above the card (moving up) or below it (moving down).
            const line = over && !dragged && over.to === i ? (over.to < from ? "top" : "bottom") : null;
            return (
              <li key={id} data-drag-row="" className={cn("relative transition-opacity", dragged && "opacity-60 [&>section]:shadow-lg [&>section]:ring-2 [&>section]:ring-primary/40")}>
                {line && <span aria-hidden className={cn("absolute inset-x-1 h-[calc(var(--aw-px)*3)] rounded-full bg-primary", line === "top" ? "-top-[calc(var(--aw-px)*9.5)]" : "-bottom-[calc(var(--aw-px)*9.5)]")} />}
                {card(id, i)}
              </li>
            );
          })}
        </ul>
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
    </>
  );
}

/** The cards' order as the server sent it (the user's own), made safe. */
const normalizeOrderOf = (list: Card[]) => normalizeOrder(list.map((c) => c.service));
