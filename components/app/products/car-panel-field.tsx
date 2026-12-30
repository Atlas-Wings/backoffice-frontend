"use client";

import { useState } from "react";
import { AccentField } from "@/app/(app)/configuration/form-settings/appearance-fields";
import { isHex } from "@/app/(app)/configuration/form-settings/parts";
import { Bone } from "@/components/app/data-table/parts";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { IconSuccess } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { setCarPanel, useFormLook } from "./car-panel";
import { IconArrowRight } from "./icons";

// Owner (30 Dec, design/car-panel-colour/contract.md): ONE colour for the panel behind every vehicle
// class image, set here for the whole page. "Same as form colour" (null) is the default: the panel
// follows Form settings › Appearance › Accent. Saved through form-settings with ONLY appearance.carPanel,
// so nothing else changes; Form settings never sends it, so saving there keeps it.

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;
/** The ring keeps a light colour (e.g. #F5E6C8) easy to see on white. */
const DOT = "inline-block size-[calc(var(--aw-px)*14)] shrink-0 rounded-full ring-1 ring-foreground/25";

export function CarPanelField({ say, canEdit = true, bones = false }: { say: (text: string) => void; canEdit?: boolean; bones?: boolean }) {
  const { accent, carPanel, ready } = useFormLook();
  const shown = carPanel ?? accent;
  const [open, setOpen] = useState(false);
  const [same, setSame] = useState(true);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (next: boolean) => {
    if (busy) return;
    if (next) {
      setSame(carPanel === null);
      setValue(carPanel ?? accent);
      setError(null);
    }
    setOpen(next);
  };
  const pick = (v: string) => {
    setSame(false);
    setValue(v);
    setError(null);
  };
  const changed = same ? carPanel !== null : value.trim().toLowerCase() !== carPanel;

  async function save() {
    const next = same ? null : value.trim().toLowerCase();
    if (next !== null && !isHex(next)) {
      setError("Enter a colour like #008768.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ appearance?: { carPanel?: unknown } | null }>("/config/form-settings", { method: "PUT", body: { appearance: { carPanel: next } } });
      // The server's answer when it has the key; else what we sent (an older server ignores it).
      const saved = r?.appearance && "carPanel" in r.appearance ? (typeof r.appearance.carPanel === "string" ? r.appearance.carPanel : null) : next;
      setCarPanel(saved);
      setOpen(false);
      say(saved ? `The car panel is now ${saved.toUpperCase()} on every vehicle image.` : "The car panel follows the form colour again.");
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  // Owner rule: the skeleton has the same line, so nothing moves when it loads (the page skeleton,
  // and until the colour is read).
  if (bones || !ready)
    return (
      <div aria-hidden className={cn("flex min-w-0 items-center gap-x-2.5 pb-3", T(12.5))}>
        <span className="font-medium">Panel colour</span>
        <span className="inline-flex h-8 items-center gap-2 px-2">
          <Bone w={14} h={14} r={7} />
          <Bone w={120} h={10} />
        </span>
      </div>
    );
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 pb-3", T(12.5))}>
      <span className="font-medium">Panel colour</span>
      <ToolbarPopover
        label="Panel colour"
        open={open}
        onOpenChange={toggle}
        align="start"
        className="w-[calc(var(--aw-px)*340)] max-w-[calc(100vw-24px)] p-3"
        trigger={
          <button
            type="button"
            disabled={!canEdit}
            aria-label={`Panel colour: ${carPanel ? carPanel.toUpperCase() : "same as form colour"}. Change it`}
            className="inline-flex h-8 max-w-full items-center gap-2 rounded-(--radius-control) px-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60 data-popup-open:bg-muted"
          >
            <span aria-hidden className={DOT} style={{ background: shown }} />
            <span className={cn("truncate", carPanel && "font-mono uppercase")}>{carPanel ?? "Same as form colour"}</span>
            <IconArrowRight className="size-3 shrink-0 rotate-90 text-muted-foreground" />
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <p className={cn("text-muted-foreground", T(12))}>The colour behind every car image, here and on both forms.</p>
          <button
            type="button"
            role="radio"
            aria-checked={same}
            onClick={() => {
              setSame(true);
              setError(null);
            }}
            className={cn("flex items-center gap-2.5 rounded-(--radius-control) px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", T(12.5), same && "bg-muted font-medium")}
          >
            <span aria-hidden className={DOT} style={{ background: accent }} />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span>Same as form colour</span>
              <span className={cn("font-mono text-muted-foreground uppercase", T(11))}>{accent}</span>
            </span>
            {same && <IconSuccess className="size-4 text-primary" />}
          </button>
          <div className="flex flex-col gap-1.5">
            <span className={cn("text-muted-foreground", T(11.5))}>Or its own colour</span>
            {/* The Form settings accent picker (presets + a hex field), reused as it is. */}
            <AccentField id="car-panel-colour" name="Panel colour" value={same ? "" : value} onChange={pick} invalid={!!error} />
          </div>
          {error && (
            <p role="alert" className={cn("text-destructive", T(12))}>
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => toggle(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={busy || !changed} onClick={() => void save()}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </ToolbarPopover>
    </div>
  );
}
