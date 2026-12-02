"use client";

import { useState, type FormEvent } from "react";
import { IconDanger, IconInfo } from "@/components/app/icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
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

function RoleForm({
  user,
  me,
  onClose,
  onSaved,
  phone,
}: {
  user: UserSummary;
  me: { role: string };
  onClose: () => void;
  onSaved: (text: string) => void;
  phone: boolean;
}) {
  const current = choiceOf(user);
  const [choice, setChoice] = useState<Choice>(current);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  // Managers may only move fleet users between Driver and Car (same as Invite).
  const shown = me.role === "OWNER" ? CHOICES : CHOICES.filter((c) => c.value !== "MANAGER");
  const name = userName(user);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending || choice === current) return;
    setPending(true);
    setError(false);
    try {
      await api(`/users/${user.id}/role`, {
        method: "PUT",
        body: { role: choice === "MANAGER" ? "MANAGER" : "FLEET", fleetType: choice === "MANAGER" ? null : choice },
      });
      onSaved(`${name} is now ${titleOf(choice)}.`);
    } catch {
      // The choice is kept, so one more click tries again.
      setError(true);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} aria-busy={pending} className="flex min-h-0 flex-col gap-4">
      <div className="flex min-w-0 items-center gap-2.5 rounded-(--radius) border px-3 py-2.5">
        <Avatar user={user} invite={false} />
        <span className="flex min-w-0 flex-col leading-tight">
          <Truncate text={name} className="text-sm font-medium" />
          {user.displayName && <Truncate text={user.email} className="text-xs text-muted-foreground" />}
        </span>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-(--radius) bg-destructive/10 px-3 py-2.5 text-[length:calc(12.5px*var(--aw-text-scale))] text-destructive">
          <IconDanger className="size-3.5 shrink-0" />
          Could not change the role. Try again.
        </p>
      )}
      {/* Plain radio rows (no card), as in the Invite sheet; the current role is tagged. */}
      <div role="radiogroup" aria-label="Role" className="space-y-1">
        {shown.map((c) => (
          <label key={c.value} className={cn("block cursor-pointer rounded-(--radius-control) px-2.5 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50", pending && "cursor-default opacity-70")}>
            <span className="flex min-w-0 items-center gap-2.5">
              <input type="radio" name="role" value={c.value} checked={choice === c.value} onChange={() => setChoice(c.value)} disabled={pending} className="size-4 shrink-0 accent-primary" />
              <span className="truncate text-[length:calc(13px*var(--aw-text-scale))] font-semibold">{c.title}</span>
              {c.value === current && (
                <span className="shrink-0 rounded-[5px] border bg-muted px-1.5 py-px text-[length:calc(10.5px*var(--aw-text-scale))] font-medium text-muted-foreground">Current</span>
              )}
            </span>
            <span className="mt-0.5 block pl-[26px] text-[length:calc(11.5px*var(--aw-text-scale))] leading-snug text-muted-foreground">{c.line}</span>
          </label>
        ))}
      </div>
      {choice !== current && (
        <div className="rounded-(--radius) border bg-muted/50 px-3.5 py-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:calc(13px*var(--aw-text-scale))] font-semibold">
            <IconInfo className="size-3.5 text-primary" />
            What changes
            <span className="ml-auto text-[length:calc(11.5px*var(--aw-text-scale))] font-normal text-muted-foreground">
              {titleOf(current)} → {titleOf(choice)}
            </span>
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-6 text-[length:calc(12.5px*var(--aw-text-scale))] text-muted-foreground">
            {changes(current, choice).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      <div className={cn("flex gap-2", phone ? "flex-col-reverse" : "justify-end")}>
        <Button type="button" variant="outline" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} disabled={pending || choice === current}>
          {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
          {pending ? "Saving…" : "Save role"}
        </Button>
      </div>
    </form>
  );
}

/** Change role (users v3 §2, option A): a 480px dialog; on phones a bottom sheet. */
export function RoleDialog({
  user,
  me,
  onClose,
  onSaved,
}: {
  user: UserSummary;
  me: { role: string };
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const phone = useIsMobile();
  const head = (Title: typeof DialogTitle | typeof SheetTitle, Desc: typeof DialogDescription | typeof SheetDescription) => (
    <div className="space-y-1">
      <Title className="text-base font-semibold">Change role</Title>
      <Desc className="text-[length:calc(12.5px*var(--aw-text-scale))]">What they can open and do.</Desc>
    </div>
  );
  const form = <RoleForm user={user} me={me} onClose={onClose} onSaved={onSaved} phone={phone} />;
  if (phone) {
    return (
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="bottom" showCloseButton={false} className="max-h-[92svh] gap-4 overflow-y-auto rounded-t-[calc(var(--radius)*1.8)] px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
          {head(SheetTitle, SheetDescription)}
          {form}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="gap-4 sm:max-w-[480px]">
        {head(DialogTitle, DialogDescription)}
        {form}
      </DialogContent>
    </Dialog>
  );
}
