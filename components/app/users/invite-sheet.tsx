"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMyRole } from "@/components/app/permissions";
import { ordered } from "@/lib/permissions";
import { IconInfo } from "@/components/app/icons";
import { InvitePermissions, useCatalogue } from "./invite-permissions";
import * as Isx from "iconsax-react";
import { IconDanger } from "@/components/app/icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { ApiError, api, errorMessage } from "@/lib/api";
import { userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";

/** How long an invite link works. Must match the backend's app.auth.invite-token-ttl (7d). */
const INVITE_DAYS = 7;

const PHONE_PROBLEM = "Enter a phone number with 8 to 15 digits, like +212 6 12 34 56 78.";

/**
 * Light check only, the same as the backend (Phones.normalize): an optional + first,
 * then digits, spaces, dashes, dots or brackets, with 8 to 15 digits. Empty is OK.
 */
function phoneProblem(value: string): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "").length;
  if (!/^\+?[\d\s.()-]+$/.test(value) || digits < 8 || digits > 15) return PHONE_PROBLEM;
  return null;
}

/** "Who is it?": one choice = one account type (design/invite/v2 §3). */
type Choice = "MANAGER" | "DRIVER" | "CAR";
const CHOICES: Record<Choice, { title: string; line: string; name: string; namePh: string; nameHelp: string; emailPh: string }> = {
  MANAGER: {
    title: "Manager",
    line: "Works in the office, in this back office.",
    name: "Full name",
    namePh: "e.g. Sara Bennani",
    nameHelp: "Shown in the app and in the action log.",
    emailPh: "e.g. sara@atlaswings.ma",
  },
  DRIVER: {
    title: "Fleet - Driver",
    line: "A person who drives. Uses the phone app.",
    name: "Full name",
    namePh: "e.g. Youssef Alami",
    nameHelp: "Shown in the app and in the action log.",
    emailPh: "e.g. youssef@gmail.com",
  },
  CAR: {
    title: "Fleet - Car",
    line: "A vehicle with its own login. Uses the phone app.",
    name: "Car name",
    namePh: "e.g. Dacia Logan 12-A-345",
    nameHelp: "Model and plate. Shown in the app.",
    emailPh: "e.g. car5@atlaswings.ma",
  },
};

/** Edit user: the user's account type now. */
const choiceOf = (u: UserSummary): Choice => (u.role === "MANAGER" ? "MANAGER" : u.fleetType === "CAR" ? "CAR" : "DRIVER");

/** Edit user: what a new role changes (users v3 §2), only when the choice differs. */
function roleChanges(from: Choice, to: Choice): string[] {
  if (from === "MANAGER") return ["They can no longer open the back office.", "They use the phone app instead.", "Their open sessions end now."];
  if (to === "MANAGER") return ["They can open the back office: bookings, users and more.", "They can still use the phone app.", "Their open sessions end now."];
  return [`They show as a ${to === "CAR" ? "car" : "driver"} in the fleet and in the phone app.`, "Their trips and history stay."];
}

const BAD_EMAIL = "Enter a full email, like name@example.com.";
const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((k) => b.has(k));

const bulk = (Icon: unknown, className: string) => {
  const C = Icon as React.ComponentType<{ variant: "Bulk"; color: string; className?: string; "aria-hidden"?: boolean }>;
  return <C variant="Bulk" color="currentColor" aria-hidden className={className} />;
};

/** Section title with a line to the right edge (Settings look, no numbers). */
function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-3 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">
        <span className="shrink-0">{title}</span>
        <span aria-hidden className="h-px flex-1 bg-border" />
        {aside && <span className="shrink-0 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-normal text-muted-foreground tabular-nums">{aside}</span>}
      </h3>
      {children}
    </section>
  );
}

/** One account option: title + one help line, switch on the right. */
function OptionRow({
  title,
  help,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  help: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled: boolean;
}) {
  const sw = (
    <span className="inline-flex">
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={title} />
    </span>
  );
  return (
    <div className="flex items-center gap-4 py-2.5 first:pt-0 [&+&]:border-t">
      <div className="min-w-0 flex-1">
        <Truncate text={title} className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium" />
        <Truncate text={help} className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground" />
      </div>
      {sw}
    </div>
  );
}

/**
 * Invite a user (design/invite/v2): a sheet from the right on desktop (40% of
 * the screen, SIDE_SHEET_WIDTH), from the bottom on phones. The
 * header and the footer stay; only the middle scrolls.
 * POST /api/users/invitations {email, displayName, role, fleetType,
 * twoFactorRequired, passwordResetAllowed} (the two options: Owner only).
 */
export function InviteSheet({
  open,
  onOpenChange,
  onInvited,
  edit = null,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: (user: Partial<UserSummary>, email: string) => void;
  /**
   * "Edit user" (owner): the same sheet, filled with this user. Save sends only
   * what changed: PUT /users/{id}/profile (name, email), /role, /permissions,
   * /two-factor, /password-reset. Mount it fresh on each open (a key).
   */
  edit?: UserSummary | null;
  onSaved?: (text: string) => void;
}) {
  const phone = useIsMobile();
  // Only the owner invites managers (a manager with Users › Invite invites fleet only).
  const owner = useMyRole() === "OWNER";
  const choices: Choice[] = owner ? ["MANAGER", "DRIVER", "CAR"] : ["DRIVER", "CAR"];
  const startChoice = edit ? choiceOf(edit) : "DRIVER";
  const [choice, setChoice] = useState<Choice>(startChoice);
  // The Owner's role never changes (the last-owner guard; the backend checks again).
  const roleLocked = Boolean(edit && edit.role === "OWNER");
  // "What they can do" (owner, Manager only): starts with the managers' usual set (edit: their own keys).
  const catalogue = useCatalogue(owner && open);
  const defaults = catalogue && catalogue !== "error" ? catalogue.managerDefaults : null;
  const [perms, setPerms] = useState<Set<string> | null>(null);
  const [theirPerms, setTheirPerms] = useState<Set<string> | null>(null);
  const editManager = Boolean(edit && edit.role === "MANAGER" && owner);
  useEffect(() => {
    if (!editManager || !edit) return;
    let live = true;
    api<{ permissions: string[] }>(`/users/${encodeURIComponent(edit.id)}/permissions`).then(
      (a) => live && setTheirPerms(new Set(a.permissions)),
      () => live && setTheirPerms(new Set())
    );
    return () => {
      live = false;
    };
  }, [editManager, edit]);
  const startKeys = theirPerms ?? new Set(defaults ?? []);
  const keys = perms ?? startKeys;
  const [twoFactor, setTwoFactor] = useState(Boolean(edit?.twoFactorRequired));
  const [forgot, setForgot] = useState(edit ? edit.passwordResetAllowed !== false : true);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailNow, setEmailNow] = useState(edit?.email ?? "");
  const emailChanged = Boolean(edit && emailNow.trim().toLowerCase() !== edit.email.toLowerCase());
  const [emailError, setEmailError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const c = CHOICES[choice];

  const reset = () => {
    setChoice("DRIVER");
    setPerms(null);
    setTwoFactor(false);
    setForgot(true);
    setError(null);
    setNameError(null);
    setEmailError(null);
    setPhoneError(null);
    formRef.current?.reset();
  };

  /** Edit user: only what changed, one call each; the profile first (its errors show under the fields). */
  async function saveEdit(u: UserSummary, name: string, email: string) {
    const nameChanged = name !== (u.displayName ?? "").trim();
    const mailChanged = email.toLowerCase() !== u.email.toLowerCase();
    const roleChanged = choice !== startChoice && !roleLocked;
    const cat = catalogue && catalogue !== "error" ? catalogue : null;
    const permsChanged = owner && choice === "MANAGER" && Boolean(cat) && (roleChanged || !sameSet(keys, startKeys));
    const tfaChanged = owner && twoFactor !== Boolean(u.twoFactorRequired);
    const forgotChanged = owner && forgot !== (u.passwordResetAllowed !== false);
    if (!nameChanged && !mailChanged && !roleChanged && !permsChanged && !tfaChanged && !forgotChanged) {
      onOpenChange(false);
      return;
    }
    const id = encodeURIComponent(u.id);
    let saved = 0;
    try {
      if (nameChanged || mailChanged) {
        try {
          await api(`/users/${id}/profile`, { method: "PUT", body: { ...(nameChanged ? { displayName: name } : {}), ...(mailChanged ? { email } : {}) } });
        } catch (err) {
          if (err instanceof ApiError && err.code === "email_taken") {
            setEmailError("This email already has an account.");
            emailRef.current?.focus();
            return;
          }
          if (err instanceof ApiError && err.code === "invalid_profile") {
            const why = JSON.stringify(err.data ?? {});
            if (/displayName/.test(why)) setNameError("Enter a name of 1 to 80 characters.");
            if (/email/.test(why) || !/displayName/.test(why)) setEmailError(BAD_EMAIL);
            return;
          }
          throw err;
        }
        saved++;
      }
      if (roleChanged) {
        await api(`/users/${id}/role`, { method: "PUT", body: { role: choice === "MANAGER" ? "MANAGER" : "FLEET", fleetType: choice === "MANAGER" ? null : choice } });
        saved++;
      }
      if (permsChanged && cat) {
        await api(`/users/${id}/permissions`, { method: "PUT", body: { permissions: ordered(cat, keys) } });
        saved++;
      }
      if (tfaChanged) {
        await api(`/users/${id}/two-factor`, { method: "PUT", body: { required: twoFactor } });
        saved++;
      }
      if (forgotChanged) await api(`/users/${id}/password-reset`, { method: "PUT", body: { allowed: forgot } });
      const who = name || email;
      onSaved?.(
        mailChanged
          ? `Saved. ${who} must now log in with ${email}.`
          : roleChanged
            ? `Saved. ${who} is now ${CHOICES[choice].title}.`
            : `Saved ${who}.`
      );
      onOpenChange(false);
    } catch (err) {
      setError(`${saved ? "Some changes were saved. " : ""}${errorMessage(err)}`);
      if (saved) onSaved?.("");
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const name = String(form.get("displayName")).trim();
    if (!name) {
      if (edit) setNameError("Enter a name.");
      (event.currentTarget.elements.namedItem("displayName") as HTMLInputElement | null)?.focus();
      return;
    }
    const tel = String(form.get("phone") ?? "").trim();
    const telProblem = edit ? null : phoneProblem(tel);
    if (telProblem) {
      setPhoneError(telProblem);
      (event.currentTarget.elements.namedItem("phone") as HTMLInputElement | null)?.focus();
      return;
    }
    // Checked in the browser first: a full email, like name@example.com.
    if (!emailRef.current?.validity.valid || !email.includes(".")) {
      setEmailError(BAD_EMAIL);
      emailRef.current?.focus();
      return;
    }
    sending.current = true;
    setPending(true);
    setError(null);
    setEmailError(null);
    if (edit) {
      try {
        await saveEdit(edit, name, email.toLowerCase());
      } finally {
        sending.current = false;
        setPending(false);
      }
      return;
    }
    try {
      const user = await api<Partial<UserSummary> | undefined>("/users/invitations", {
        method: "POST",
        body: {
          email,
          displayName: name,
          role: choice === "MANAGER" ? "MANAGER" : "FLEET",
          fleetType: choice === "MANAGER" ? null : choice,
          ...(tel ? { phone: tel } : {}),
          // Owner only; a Manager leaves them out (the defaults apply).
          twoFactorRequired: twoFactor,
          passwordResetAllowed: forgot,
          // A manager's permissions (left out = the server's default set).
          ...(choice === "MANAGER" && catalogue && catalogue !== "error" ? { permissions: ordered(catalogue, keys) } : {}),
        },
      });
      onInvited?.(user ?? {}, email);
      onOpenChange(false);
      reset();
    } catch (err) {
      if (err instanceof ApiError && err.code === "email_taken") {
        setError("Could not send the invite. Check the email below.");
        setEmailError("This email already has an account. Search for it in the list.");
        emailRef.current?.focus();
      } else if (err instanceof ApiError && err.code === "invalid_phone") {
        setError("Could not send the invite. Check the phone below.");
        setPhoneError(PHONE_PROBLEM);
        formRef.current?.querySelector<HTMLInputElement>("#inv-phone")?.focus();
      } else {
        setError(errorMessage(err));
      }
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  const label = "text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium";
  const help = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
  const steps = [
    "We send an email to this person.",
    `They open the link and choose their own password. The link works for ${INVITE_DAYS} days.`,
    ...(twoFactor ? ["At their first login, they set up two-factor."] : []),
  ];

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        closeDisabled={pending}
        className={cn(
          "gap-0 p-0 motion-reduce:transition-none [:root[data-reduce-motion=true]_&]:transition-none",
          phone
            ? "data-[side=bottom]:h-[92svh] rounded-t-[calc(var(--radius)*1.8)]"
            : SIDE_SHEET_WIDTH
        )}
      >
        {phone && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
        {/* Header (fixed) */}
        <div className="flex shrink-0 items-start gap-3 pt-5 pr-12 pb-4 pl-6">
          {bulk(edit ? Isx.UserEdit : Isx.UserAdd, "size-7 shrink-0 text-muted-foreground")}
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-base font-semibold">{edit ? "Edit user" : "Invite a user"}</SheetTitle>
            <SheetDescription className="mt-0.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
              {edit ? <Truncate text={userName(edit)} /> : "Add someone to your team."}
            </SheetDescription>
          </div>
        </div>

        <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={pending} className="flex min-h-0 flex-1 flex-col">
          {/* Middle (scrolls) */}
          <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pt-1 pb-6">
            {error && (
              <p role="alert" className="flex items-center gap-2 rounded-(--radius) bg-destructive/10 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-destructive">
                <IconDanger className="size-3.5 shrink-0" />
                {error}
              </p>
            )}

            <Section title="Their details">
              {/* Full name (about 3/5) and Phone (about 2/5) on one row; stacked on phones. */}
              <div className={cn("grid items-start gap-3", phone ? "grid-cols-1" : "grid-cols-[3fr_2fr]")}>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="inv-name" className={label}>
                    {c.name}
                  </Label>
                  <Input
                    id="inv-name"
                    name="displayName"
                    autoComplete="off"
                    required
                    maxLength={edit ? 80 : 100}
                    readOnly={pending}
                    autoFocus={!edit}
                    defaultValue={edit?.displayName ?? undefined}
                    placeholder={c.namePh}
                    aria-invalid={Boolean(nameError) || undefined}
                    aria-describedby={nameError ? "inv-name-error" : "inv-name-help"}
                    onChange={() => nameError && setNameError(null)}
                    className="h-[calc(var(--aw-px)*38)]"
                  />
                  {nameError ? (
                    <p id="inv-name-error" className="flex items-center gap-1 text-xs text-destructive">
                      <IconDanger className="size-3 shrink-0" />
                      {nameError}
                    </p>
                  ) : (
                    <p id="inv-name-help" className={help}>
                      {c.nameHelp}
                    </p>
                  )}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="inv-phone" className={label}>
                    Phone <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="inv-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={24}
                    readOnly={pending || Boolean(edit)}
                    defaultValue={edit?.phone ?? undefined}
                    title={edit ? "The phone can't be changed here yet." : undefined}
                    placeholder={edit ? "—" : "e.g. +212 6 12 34 56 78"}
                    aria-invalid={Boolean(phoneError) || undefined}
                    aria-describedby={phoneError ? "inv-phone-error" : undefined}
                    onChange={() => phoneError && setPhoneError(null)}
                    className="h-[calc(var(--aw-px)*38)]"
                  />
                  {phoneError && (
                    <p id="inv-phone-error" className="flex items-start gap-1 text-xs text-destructive">
                      <IconDanger className="mt-0.5 size-3 shrink-0" />
                      {phoneError}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-email" className={label}>
                  Email
                </Label>
                <Input
                  ref={emailRef}
                  id="inv-email"
                  name="email"
                  type="email"
                  autoComplete="off"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={c.emailPh}
                  required
                  readOnly={pending}
                  aria-invalid={Boolean(emailError) || undefined}
                  aria-describedby={emailError ? "inv-email-error" : "inv-email-help"}
                  defaultValue={edit?.email}
                  onChange={(e) => {
                    if (emailError) setEmailError(null);
                    if (edit) setEmailNow(e.target.value);
                  }}
                  className="h-[calc(var(--aw-px)*38)]"
                />
                {emailError ? (
                  <p id="inv-email-error" className="flex items-center gap-1 text-xs text-destructive">
                    <IconDanger className="size-3 shrink-0" />
                    {emailError}
                  </p>
                ) : emailChanged ? (
                  <p id="inv-email-help" className={cn(help, "flex items-start gap-1.5 rounded-(--radius) bg-amber-500/10 px-2.5 py-2 text-amber-800 dark:text-amber-300")}>
                    <IconInfo className="mt-px size-3.5 shrink-0" />
                    They will be signed out and must log in with the new email.
                  </p>
                ) : (
                  <p id="inv-email-help" className={help}>
                    {edit ? "They log in with this email." : "We send the invite to this email. They log in with it."}
                  </p>
                )}
              </div>
            </Section>

            <Section title="Who is it?">
              {/* Plain rows (owner): radio + title on one line, the short line under the title. */}
              <div role="radiogroup" aria-label="Who is it?" className="space-y-1">
                {choices.map((key) => {
                  const item = CHOICES[key];
                  const on = choice === key;
                  return (
                    <label
                      key={key}
                      className={cn(
                        "block cursor-pointer rounded-(--radius-control) px-2.5 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                        pending && "cursor-default opacity-70"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="radio"
                          name="who"
                          value={key}
                          checked={on}
                          onChange={() => setChoice(key)}
                          disabled={pending || roleLocked}
                          className="size-4 shrink-0 accent-primary"
                        />
                        <Truncate text={item.title} className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold" />
                      </span>
                      <span className="mt-0.5 block pl-[calc(var(--aw-px)*26)] text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                        {item.line}
                      </span>
                    </label>
                  );
                })}
              </div>
            </Section>

            {choice === "MANAGER" && owner && (
              <Section title="What they can do" aside={catalogue && catalogue !== "error" ? `${keys.size} of ${catalogue.total}` : undefined}>
                {/* Edit: their own keys (loading until they come). */}
                <InvitePermissions catalogue={editManager && !theirPerms ? null : catalogue} value={keys} onChange={setPerms} disabled={pending} />
              </Section>
            )}

            <Section title="Account options">
              <div>
                <OptionRow
                  title="Require two-factor"
                  help="They must set up a code app at their first login."
                  checked={twoFactor}
                  onChange={setTwoFactor}
                  disabled={pending}
                />
                <OptionRow
                  title="Allow forgot password"
                  help="They can reset their own password by email."
                  checked={forgot}
                  onChange={setForgot}
                  disabled={pending}
                />
              </div>
            </Section>

            {edit ? (
              choice !== startChoice && (
                <div className="rounded-[calc(var(--radius)*1.1)] bg-muted/60 p-4">
                  <p className="flex items-center gap-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">
                    {bulk(Isx.Personalcard, "size-4 text-muted-foreground")}
                    New role: {CHOICES[startChoice].title} → {CHOICES[choice].title}
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-9 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground marker:text-muted-foreground">
                    {roleChanges(startChoice, choice).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )
            ) : (
            <div className="rounded-[calc(var(--radius)*1.1)] bg-muted/60 p-4">
              <p className="flex items-center gap-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">
                {bulk(Isx.Sms, "size-4 text-muted-foreground")}
                What happens next
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-9 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground marker:text-muted-foreground">
                {steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
                <li>
                  Their account is ready. Until then, they show as <b className="font-semibold text-foreground">Invited</b> in the list.
                </li>
              </ol>
              <p className="mt-2 pl-6 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">If it expires, you can send a new invite from the list.</p>
            </div>
            )}
          </div>

          {/* Footer (fixed): Cancel + Send invite */}
          <div className={cn("flex shrink-0 gap-2 border-t bg-popover px-6 py-3.5", phone ? "flex-col-reverse pb-[max(1rem,env(safe-area-inset-bottom))]" : "justify-end")}>
            <SheetClose render={<Button type="button" variant="outline" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} />} disabled={pending}>
              Cancel
            </SheetClose>
            <Button type="submit" disabled={pending} size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")}>
              {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
              {edit ? (pending ? "Saving…" : "Save") : pending ? "Sending invite…" : "Send invite"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
