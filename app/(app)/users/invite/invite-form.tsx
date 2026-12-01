"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Field, Notice } from "@/components/auth/auth-ui";
import { api, errorMessage } from "@/lib/api";
import { roleLabel, type Role } from "@/lib/auth-types";
import type { UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";

export function InviteForm({ roles }: { roles: Role[] }) {
  const [role, setRole] = useState<Role>(roles[roles.length - 1] ?? "FLEET");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const router = useRouter();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const user = await api<Partial<UserSummary> | undefined>("/users/invitations", {
        method: "POST",
        body: {
          email: String(form.get("email")).trim(),
          displayName: String(form.get("displayName")).trim(),
          role,
          fleetType: role === "FLEET" ? String(form.get("fleetType")) : null,
        },
      });
      // Open the new user (the list if the answer has no id).
      router.push(user?.id ? `/users/${user.id}?invited=1` : "/users");
      router.refresh();
    } catch (err) {
      sending.current = false;
      setPending(false);
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="off"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@example.com"
          required
          readOnly={pending}
        />
      </Field>
      <Field label="Name" htmlFor="displayName" hint="Shown in the app, e.g. “Youssef Alami” or “Dacia Logan 12-A-345”.">
        <Input
          id="displayName"
          name="displayName"
          autoComplete="off"
          required
          maxLength={100}
          readOnly={pending}
          aria-describedby="displayName-note"
        />
      </Field>
      {roles.length > 1 ? (
        <Field label="Role" htmlFor="role">
          <NativeSelect
            id="role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            disabled={pending}
            className="w-full"
          >
            {roles.map((r) => (
              <NativeSelectOption key={r} value={r}>
                {roleLabel(r)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">
          Role: <span className="font-medium text-foreground">{roleLabel(role)}</span>
        </p>
      )}
      {role === "FLEET" && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Fleet type</legend>
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: "DRIVER", label: "Driver" },
              { value: "CAR", label: "Car" },
            ].map((option, index) => (
              <label
                key={option.value}
                data-aw-control
                className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm has-checked:border-ring has-checked:bg-muted md:h-9"
              >
                <input
                  type="radio"
                  name="fleetType"
                  value={option.value}
                  defaultChecked={index === 0}
                  disabled={pending}
                  className="size-4 accent-primary"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-col gap-3 pt-2 sm:flex-row">
        <Button type="submit" size="lg" className="sm:w-auto" disabled={pending}>
          {pending ? "Sending invite…" : "Send invite"}
        </Button>
        <Link data-aw-control href="/users" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "max-md:min-h-11")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
