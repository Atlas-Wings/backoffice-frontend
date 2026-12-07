"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * A setting switch (Users SPEC §3c, Categories v2.1): On saves at once; Off asks
 * first, in a small popover on the switch. While saving it is disabled; on an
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
      {text && <span className="truncate text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">{text}</span>}
      <Popover.Root open={asking} onOpenChange={(o) => !o && setAsking(false)}>
        <Popover.Portal>
          <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8} className="isolate z-50 outline-none">
            <Popover.Popup
              aria-label={confirmTitle}
              className={cn(
                "w-[268px] rounded-[calc(var(--radius)*1.1)] bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
                "duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
              )}
            >
              <p className="text-[length:calc(12.5px*var(--aw-text-scale))] font-semibold">{confirmTitle}</p>
              <p className="mt-1 text-xs leading-normal text-muted-foreground">{confirmText}</p>
              <div className="mt-2.5 flex justify-end gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setAsking(false);
                    void run(false);
                  }}
                >
                  Turn off
                </Button>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  );
}
