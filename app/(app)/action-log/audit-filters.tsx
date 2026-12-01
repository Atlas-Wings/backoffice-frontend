"use client";

import Form from "next/form";
import Link from "next/link";
import { IconFilter } from "@/components/app/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ACTIONS, CATEGORIES } from "@/lib/audit";

export type AuditFilters = { userId: string; action: string; category: string; from: string; to: string; target: string };

/** Filters live in the URL (shareable, reload-safe). Selects apply at once; dates with the button. */
export function AuditFiltersForm({
  filters,
  users,
  showCategory,
}: {
  filters: AuditFilters;
  users: { id: string; name: string }[];
  showCategory: boolean;
}) {
  const submit = (event: React.ChangeEvent<HTMLSelectElement>) => event.currentTarget.form?.requestSubmit();
  const activeCount = Object.values(filters).filter(Boolean).length;
  const active = activeCount > 0;

  const userOptions = users.map((u) => (
    <NativeSelectOption key={u.id} value={u.id}>
      {u.name}
    </NativeSelectOption>
  ));

  return (
    // Folded by default so the list shows first on a phone; open while filters are on.
    <details open={active} className="group mb-[calc(var(--aw-row-py)-2px)] rounded-xl border">
      <summary className="flex min-h-11 md:min-h-[calc(var(--aw-item-h)+0.5rem)] cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <IconFilter className="size-4" />
        Filters
        {active && <span className="text-muted-foreground">({activeCount} on)</span>}
        <span className="ml-auto text-muted-foreground group-open:hidden">Show</span>
        <span className="ml-auto hidden text-muted-foreground group-open:inline">Hide</span>
      </summary>
      <Form action="/action-log" replace scroll={false} className="space-y-3 border-t p-[calc(var(--aw-row-py)-2px)]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="f-user">Person (did it or was changed)</Label>
            <NativeSelect id="f-user" name="userId" defaultValue={filters.userId} onChange={submit} className="w-full">
              <NativeSelectOption value="">Everyone</NativeSelectOption>
              {userOptions}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="f-action">Action</Label>
            <NativeSelect id="f-action" name="action" defaultValue={filters.action} onChange={submit} className="w-full">
              <NativeSelectOption value="">All actions</NativeSelectOption>
              {Object.entries(ACTIONS).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {showCategory && (
            <div className="space-y-2">
              <Label htmlFor="f-category">Category</Label>
              <NativeSelect id="f-category" name="category" defaultValue={filters.category} onChange={submit} className="w-full">
                <NativeSelectOption value="">All categories</NativeSelectOption>
                {CATEGORIES.map((c) => (
                  <NativeSelectOption key={c.value} value={c.value}>
                    {c.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="f-target">Target user</Label>
            <NativeSelect id="f-target" name="target" defaultValue={filters.target} onChange={submit} className="w-full">
              <NativeSelectOption value="">Any target</NativeSelectOption>
              {userOptions}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="f-from">From</Label>
            <Input id="f-from" name="from" type="date" defaultValue={filters.from} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="f-to">To (included)</Label>
            <Input id="f-to" name="to" type="date" defaultValue={filters.to} />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {active && (
            <Link data-aw-control href="/action-log" className={buttonVariants({ variant: "ghost" })}>
              Clear filters
            </Link>
          )}
        </div>
      </Form>
    </details>
  );
}
