"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { UnsavedBar, useLeaveWarning } from "@/components/app/unsaved-bar";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import {
  IconActionLog,
  IconBrands,
  IconCategories,
  IconChannels,
  IconCopy,
  IconDashboard,
  IconFormSettings,
  IconInfo,
  IconUsers,
  type AppIconProps,
} from "@/components/app/icons";
import { IconBookings, IconCalendar, IconProducts, IconVehicleClasses } from "@/components/app/products/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { ordered, setPage, toggleKey, viewKey, type PermissionCatalogue, type PermissionPageDef } from "@/lib/permissions";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { Avatar } from "./cells";
import { IconLabels } from "@/components/app/products/icons";
import { IconLegal } from "@/components/app/legal/icons";

/** The same icons as the menu. */
export const PAGE_ICON: Record<string, ComponentType<AppIconProps>> = {
  dashboard: IconDashboard,
  calendar: IconCalendar,
  bookings: IconBookings,
  products: IconProducts,
  labels: IconLabels,
  categories: IconCategories,
  "vehicle-classes": IconVehicleClasses,
  users: IconUsers,
  "action-log": IconActionLog,
  brands: IconBrands,
  channels: IconChannels,
  "form-settings": IconFormSettings,
  legal: IconLegal,
};

const firstName = (u: UserSummary) => userName(u).split(/\s+/)[0];
const allKeys = (cat: PermissionCatalogue) => cat.groups.flatMap((g) => g.pages.flatMap((p) => p.actions.map((a) => a.key)));

/**
 * A manager's permissions (design/permissions, choices 1–9). Settings-style groups like
 * the sidebar; one row per page: its icon, "x of y" (or "Hidden from the menu"), the tick
 * boxes with View first, All / None. Nothing saves on each click: changed ticks get an
 * amber dot, a floating bar says "N changes not saved · Discard · Save changes".
 * "Copy from another manager" replaces the ticks (you still save).
 */
export function PermissionsView({
  user,
  catalogue,
  permissions,
  notManager,
}: {
  user: UserSummary | null;
  catalogue: PermissionCatalogue | null;
  permissions: string[] | null;
  notManager: boolean;
}) {
  usePageCrumbs(user ? [{ label: userName(user), href: `/users?open=${encodeURIComponent(user.id)}` }, { label: "Permissions" }] : null);
  const [saved, setSaved] = useState<Set<string>>(() => new Set(permissions ?? []));
  const [draft, setDraft] = useState<Set<string>>(() => new Set(permissions ?? []));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const changed = useMemo(() => {
    const out = new Set<string>();
    for (const k of draft) if (!saved.has(k)) out.add(k);
    for (const k of saved) if (!draft.has(k)) out.add(k);
    return out;
  }, [draft, saved]);

  // Leaving with changes not saved: the browser asks.
  useLeaveWarning(changed.size > 0);

  if (!user || !catalogue || (!permissions && !notManager)) {
    return (
      <div className="grid min-h-[50svh] place-items-center text-center">
        <p className="text-sm text-muted-foreground">Could not load the permissions. Try again in a moment.</p>
      </div>
    );
  }

  const name = firstName(user);
  const pages = catalogue.groups.flatMap((g) => g.pages);
  const total = catalogue.total || allKeys(catalogue).length;
  const visible = pages.filter((p) => draft.has(viewKey(p))).length;

  async function save() {
    if (!user || !catalogue || pending) return;
    setPending(true);
    setError(null);
    try {
      const answer = await api<{ permissions: string[] }>(`/users/${encodeURIComponent(user.id)}/permissions`, {
        method: "PUT",
        body: { permissions: ordered(catalogue, draft) },
      });
      const next = new Set(answer.permissions);
      setSaved(next);
      setDraft(new Set(next));
      setToast({ id: Date.now(), text: `Saved. ${name} has ${next.size} of ${total} actions.` });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="pb-24">
      {/* Header: the manager, and "Copy from another manager". */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="[&>span]:size-11 [&>span]:text-[calc(var(--aw-px)*13)]">
            <Avatar user={user} invite={false} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{userName(user)}</h1>
            <p className="mt-0.5 flex min-w-0 items-center gap-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">
              <span className="shrink-0 rounded-[calc(var(--aw-px)*5)] border bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-medium">Manager</span>
              <Truncate text={user.email} />
            </p>
          </div>
        </div>
        {!notManager && (
          <Button variant="outline" onClick={() => setCopyOpen(true)} disabled={pending}>
            <IconCopy />
            Copy from another manager
          </Button>
        )}
      </div>

      {notManager ? (
        <p className="rounded-(--radius) border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Only managers have permissions. The owner can do everything; fleet users only see My trips.
        </p>
      ) : (
        <>
          {/* Summary + meter. */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))]">
              <b className="font-semibold tabular-nums">
                {draft.size} of {total} actions
              </b>
              <span className="text-muted-foreground tabular-nums">
                {" "}
                · {visible} of {pages.length} pages in the menu
              </span>
            </p>
            <span aria-hidden className="h-1.5 w-[calc(var(--aw-px)*260)] max-w-full overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-brand transition-[width]" style={{ width: `${Math.round((draft.size / total) * 100)}%` }} />
            </span>
          </div>
          <p className="mb-6 flex items-start gap-1.5 border-b pb-4 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
            <IconInfo className="mt-px size-3.5 shrink-0" />
            Changes work on {name}&apos;s next click. No need to log out. Every change goes to the Action log.
          </p>

          {catalogue.groups.map((g) => {
            const keys = g.pages.flatMap((p) => p.actions.map((a) => a.key));
            const on = keys.filter((k) => draft.has(k)).length;
            return (
              <section key={g.label} aria-label={g.label} className="mb-6">
                <h2 className="mb-1 flex items-center gap-3 text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold">
                  {g.label}
                  <span aria-hidden className="h-px flex-1 bg-border" />
                  <span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-normal text-muted-foreground tabular-nums">
                    {on} of {keys.length}
                  </span>
                </h2>
                <ul className="divide-y">
                  {g.pages.map((p) => (
                    <PageRow key={p.id} page={p} draft={draft} changed={changed} disabled={pending} onChange={setDraft} />
                  ))}
                </ul>
              </section>
            );
          })}

          <p className="flex items-start gap-1.5 border-t pt-4 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
            <IconInfo className="mt-px size-3.5 shrink-0" />
            Always open: Help, Settings › Account, Settings › Security. Settings › General: the owner only.
          </p>
        </>
      )}

      {/* The unsaved bar (floating, shared). */}
      {changed.size > 0 && (
        <UnsavedBar error={error} pending={pending} onDiscard={() => setDraft(new Set(saved))} onSave={() => void save()}>
          <b className="font-semibold tabular-nums">{changed.size === 1 ? "1 change" : `${changed.size} changes`}</b> not saved
        </UnsavedBar>
      )}

      {copyOpen && catalogue && (
        <CopyDialog
          user={user}
          total={total}
          onClose={() => setCopyOpen(false)}
          onPick={(keys) => {
            setDraft(new Set(keys));
            setCopyOpen(false);
          }}
        />
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** One page: icon, name and "x of y", the tick boxes (View first), All / None. */
function PageRow({
  page,
  draft,
  changed,
  disabled,
  onChange,
}: {
  page: PermissionPageDef;
  draft: Set<string>;
  changed: Set<string>;
  disabled: boolean;
  onChange: (next: Set<string>) => void;
}) {
  const Icon = PAGE_ICON[page.id] ?? IconDashboard;
  const view = viewKey(page);
  const seen = draft.has(view);
  const on = page.actions.filter((a) => draft.has(a.key)).length;
  const all = on === page.actions.length;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 md:flex-nowrap">
      <span className="flex w-[calc(var(--aw-px)*190)] min-w-0 shrink-0 items-center gap-3 max-md:w-full">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-(--radius-control)", seen ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground")}>
          <Icon className="size-[calc(var(--aw-px)*18)]" />
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className={cn("truncate text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-medium", !seen && "text-muted-foreground")}>{page.label}</span>
          <span className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
            {seen ? `${on} of ${page.actions.length}` : "Hidden from the menu"}
          </span>
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {page.actions.map((a, i) => {
          const ticked = draft.has(a.key);
          const dirty = changed.has(a.key);
          return (
            <span key={a.key} className="flex items-center gap-1.5">
              <label
                className={cn(
                  "relative inline-flex h-8 cursor-pointer items-center gap-2 rounded-(--radius-control) border px-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50 max-md:h-10",
                  ticked ? "border-brand/40 bg-brand-soft" : "bg-card hover:bg-muted/60",
                  i === 0 && "font-semibold",
                  dirty && "ring-2 ring-amber-500/40",
                  disabled && "cursor-default opacity-70"
                )}
              >
                <input
                  type="checkbox"
                  checked={ticked}
                  disabled={disabled}
                  onChange={(e) => onChange(toggleKey(draft, page, a.key, e.target.checked))}
                  className="size-3.5 accent-[var(--brand)]"
                />
                {a.label}
                {dirty && <span aria-label="Not saved" className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500 ring-2 ring-background" />}
              </label>
              {/* A small divider after View. */}
              {i === 0 && page.actions.length > 1 && <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />}
            </span>
          );
        })}
      </span>
      {page.actions.length > 1 && (
        <span className="flex shrink-0 items-center gap-3 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium max-md:ml-[calc(var(--aw-px)*44)]">
          <button type="button" disabled={disabled || all} onClick={() => onChange(setPage(draft, page, true))} className="underline-offset-3 hover:underline disabled:text-muted-foreground disabled:no-underline">
            All
          </button>
          <button type="button" disabled={disabled || on === 0} onClick={() => onChange(setPage(draft, page, false))} className="underline-offset-3 hover:underline disabled:text-muted-foreground disabled:no-underline">
            None
          </button>
        </span>
      )}
    </li>
  );
}

type Other = { user: UserSummary; keys: string[] | null };

/** "Copy from another manager": the other managers with their count; picking one replaces the ticks (not saved yet). */
function CopyDialog({ user, total, onClose, onPick }: { user: UserSummary; total: number; onClose: () => void; onPick: (keys: string[]) => void }) {
  const [others, setOthers] = useState<Other[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const page = toPage(await api<Parameters<typeof toPage<UserSummary>>[0]>("/users?role=MANAGER&size=100&sort=name&dir=asc"));
        const list = page.items.filter((u) => u.id !== user.id && u.role === "MANAGER");
        const withKeys = await Promise.all(
          list.map(async (u) => ({
            user: u,
            keys: await api<{ permissions: string[] }>(`/users/${encodeURIComponent(u.id)}/permissions`).then(
              (r) => r.permissions,
              () => null
            ),
          }))
        );
        if (live) setOthers(withKeys.filter((o) => o.keys !== null));
      } catch (err) {
        if (live) setError(errorMessage(err));
      }
    })();
    return () => {
      live = false;
    };
  }, [user.id]);

  const chosen = others?.find((o) => o.user.id === picked) ?? null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md" className="gap-3">
        <DialogHeader>
          <DialogTitle>Copy from another manager</DialogTitle>
          <DialogDescription>Their ticks replace {firstName(user)}&apos;s. Nothing is saved until you click Save changes.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Manager" className="flex max-h-[50svh] flex-col gap-1.5 overflow-y-auto">
          {error && <p className="text-xs text-destructive">{error}</p>}
          {!others && !error
            ? [0, 1, 2].map((i) => <Bone key={i} w="100%" h={44} r={8} />)
            : others?.length === 0 && <p className="py-2 text-sm text-muted-foreground">No other manager yet.</p>}
          {others?.map((o) => {
            const on = picked === o.user.id;
            return (
              <label
                key={o.user.id}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-(--radius-control) border px-3 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  on ? "border-brand/50 bg-brand-soft" : "hover:bg-muted/60"
                )}
              >
                <input type="radio" name="copy-from" checked={on} onChange={() => setPicked(o.user.id)} className="size-4 accent-[var(--brand)]" />
                <Avatar user={o.user} invite={false} />
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <Truncate text={userName(o.user)} className="text-sm font-medium" />
                  <Truncate text={o.user.email} className="text-xs text-muted-foreground" />
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {o.keys?.length ?? 0} of {total}
                </span>
              </label>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => (chosen?.keys ? onPick(chosen.keys) : setError("Pick a manager first."))}>Copy their ticks</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
