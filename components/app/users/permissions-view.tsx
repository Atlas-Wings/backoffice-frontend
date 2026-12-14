"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { UnsavedBar, useLeaveWarning } from "@/components/app/unsaved-bar";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import {
  IconActionLog,
  IconDestinations,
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
import { ordered, setPages, viewKey, type PermissionCatalogue } from "@/lib/permissions";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { Avatar } from "./cells";
import { PermissionMatrix } from "./permission-matrix";
import { IconLabels } from "@/components/app/products/icons";
import { IconLegal } from "@/components/app/legal/icons";

/** The same icons as the menu. */
export const PAGE_ICON: Record<string, ComponentType<AppIconProps>> = {
  dashboard: IconDashboard,
  calendar: IconCalendar,
  bookings: IconBookings,
  products: IconProducts,
  labels: IconLabels,
  destinations: IconDestinations,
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
/** Owner: on this page the user's name shows as "@name". */
const atName = (u: UserSummary) => `@${userName(u)}`;
const allKeys = (cat: PermissionCatalogue) => cat.groups.flatMap((g) => g.pages.flatMap((p) => p.actions.map((a) => a.key)));

/**
 * A manager's permissions (design/permissions, choices 1–9). The matrix (owner): one row
 * per page, grouped like the sidebar, the same action columns on every row; Select all,
 * and Select all in a section. Nothing saves on each click: changed ticks get an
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
  usePageCrumbs(user ? [{ label: atName(user), href: `/users?open=${encodeURIComponent(user.id)}` }, { label: "Permissions" }] : null);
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
            <h1 className="truncate text-2xl font-semibold tracking-tight">{atName(user)}</h1>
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
          {/* Summary (a plain count; no bar, owner) + Select all. */}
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
            <Button variant="outline" size="sm" disabled={pending || draft.size >= total} onClick={() => setDraft(setPages(draft, pages, true))}>
              Select all
            </Button>
          </div>
          <p className="mb-6 flex items-start gap-1.5 border-b pb-4 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
            <IconInfo className="mt-px size-3.5 shrink-0" />
            Changes work on {name}&apos;s next click. No need to log out. Every change goes to the Action log.
          </p>

          <PermissionMatrix catalogue={catalogue} value={draft} onChange={setDraft} icons={PAGE_ICON} changed={changed} disabled={pending} />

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
        <div role="radiogroup" aria-label="Manager" className="flex max-h-[50svh] flex-col gap-1.5 overflow-y-auto pr-1">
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
