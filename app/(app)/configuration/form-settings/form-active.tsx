"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ApiError, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

// Owner (30 Dec, design/form-off/contract.md): turn a form off from the Forms table. For the
// transfer form the table and the Transfer form tab show and change ONE value (the server keeps
// booking_forms "transfer" and transfer-settings general.active in step): when one side saves, it
// announces the new value here and the other side follows without a reload.

type Listener = (key: string, on: boolean) => void;
const listeners = new Set<Listener>();

/** A form was turned on or off (by the table or by the Transfer form tab). */
export function announceFormActive(key: string, on: boolean) {
  listeners.forEach((l) => l(key, on));
}

/** Hear every form on/off change (module level: e.g. a cached list). Returns the stop function. */
export function subscribeFormActive(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Hear every form on/off change while mounted. */
export function useFormActiveListener(listener: Listener) {
  const ref = useRef(listener);
  useEffect(() => {
    ref.current = listener;
  });
  useEffect(() => {
    const l: Listener = (k, on) => ref.current(k, on);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
}

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

/**
 * The Forms table's Active switch: On saves at once; Off asks first in a small popover on the
 * switch (the same look as the other switches' question), whose text may hold a link (the
 * "no WhatsApp number" warning). Goes back and explains in the toast when the save fails.
 */
export function FormActiveSwitch({
  value: initial,
  label,
  lockedReason,
  title,
  text,
  warning,
  save,
  onText,
  offText,
  failText,
  say,
}: {
  value: boolean;
  label: string;
  lockedReason?: string | null;
  title: string;
  text: string;
  /** An extra line under the text (e.g. no WhatsApp number saved, with a link to set it). */
  warning?: ReactNode;
  save: (on: boolean) => Promise<unknown>;
  onText: string;
  offText: string;
  /** What the toast says when the save is refused (default: the server's message); null = no toast (the page shows it). */
  failText?: (err: unknown, on: boolean) => ReactNode | null;
  say: (text: ReactNode) => void;
}) {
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
    } catch (err) {
      setValue(!on);
      const text = failText ? failText(err, on) : errorMessage(err);
      if (text !== null) say(text);
    } finally {
      setSaving(false);
    }
  }

  const sw = (
    <span ref={anchor} className="inline-flex">
      <Switch checked={value} disabled={Boolean(lockedReason) || saving} aria-label={label} onCheckedChange={(next) => (next ? void run(true) : setAsking(true))} />
    </span>
  );
  return (
    <span className="inline-flex items-center">
      {lockedReason ? <Tip label={lockedReason}>{sw}</Tip> : sw}
      <Popover.Root open={asking} onOpenChange={(o) => !o && setAsking(false)}>
        <Popover.Portal>
          <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8} className="isolate z-50 outline-none">
            <Popover.Popup
              className={cn(
                "aw-layer w-[calc(var(--aw-px)*320)] max-w-[calc(100vw-2rem)] rounded-xl bg-popover p-4 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
                "duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
              )}
            >
              <Popover.Title className="font-heading text-base font-medium">{title}</Popover.Title>
              <Popover.Description className="mt-1.5 text-sm text-pretty text-muted-foreground">{text}</Popover.Description>
              {warning && <p className={cn("mt-2.5 rounded-md bg-amber-500/10 px-2.5 py-2 text-pretty text-amber-800 dark:text-amber-300", T(12.5))}>{warning}</p>}
              <div className="mt-4 flex flex-col-reverse gap-2 max-md:*:w-full md:flex-row md:justify-end">
                <Button variant="outline" onClick={() => setAsking(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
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

/**
 * The server's 400 reasons for turning the transfer form on, in plain words (design/form-off). Backend 6db8335:
 * 400 invalid_booking_form, every reason starts with "general.active: " (the Transfer tab's own checks), so the
 * words after it tell which one it is.
 */
const MISSING: [test: RegExp, text: string][] = [
  [/\btype\b/i, "turn on at least 1 transfer type"],
  [/price|fare/i, "give at least 1 car class its fares"],
  [/service area/i, "add (or turn on) at least 1 city or region"],
];
export function transferOnRefused(err: unknown): ReactNode {
  const reasons = err instanceof ApiError && Array.isArray(err.data?.reasons) ? (err.data.reasons as unknown[]).filter((r): r is string => typeof r === "string") : [];
  if (!reasons.length) return errorMessage(err);
  const plain = [...new Set(reasons.map((r) => MISSING.find(([t]) => t.test(r))?.[1] ?? r.replace(/^[\w.]+: /, "")))];
  return (
    <>
      The Transfer form can&apos;t turn on yet: {plain.join(", ")}.{" "}
      <a href="/configuration/form-settings?tab=transfer" className="font-medium underline underline-offset-2">
        Open the Transfer form tab
      </a>
    </>
  );
}
