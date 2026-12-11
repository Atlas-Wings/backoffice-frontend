"use client";

import type { ComponentType, ReactNode } from "react";
import { IconDashboard, type AppIconProps } from "@/components/app/icons";
import {
  actionLabel,
  columnOf,
  PERMISSION_COLUMNS,
  setPage,
  setPages,
  toggleKey,
  viewKey,
  type PermissionAction,
  type PermissionCatalogue,
  type PermissionColumn,
  type PermissionPageDef,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

/**
 * The permissions matrix (owner): one row per page, grouped by section, with the
 * SAME action columns on every row (View, Create, Edit, Turn on/off, Delete, then
 * the page's other actions). A page without that action shows a muted "—", so the
 * owner can scan one column. Each section header ticks all its actions (all / some
 * / none). Wide (the permissions page): one grid. Narrow (phone, the invite sheet):
 * each row stacks, the same five columns under the name, with their names.
 */
export function PermissionMatrix({
  catalogue,
  value,
  onChange,
  icons,
  changed,
  disabled,
}: {
  catalogue: PermissionCatalogue;
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  icons: Record<string, ComponentType<AppIconProps>>;
  /** Keys that differ from the saved set (an amber dot). */
  changed?: Set<string>;
  disabled?: boolean;
}) {
  return (
    <div className="@container">
      {catalogue.groups.map((g) => {
        const keys = g.pages.flatMap((p) => p.actions.map((a) => a.key));
        const on = keys.filter((k) => value.has(k)).length;
        return (
          <section key={g.label} aria-label={g.label} className="mb-6 last:mb-0">
            <div className="flex items-center gap-3 pb-1">
              <label className="flex shrink-0 cursor-pointer items-center gap-2.5 text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold select-none">
                <TriBox
                  all={on === keys.length}
                  some={on > 0 && on < keys.length}
                  label={`Select all in ${g.label}`}
                  disabled={disabled}
                  onChange={(v) => onChange(setPages(value, g.pages, v))}
                />
                {g.label}
              </label>
              <span aria-hidden className="h-px flex-1 bg-border" />
              <span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
                {on} of {keys.length}
              </span>
            </div>
            {/* Column names (wide only; narrow rows name their own cells). */}
            <div aria-hidden className={cn(ROW, "hidden border-b pt-1 pb-1.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-medium text-muted-foreground @2xl:grid")}>
              <span className="pl-[calc(var(--aw-px)*28)]">Page</span>
              {PERMISSION_COLUMNS.map((c) => (
                <span key={c.id} className="text-center">
                  {c.label}
                </span>
              ))}
              <span className="pl-2">Other actions</span>
            </div>
            <ul className="divide-y">
              {g.pages.map((p) => (
                <Row key={p.id} page={p} value={value} onChange={onChange} icon={icons[p.id] ?? IconDashboard} changed={changed} disabled={disabled} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Narrow: 5 equal columns, the name and the other actions on their own lines. Wide: one line. */
const ROW =
  "grid grid-cols-5 items-center gap-x-1 @2xl:grid-cols-[minmax(0,1fr)_repeat(5,calc(var(--aw-px)*84))_minmax(0,1.3fr)] @2xl:gap-x-0";

function Row({
  page,
  value,
  onChange,
  icon: Icon,
  changed,
  disabled,
}: {
  page: PermissionPageDef;
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  icon: ComponentType<AppIconProps>;
  changed?: Set<string>;
  disabled?: boolean;
}) {
  const seen = value.has(viewKey(page));
  const on = page.actions.filter((a) => value.has(a.key)).length;
  const byCol = new Map<PermissionColumn, PermissionAction>();
  const others: PermissionAction[] = [];
  for (const a of page.actions) {
    const c = columnOf(a);
    if (c && !byCol.has(c)) byCol.set(c, a);
    else others.push(a);
  }
  const tick = (a: PermissionAction, v: boolean) => onChange(toggleKey(value, page, a.key, v));

  return (
    <li className={cn(ROW, "gap-y-2 py-2.5 @2xl:py-2")}>
      {/* The page: all / some / none, its icon, name and count. */}
      <span className="col-span-5 flex min-w-0 items-center gap-2.5 @2xl:col-span-1">
        <TriBox
          all={on === page.actions.length}
          some={on > 0 && on < page.actions.length}
          label={`${page.label}: all`}
          disabled={disabled}
          onChange={(v) => onChange(setPage(value, page, v))}
          small
        />
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-(--radius-control)", seen ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground")}>
          <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span title={page.label} className={cn("truncate text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-medium", !seen && "text-muted-foreground")}>
            {page.label}
          </span>
          <span className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
            {seen ? `${on} of ${page.actions.length}` : "Hidden from the menu"}
          </span>
        </span>
      </span>

      {PERMISSION_COLUMNS.map((c) => {
        const a = byCol.get(c.id);
        if (!a)
          return (
            <span key={c.id} className="mx-auto flex flex-col items-center gap-0.5 px-1.5 py-1 text-muted-foreground/60" title={`No ${c.label.toLowerCase()} on this page`}>
              <span aria-hidden className="grid h-6 place-items-center text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
                —
              </span>
              <Caption>{c.label}</Caption>
            </span>
          );
        const own = actionLabel(a);
        return (
          <Cell key={c.id} label={`${page.label}: ${own}`} ticked={value.has(a.key)} dirty={changed?.has(a.key) ?? false} disabled={disabled} onChange={(v) => tick(a, v)} strong={c.id === "view"}>
            {/* The column's name narrow; wide only when the action has its own name (Invite). */}
            <Caption always={own !== c.label}>{own}</Caption>
          </Cell>
        );
      })}

      {/* Other actions: named chips (narrow: their own line). */}
      <span className={cn("col-span-5 flex min-w-0 flex-wrap gap-1.5 @2xl:col-span-1 @2xl:pl-2", others.length === 0 && "@max-2xl:hidden")}>
        {others.map((a) => {
          const ticked = value.has(a.key);
          const dirty = changed?.has(a.key) ?? false;
          return (
            <label
              key={a.key}
              className={cn(
                "relative inline-flex h-8 cursor-pointer items-center gap-2 rounded-(--radius-control) border px-2.5 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] whitespace-nowrap select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50 max-md:h-10",
                ticked ? "border-brand/40 bg-brand-soft" : "bg-card hover:bg-muted/60",
                dirty && "ring-2 ring-amber-500/40",
                disabled && "cursor-default opacity-70"
              )}
            >
              <input type="checkbox" checked={ticked} disabled={disabled} onChange={(e) => tick(a, e.target.checked)} className="size-3.5 accent-[var(--brand)]" />
              {actionLabel(a)}
              {dirty && <Dot />}
            </label>
          );
        })}
      </span>
    </li>
  );
}

/** One fixed-column cell: a centred tick box (the whole cell is the click area). */
function Cell({
  label,
  ticked,
  dirty,
  disabled,
  strong,
  onChange,
  children,
}: {
  label: string;
  ticked: boolean;
  dirty: boolean;
  disabled?: boolean;
  strong?: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      title={label}
      className={cn(
        "relative mx-auto flex min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-(--radius-control) px-1.5 py-1 select-none hover:bg-muted/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        strong && "font-semibold",
        dirty && "ring-2 ring-amber-500/40",
        disabled && "cursor-default opacity-70"
      )}
    >
      <span className="grid h-6 place-items-center">
        <input type="checkbox" aria-label={label} checked={ticked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--brand)] max-md:size-5" />
      </span>
      {children}
      {dirty && <Dot />}
    </label>
  );
}

function Caption({ children, always }: { children: ReactNode; always?: boolean }) {
  return (
    <span className={cn("max-w-full truncate text-center text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] leading-tight text-muted-foreground", !always && "@2xl:hidden")}>
      {children}
    </span>
  );
}

const Dot = () => <span aria-label="Not saved" className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500 ring-2 ring-background" />;

/** A tick box with three states: all, some (a dash), none. */
function TriBox({ all, some, label, disabled, small, onChange }: { all: boolean; some: boolean; label: string; disabled?: boolean; small?: boolean; onChange: (on: boolean) => void }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={label}
      checked={all}
      ref={(el) => {
        if (el) el.indeterminate = some;
      }}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className={cn("shrink-0 accent-[var(--brand)]", small ? "size-3.5 max-md:size-4" : "size-4 max-md:size-5")}
    />
  );
}
