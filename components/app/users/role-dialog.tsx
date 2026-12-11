"use client";

import { useState } from "react";
import { CommandPalette, type PaletteGroup } from "@/components/app/command-palette";
import { Truncate } from "@/components/app/data-table/truncate";
import { useIsMobile } from "@/hooks/use-mobile";
import { api } from "@/lib/api";
import { userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { Avatar } from "./cells";

/** The 3 account types, as in the Invite sheet. */
type Choice = "MANAGER" | "DRIVER" | "CAR";
const CHOICES: { value: Choice; title: string; line: string }[] = [
  { value: "MANAGER", title: "Manager", line: "Works in the office, in this back office." },
  { value: "DRIVER", title: "Fleet - Driver", line: "A person who drives. Uses the phone app." },
  { value: "CAR", title: "Fleet - Car", line: "A vehicle with its own login. Uses the phone app." },
];
const titleOf = (c: Choice) => CHOICES.find((x) => x.value === c)?.title ?? c;
const choiceOf = (u: UserSummary): Choice => (u.role === "MANAGER" ? "MANAGER" : u.fleetType === "CAR" ? "CAR" : "DRIVER");

/** "What changes" (users v3 §2), only when the choice differs. */
function changes(from: Choice, to: Choice): string[] {
  if (from === "MANAGER") return ["They can no longer open the back office.", "They use the phone app instead.", "Their open sessions end now."];
  if (to === "MANAGER") return ["They can open the back office: bookings, users and more.", "They can still use the phone app.", "Their open sessions end now."];
  return [`They show as a ${to === "CAR" ? "car" : "driver"} in the fleet and in the phone app.`, "Their trips and history stay."];
}

function CurrentTag() {
  return <span className="ml-auto shrink-0 rounded-[calc(var(--aw-px)*5)] border bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium text-muted-foreground">Current</span>;
}

/**
 * Change role (owner): the shared CommandPalette, the same style as Categories ›
 * "Move to…". One search field, the roles as a list (the current one tagged),
 * ↑ ↓ to choose, ↵ or a click to save. Phones: a bottom sheet with the same
 * list, a preview and "Save role".
 */
export function RoleDialog({
  user,
  onClose,
  onSaved,
}: {
  user: UserSummary;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const phone = useIsMobile();
  const current = choiceOf(user);
  const name = userName(user);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(choice: Choice | null) {
    if (pending) return;
    // The main action stays on (dialogs standard): say what to do instead.
    if (!choice) return setError("Pick a new role.");
    if (choice === current) return setError(`Pick a new role. ${name} is already ${titleOf(current)}.`);
    setPending(true);
    setError(null);
    try {
      await api(`/users/${user.id}/role`, {
        method: "PUT",
        body: { role: choice === "MANAGER" ? "MANAGER" : "FLEET", fleetType: choice === "MANAGER" ? null : choice },
      });
      onSaved(`${name} is now ${titleOf(choice)}.`);
    } catch {
      // The choice is kept, so one more try works.
      setError("Could not change the role. Try again.");
      setPending(false);
    }
  }

  const groups = (query: string): PaletteGroup[] => [
    {
      key: "roles",
      label: "Roles",
      keepWhenEmpty: true,
      items: CHOICES.filter((c) => !query || c.title.toLowerCase().includes(query) || c.line.toLowerCase().includes(query)).map((c) => ({
        key: c.value,
        label: c.title,
        strong: true,
        noEnter: c.value === current,
        sub: <span className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">{c.line}</span>,
        trailing: c.value === current ? <CurrentTag /> : undefined,
      })),
    },
  ];

  // The user it is for: no border (owner), just the avatar and the name.
  const who = (
    <div className={cn("flex min-w-0 items-center gap-2.5", phone ? "px-1 pb-1" : "px-4 pt-3")}>
      <Avatar user={user} invite={false} />
      <span className="flex min-w-0 flex-col leading-tight">
        <Truncate text={name} className="text-sm font-medium" />
        {user.displayName && <Truncate text={user.email} className="text-xs text-muted-foreground" />}
      </span>
    </div>
  );
  const changesFor = (active: string | null) => (active && active !== current ? changes(current, active as Choice) : null);

  return (
    <CommandPalette
      onClose={onClose}
      title={phone ? "Change role" : `Change ${name}'s role`}
      description={phone ? "What they can open and do." : "Choose the new role. Enter saves it."}
      placeholder={`Change ${name}'s role… type a role`}
      phonePlaceholder="Type a role"
      searchLabel={`New role for ${name}`}
      listLabel="Roles"
      groups={groups}
      emptyText={(q) => `No role matches “${q}”.`}
      onPick={(key) => void save(key as Choice | null)}
      pending={pending}
      error={error}
      onErrorClear={() => setError(null)}
      rowClassName="gap-2.5 py-2 max-md:min-h-12"
      above={who}
      below={({ active, phone: onPhone }) => {
        const list = changesFor(active);
        return (
          !onPhone &&
          list && (
            <ul className="mx-4 mb-2 list-disc space-y-0.5 rounded-(--radius) bg-muted/50 py-2 pr-3 pl-7 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
              {list.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )
        );
      }}
      enterHint="save"
      footer={({ active }) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New role</span>
          <span className="min-w-0 flex-1 truncate">
            {changesFor(active) ? (
              <>
                <span className="text-muted-foreground">{titleOf(current)} → </span>
                <b className="font-semibold">{titleOf(active as Choice)}</b>
              </>
            ) : (
              <span className="text-muted-foreground">Choose one</span>
            )}
          </span>
        </span>
      )}
      phonePreview={({ active }) => {
        const list = changesFor(active);
        return (
          <div className="space-y-1.5 rounded-(--radius) bg-muted/60 px-3 py-2.5 text-xs">
            <p className="flex min-w-0 items-center gap-2">
              <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">Now</span>
              {titleOf(current)}
            </p>
            <p className="flex min-w-0 items-center gap-2">
              <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New role</span>
              {list ? <b className="font-semibold">{titleOf(active as Choice)}</b> : <span className="text-muted-foreground">Choose one</span>}
            </p>
            {list && (
              <ul className="list-disc space-y-0.5 pt-0.5 pl-5 text-muted-foreground">
                {list.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
          </div>
        );
      }}
      phoneAction={{ label: () => "Save role", pendingLabel: "Saving…" }}
    />
  );
}
