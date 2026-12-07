"use client";

// The Invite v2 sheet look for the Configuration sheets: 40% of the screen
// (SIDE_SHEET_WIDTH), a bottom sheet on phones; the header
// and the footer stay, only the middle scrolls. Sections have a title line and
// no numbers; choices are plain radio rows.

import { type FormEvent, type ReactNode } from "react";
import { IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Truncate } from "@/components/app/data-table/truncate";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";
import * as Isx from "iconsax-react";

export const LABEL = "text-[length:calc(12.5px*var(--aw-text-scale))] font-medium";
export const HELP = "text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground";
export const FIELD = "h-[38px]";
/** A field that can't be edited (e.g. the Brand ID): muted, no focus ring, not typeable (readOnly), still selectable. */
export const READONLY_FIELD = "cursor-default bg-muted/60 text-muted-foreground focus-visible:border-input focus-visible:ring-0 dark:bg-muted/40";

const CloseIcon = Isx.CloseCircle as unknown as React.ComponentType<{ variant: "Bulk"; color: string; className?: string; "aria-hidden"?: boolean }>;

/** Section title with a line to the right edge (no numbers); `note` sits after the line. */
export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-3 text-[length:calc(13px*var(--aw-text-scale))] font-semibold">
        <span className="shrink-0">{title}</span>
        <span aria-hidden className="h-px flex-1 bg-border" />
        {note}
      </h3>
      {children}
    </section>
  );
}

/** Label, control, then the help line or the error (red, with an icon). */
export function Field({ id, label, help, error, children }: { id: string; label: ReactNode; help?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className={LABEL}>
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs text-destructive">
          <IconDanger className="mt-0.5 size-3 shrink-0" />
          {error}
        </p>
      ) : (
        help && (
          <p id={`${id}-help`} className={HELP}>
            {help}
          </p>
        )
      )}
    </div>
  );
}

/** An input with a fixed grey prefix ("https://", "site.com/"). */
export function Prefixed({ prefix, invalid, children }: { prefix: string; invalid?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex h-[38px] min-w-0 items-stretch overflow-hidden rounded-(--radius-control) border bg-background focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        invalid && "border-destructive ring-3 ring-destructive/20 focus-within:border-destructive focus-within:ring-destructive/20"
      )}
    >
      <span className="flex max-w-[55%] shrink-0 items-center border-r bg-muted px-2.5 text-sm text-muted-foreground">
        <span className="truncate">{prefix}</span>
      </span>
      {children}
    </div>
  );
}
export const PREFIXED_INPUT = "min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground read-only:text-muted-foreground";

/** Plain radio rows (no card): radio + title on one line, the short line under the title. */
export function RadioRows<V extends string>({
  name,
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  value: V;
  options: { value: V; label: string; line: string }[];
  onChange: (v: V) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-1">
      {options.map((o) => (
        <label
          key={o.value}
          className={cn("block cursor-pointer rounded-(--radius-control) px-2.5 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50", disabled && "cursor-default opacity-70")}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} disabled={disabled} className="size-4 shrink-0 accent-primary" />
            <Truncate text={o.label} className="text-[length:calc(13px*var(--aw-text-scale))] font-semibold" />
          </span>
          <span className="mt-0.5 block pl-[26px] text-[length:calc(11.5px*var(--aw-text-scale))] leading-snug text-muted-foreground">{o.line}</span>
        </label>
      ))}
    </div>
  );
}

/** "Active" + one help line, switch on the right. */
export function ActiveRow({ checked, onChange, help, disabled }: { checked: boolean; onChange: (on: boolean) => void; help: string; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-[length:calc(13px*var(--aw-text-scale))] font-medium">Active</p>
        <p className={HELP}>{help}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label="Active" />
    </div>
  );
}

/** A note with a small info icon. */
export function Note({ icon, children, className }: { icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 text-[length:calc(12px*var(--aw-text-scale))] text-muted-foreground", className)}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-3.5">{icon}</span>}
      <span>{children}</span>
    </p>
  );
}

/** The top red alert of a sheet. */
export function SheetAlert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 rounded-(--radius) bg-destructive/10 px-3 py-2.5 text-[length:calc(12.5px*var(--aw-text-scale))] text-destructive">
      <IconDanger className="size-3.5 shrink-0" />
      {children}
    </p>
  );
}

/**
 * The frame of a form sheet: the header, the scrolling body, and the footer
 * (Cancel + submit).
 */
export function ConfigSheet({
  open,
  onOpenChange,
  icon,
  title,
  sub,
  pending = false,
  submitDisabled = false,
  submitLabel,
  pendingLabel,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The header icon; left out (Categories, owner: no icons) = the title starts at the left edge. */
  icon?: ReactNode;
  title: string;
  sub: string;
  pending?: boolean;
  /** The submit button is off (e.g. until the website is read). */
  submitDisabled?: boolean;
  submitLabel?: string;
  pendingLabel?: string;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const phone = useIsMobile();
  const body = <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pt-1 pb-6">{children}</div>;
  const foot = (
    <div className={cn("flex shrink-0 gap-2 border-t bg-popover px-6 py-3.5", phone ? "flex-col-reverse pb-[max(1rem,env(safe-area-inset-bottom))]" : "justify-end")}>
      <SheetClose render={<Button type="button" variant="outline" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} />} disabled={pending}>
        Cancel
      </SheetClose>
      <Button type="submit" disabled={pending || submitDisabled} size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")}>
        {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
        {pending ? pendingLabel : submitLabel}
      </Button>
    </div>
  );
  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        showCloseButton={false}
        className={cn(
          "gap-0 p-0 motion-reduce:transition-none [:root[data-reduce-motion=true]_&]:transition-none",
          phone
            ? "rounded-t-[calc(var(--radius)*1.8)] data-[side=bottom]:h-[92svh]"
            : SIDE_SHEET_WIDTH
        )}
      >
        {phone && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
        <div className="flex shrink-0 items-start gap-3 px-6 pt-5 pb-4">
          {icon && <span className="shrink-0 text-muted-foreground [&_svg]:size-7">{icon}</span>}
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-base font-semibold break-words">{title}</SheetTitle>
            <SheetDescription className="mt-0.5 text-[length:calc(12.5px*var(--aw-text-scale))] break-words">{sub}</SheetDescription>
          </div>
          {!phone && (
            <Tip label="Close">
              <SheetClose render={<Button variant="ghost" size="icon-sm" aria-label="Close" className="-mt-1 -mr-1 text-muted-foreground" />} disabled={pending}>
                <CloseIcon variant="Bulk" color="currentColor" aria-hidden className="size-[18px]" />
              </SheetClose>
            </Tip>
          )}
        </div>
        <form onSubmit={onSubmit} noValidate aria-busy={pending} className="flex min-h-0 flex-1 flex-col">
          {body}
          {foot}
        </form>
      </SheetContent>
    </Sheet>
  );
}
