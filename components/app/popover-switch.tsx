"use client";

import { useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * A setting switch (Users SPEC §3c, Categories v2.1): On saves at once; Off asks
 * first, in a small popover on the switch (owner: not a dialog). The popover
 * follows the dialogs standard (design/dialogs.md): same title and text style,
 * "Cancel" + a red "Turn off"; phones: Turn off on top, Cancel below. While saving it is disabled; on an
 * error it goes back and the toast explains. `lockedReason` = read-only, with
 * the reason as a tooltip. `dim` = shown faded (e.g. on, but hidden by its parent).
 */
export function PopoverSwitch({
  value: initial,
  label,
  lockedReason,
  confirmTitle,
  confirmText,
  save,
  onText,
  offText,
  note,
  dim,
  hint,
  say,
}: {
  value: boolean;
  label: string;
  lockedReason?: string | null;
  confirmTitle: string;
  confirmText: string;
  save: (on: boolean) => Promise<unknown>;
  onText: string;
  offText: string;
  note?: (on: boolean) => string | null;
  dim?: boolean;
  /** A tooltip on the switch (e.g. why it is dimmed). */
  hint?: string | null;
  say: (text: string) => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);

  async function run(on: boolean) {
    setSaving(true);
    setValue(on);
    try {
      await save(on);
      say(on ? onText : offText);
      router.refresh();
    } catch (err) {
      setValue(!on);
      say(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const sw = (
    <span ref={anchor} className={cn("inline-flex", dim && "opacity-55")}>
      <Switch checked={value} disabled={Boolean(lockedReason) || saving} aria-label={label} onCheckedChange={(next) => (next ? void run(true) : setAsking(true))} />
    </span>
  );
  const text = note?.(value);
  const tip = lockedReason || hint;

  return (
    <span className="inline-flex min-w-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {tip ? <Tip label={tip}>{sw}</Tip> : sw}
      {text && <span className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">{text}</span>}
      <ConfirmPopover
        anchor={anchor}
        open={asking}
        onOpenChange={setAsking}
        title={confirmTitle}
        text={confirmText}
        confirmLabel="Turn off"
        destructive
        onConfirm={() => void run(false)}
      />
    </span>
  );
}

/**
 * The small "Are you sure?" popover on a switch (owner: not a dialog). Same look
 * as a confirm (design/dialogs.md): title, one or two short sentences, "Cancel"
 * + the main button (red when it turns something off). Phones: main on top.
 * Used by PopoverSwitch and the users' two-factor switch.
 */
export function ConfirmPopover({
  anchor,
  open,
  onOpenChange,
  title,
  text,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  text: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Runs after the popover closes (save + toast there). */
  onConfirm: () => void;
}) {
  return (
    <Popover.Root open={open} onOpenChange={(o) => !o && onOpenChange(false)}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8} className="isolate z-50 outline-none">
          <Popover.Popup
            className={cn(
              "aw-layer w-[calc(var(--aw-px)*300)] max-w-[calc(100vw-2rem)] rounded-xl bg-popover p-4 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
              "duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
            )}
          >
            <Popover.Title className="font-heading text-base font-medium">{title}</Popover.Title>
            <Popover.Description className="mt-1.5 text-sm text-pretty text-muted-foreground">{text}</Popover.Description>
            <div className="mt-4 flex flex-col-reverse gap-2 max-md:*:w-full md:flex-row md:justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant={destructive ? "destructive" : "default"}
                onClick={() => {
                  onOpenChange(false);
                  onConfirm();
                }}
              >
                {confirmLabel}
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
