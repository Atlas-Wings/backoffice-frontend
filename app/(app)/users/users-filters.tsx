"use client";

import Form from "next/form";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

export type UserFilters = { q: string; role: string; status: string };

/** Search box + role/status filters. They live in the URL, so a list can be shared or reloaded. */
export function UsersFilters({ filters, showRole }: { filters: UserFilters; showRole: boolean }) {
  // A filter change searches at once; the text box waits for Enter or the button.
  const submit = (event: React.ChangeEvent<HTMLSelectElement>) => event.currentTarget.form?.requestSubmit();

  return (
    <Form action="/users" replace scroll={false} className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Search name or email"
          aria-label="Search name or email"
          autoCapitalize="none"
          spellCheck={false}
          className="pl-8"
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:contents">
        {showRole && (
          <NativeSelect name="role" defaultValue={filters.role} onChange={submit} aria-label="Role" className="w-full">
            <NativeSelectOption value="">All roles</NativeSelectOption>
            <NativeSelectOption value="OWNER">Owner</NativeSelectOption>
            <NativeSelectOption value="MANAGER">Manager</NativeSelectOption>
            <NativeSelectOption value="FLEET">Fleet</NativeSelectOption>
          </NativeSelect>
        )}
        <NativeSelect
          name="status"
          defaultValue={filters.status}
          onChange={submit}
          aria-label="Status"
          className={showRole ? "w-full" : "col-span-2 w-full sm:col-span-1"}
        >
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          <NativeSelectOption value="ACTIVE">Active</NativeSelectOption>
          <NativeSelectOption value="INVITED">Invited</NativeSelectOption>
          <NativeSelectOption value="DISABLED">Disabled</NativeSelectOption>
        </NativeSelect>
      </div>
      <Button type="submit" variant="outline" className="max-sm:w-full">
        Search
      </Button>
    </Form>
  );
}
