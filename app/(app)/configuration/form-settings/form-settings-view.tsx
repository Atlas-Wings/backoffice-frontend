"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import * as Isx from "iconsax-react";
import { IconDanger, IconInfo, IconLoadError, IconRefresh, IconSuccess } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { BONE, LockNote, NOTE_LINE, Row, Section } from "../../settings/general/parts";
import {
  API_PATH,
  ApplyNote,
  FORMAT_VERSION,
  MORE_LATER,
  NOTE_BOX,
  NOTE_MAX,
  NOTE_ROW,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  PREVIEW_PHONE,
  type FormSettings,
} from "./parts";

// Configuration › Form settings (design/configuration/SPEC.md §7). The page does not
// save each control by itself: changes wait in a sticky bar (Discard · Save changes).
// Today only the WhatsApp note is known; the plugin's other settings come later.

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Linear"; color?: string; size?: number | string; className?: string; "aria-hidden"?: boolean }>;
const WhatsappIcon = Isx.Whatsapp as IconsaxIcon;

/** A changed control: amber ring until it is saved or discarded. */
const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";

export function FormSettingsView({ initial }: { initial: FormSettings | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState<FormSettings | null>(initial);
  const [note, setNote] = useState(initial?.whatsappNote.text ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const noteChanged = saved !== null && note !== saved.whatsappNote.text;
  const changes = noteChanged ? 1 : 0;
  const empty = note.trim() === "";

  // Leaving with unsaved changes asks first (reload, close, typed address).
  useEffect(() => {
    if (!changes) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  if (!saved) {
    return (
      <div className="pb-4">
        <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
        <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-16 text-center text-[12.5px]">
          <IconLoadError className="mb-1 size-10 text-destructive" />
          <b className="text-[13.5px] font-semibold">Could not load the form settings</b>
          <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer. The forms keep working with the last saved settings.</p>
          <Button variant="outline" onClick={() => router.refresh()}>
            <IconRefresh />
            Try again
          </Button>
        </div>
      </div>
    );
  }

  async function save() {
    if (pending || empty) return;
    setPending(true);
    setError(null);
    try {
      const next = await api<FormSettings>(API_PATH, { method: "PUT", body: { version: FORMAT_VERSION, whatsappNote: { text: note.trim() } } });
      setSaved(next);
      setNote(next.whatsappNote.text);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  function discard() {
    setNote(saved!.whatsappNote.text);
    setError(null);
  }

  return (
    <div className="pb-24 max-md:pb-36">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <ApplyNote />
      {done && !changes && (
        <p role="status" className={cn(NOTE_LINE, "mb-5")}>
          <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
          Saved. All forms use the new settings now.
        </p>
      )}

      <Section id="phone" title="Phone field">
        <Row
          label={NOTE_ROW.label}
          help={NOTE_ROW.help}
          below={
            <div className="grid items-start gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="whatsapp-note" className="sr-only">
                  Note text
                </label>
                <textarea
                  id="whatsapp-note"
                  value={note}
                  maxLength={NOTE_MAX}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setDone(false);
                  }}
                  aria-invalid={empty || undefined}
                  className={cn(
                    NOTE_BOX,
                    "w-full resize-none rounded-(--radius-control) border border-input bg-background px-2.5 py-2 text-[13px] leading-[1.45] outline-none dark:bg-input/30",
                    "transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                    noteChanged && CHANGED,
                    empty && "border-destructive"
                  )}
                />
                <span className="flex justify-between gap-3 text-[11px] text-muted-foreground">
                  <span className={cn(empty && "text-destructive")}>{empty ? "Write the note: every form shows it." : "One text for every form."}</span>
                  <span className="tabular-nums">
                    {note.length} / {NOTE_MAX}
                  </span>
                </span>
              </div>
              <Preview text={note.trim() || "…"} />
            </div>
          }
        >
          <LockNote text={NOTE_ROW.lock} />
        </Row>
      </Section>
      <p className="text-[12.5px] text-muted-foreground">{MORE_LATER}</p>

      {changes > 0 && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 mt-6 flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[13px] shadow-lg max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:flex-col max-md:items-stretch"
        >
          <span className="inline-flex items-center gap-2">
            {error ? <IconDanger className="size-4 text-destructive" /> : <IconInfo className="size-4 text-amber-500" />}
            {error ? (
              <span className="text-destructive">Not saved. {error}</span>
            ) : (
              <span>
                <b className="font-semibold">{changes === 1 ? "1 change" : `${changes} changes`}</b> not saved
              </span>
            )}
          </span>
          <span className="flex gap-1.5 max-md:[&>*]:flex-1">
            <Button variant="ghost" size="sm" onClick={discard} disabled={pending}>
              Discard
            </Button>
            <Button size="sm" onClick={save} disabled={pending || empty}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

/** How the phone field and the note look on the form. */
function Preview({ text, bones }: { text: string; bones?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 text-[11.5px]">
      <span className="text-muted-foreground">Preview on the form</span>
      <div className="flex flex-col gap-[5px] rounded-(--radius) border border-dashed p-3">
        <span className="text-xs font-medium">Phone</span>
        <span className="flex h-8 items-center rounded-(--radius-control) border border-input bg-background px-2.5 text-[13px] text-muted-foreground dark:bg-input/30">
          {PREVIEW_PHONE}
        </span>
        <small className="flex items-start gap-[5px] text-[11.5px] leading-[1.4] text-muted-foreground">
          <WhatsappIcon variant="Bulk" color="currentColor" aria-hidden className="mt-px size-3 flex-none text-[#25d366]" />
          {bones ? <span className={cn(BONE, "h-[16px] w-56 rounded-[3px]")} /> : <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>}
        </small>
      </div>
    </div>
  );
}

/** The route's loader: the same header, note, section and row; the text box is a bone. */
export function FormSettingsLoader() {
  return (
    <div className="pb-24" aria-busy="true" aria-label="Loading form settings">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <ApplyNote />
      <Section title="Phone field">
        <Row
          label={NOTE_ROW.label}
          help={NOTE_ROW.help}
          below={
            <div className="grid items-start gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className={cn(BONE, NOTE_BOX, "block rounded-(--radius-control)")} />
                <span className="flex justify-between gap-3 text-[11px] text-muted-foreground">
                  <span>One text for every form.</span>
                  <span className={cn(BONE, "h-[14px] w-12 rounded-[3px]")} />
                </span>
              </div>
              <Preview text="" bones />
            </div>
          }
        >
          <LockNote text={NOTE_ROW.lock} />
        </Row>
      </Section>
      <p className="text-[12.5px] text-muted-foreground">{MORE_LATER}</p>
    </div>
  );
}
