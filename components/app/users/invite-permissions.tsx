"use client";

import { useEffect, useState } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { setPages, type PermissionCatalogue } from "@/lib/permissions";
import { PermissionMatrix } from "./permission-matrix";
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
 * Invite sheet, "What they can do" (design/permissions choice 10): the same matrix as
 * the permissions page (narrow: each page stacks its five columns), Select all, and
 * Select all in each section. Starts with the managers' usual set. Only for "Manager".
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
  if (catalogue === "error") return <p className="text-xs text-destructive">Could not load the permissions. The usual set for a manager is used.</p>;
  if (!catalogue)
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} w="100%" h={30} r={6} />
        ))}
      </div>
    );
  const pages = catalogue.groups.flatMap((g) => g.pages);
  const total = catalogue.total || pages.reduce((n, p) => n + p.actions.length, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">The usual set for a manager is ticked. Change it now, or later on their page.</p>
        <Button variant="outline" size="sm" className="shrink-0" disabled={disabled || value.size >= total} onClick={() => onChange(setPages(value, pages, true))}>
          Select all
        </Button>
      </div>
      <PermissionMatrix catalogue={catalogue} value={value} onChange={onChange} icons={PAGE_ICON} disabled={disabled} />
    </div>
  );
}
