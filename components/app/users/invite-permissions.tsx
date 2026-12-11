"use client";

import { useEffect, useState, type ComponentType } from "react";
import { IconChevronRight } from "@/components/app/icons";
import { Bone } from "@/components/app/data-table/parts";
import { api } from "@/lib/api";
import { setPage, toggleKey, type PermissionCatalogue, type PermissionPageDef } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { PAGE_ICON } from "./permissions-view";

/** GET /api/permissions/catalogue once per page load (owner only). */
let cached: Promise<PermissionCatalogue> | null = null;
export function useCatalogue(enabled: boolean): PermissionCatalogue | null | "error" {
  const [cat, setCat] = useState<PermissionCatalogue | null | "error">(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    cached ??= api<PermissionCatalogue>("/permissions/catalogue");
    cached.then(
      (c) => live && setCat(c),
      () => {
        cached = null;
        if (live) setCat("error");
      }
    );
    return () => {
      live = false;
    };
  }, [enabled]);
  return cat;
}

/**
 * Invite sheet, "What they can do" (design/permissions choice 10): compact page rows
 * (a box = all / some / none, "4 of 4" or "No access"); a click opens its tick boxes.
 * Starts with the managers' usual set. Only for "Manager".
 */
export function InvitePermissions({
  catalogue,
  value,
  onChange,
  disabled,
}: {
  catalogue: PermissionCatalogue | null | "error";
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (catalogue === "error") return <p className="text-xs text-destructive">Could not load the permissions. The usual set for a manager is used.</p>;
  if (!catalogue)
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} w="100%" h={30} r={6} />
        ))}
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">The usual set for a manager is ticked. Change it now, or later on their page.</p>
      {catalogue.groups.map((g) => (
        <div key={g.label}>
          <p className="pb-1 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{g.label}</p>
          <ul className="divide-y">
            {g.pages.map((p) => (
              <Row key={p.id} page={p} value={value} onChange={onChange} disabled={disabled} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Row({
  page,
  value,
  onChange,
  disabled,
  open,
  onToggle,
}: {
  page: PermissionPageDef;
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const Icon: ComponentType<{ className?: string }> = PAGE_ICON[page.id] ?? PAGE_ICON.dashboard;
  const on = page.actions.filter((a) => value.has(a.key)).length;
  const all = on === page.actions.length;
  const some = on > 0 && !all;
  const many = page.actions.length > 1;
  return (
    <li className="py-1.5">
      <div className="flex min-h-9 items-center gap-2.5">
        <input
          type="checkbox"
          aria-label={`${page.label}: all`}
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          disabled={disabled}
          onChange={(e) => onChange(setPage(value, page, e.target.checked))}
          className="size-4 shrink-0 accent-[var(--brand)]"
        />
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-(--radius-control)", on ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground")}>
          <Icon className="size-4" />
        </span>
        <button
          type="button"
          onClick={many ? onToggle : undefined}
          aria-expanded={many ? open : undefined}
          disabled={!many}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
        >
          <span className={cn("min-w-0 flex-1 truncate text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium", !on && "text-muted-foreground")}>{page.label}</span>
          <span className="shrink-0 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">{on ? `${on} of ${page.actions.length}` : "No access"}</span>
          {many && <IconChevronRight className={cn("size-3 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />}
        </button>
      </div>
      {open && many && (
        <div className="flex flex-wrap gap-1.5 pt-1.5 pb-1 pl-[calc(var(--aw-px)*26)]">
          {page.actions.map((a, i) => {
            const ticked = value.has(a.key);
            return (
              <label
                key={a.key}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-2 rounded-(--radius-control) border px-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50 max-md:h-10",
                  ticked ? "border-brand/40 bg-brand-soft" : "bg-card hover:bg-muted/60",
                  i === 0 && "font-semibold"
                )}
              >
                <input
                  type="checkbox"
                  checked={ticked}
                  disabled={disabled}
                  onChange={(e) => onChange(toggleKey(value, page, a.key, e.target.checked))}
                  className="size-3.5 accent-[var(--brand)]"
                />
                {a.label}
              </label>
            );
          })}
        </div>
      )}
    </li>
  );
}
