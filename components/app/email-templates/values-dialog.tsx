"use client";

import { useMemo, useState } from "react";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { blockTag, type TemplateBlock, type TemplateVar } from "@/lib/email-templates";
import { cn } from "@/lib/utils";
import { IconCopy, IconShowIf } from "./icons";

/** The group of a value, from the start of its name ("customer.name" → Customer). */
const GROUPS: Record<string, string> = {
  customer: "Customer",
  booking: "Booking",
  product: "Booking",
  option: "Booking",
  payment: "Payment",
  email: "The email's words",
  brand: "Brand",
  user: "User",
};
const groupOf = (name: string) => GROUPS[name.split(".")[0]] ?? "Other";
const TAG = "font-mono text-[calc(var(--aw-px)*12)] font-medium";
const SUB = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground";
const ROW = "group/v flex min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted/60 focus-within:bg-muted/60";
const ICON = "size-7 text-muted-foreground hover:text-foreground max-md:size-9";

/**
 * Owner (2026-12-25): every value the email can use, in a dialog opened from the Values button next to the
 * HTML counter. Grouped (Customer, Booking…, then the ready-made blocks), each with a short description and
 * a sample. Click = put it at the cursor in the HTML; Copy = for the Subject; the eye = "Show only if".
 */
export function ValuesDialog({
  open,
  onOpenChange,
  vars,
  blocks,
  onInsert,
  onWrap,
  say,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  vars: TemplateVar[];
  blocks: TemplateBlock[];
  onInsert: (text: string) => void;
  onWrap: (name: string) => void;
  say: (text: string) => void;
}) {
  const [q, setQ] = useState("");
  const match = (...t: string[]) => !q.trim() || t.join(" ").toLowerCase().includes(q.trim().toLowerCase());
  const groups = useMemo(() => {
    const out = new Map<string, TemplateVar[]>();
    for (const v of vars) {
      const g = groupOf(v.name);
      out.set(g, [...(out.get(g) ?? []), v]);
    }
    return [...out];
  }, [vars]);
  const shownBlocks = blocks.filter((b) => match(b.name, b.description));
  const shownGroups = groups.map(([g, list]) => [g, list.filter((v) => match(v.name, v.description, v.sample, g))] as const).filter(([, list]) => list.length);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) setQ("");
  };
  const insert = (text: string) => {
    close(false);
    // After the dialog gives the focus back: the text goes where the cursor was.
    requestAnimationFrame(() => onInsert(text));
    say(`${text} added to the HTML.`);
  };
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => say(`${text} copied.`),
      () => say("Could not copy. Try again.")
    );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="lg" className="aw-layer flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 pt-5 pb-4">
          <DialogTitle>Values you can use</DialogTitle>
          <DialogDescription>Click one to put it where your cursor is in the HTML. Copy it to use it in the Subject.</DialogDescription>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search values" aria-label="Search values" className="mt-1" />
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {shownGroups.map(([g, list]) => (
            <section key={g} aria-label={g} className="mb-3">
              <h3 className="mb-1 px-2 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase">{g}</h3>
              <ul>
                {list.map((v) => {
                  const tag = `{{${v.name}}}`;
                  return (
                    <li key={v.name} className={ROW}>
                      <button type="button" onClick={() => insert(tag)} className="flex min-w-0 flex-1 flex-col items-start rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className={TAG}>{tag}</span>
                        <span className={cn(SUB, "w-full truncate")}>
                          {v.description}
                          {v.sample && <span className="text-muted-foreground/80"> · e.g. {v.sample}</span>}
                        </span>
                      </button>
                      <Tip label={`Show only if ${v.name} has a value`}>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Show only if ${v.name} has a value`}
                          className={ICON}
                          onClick={() => {
                            close(false);
                            requestAnimationFrame(() => onWrap(v.name));
                          }}
                        >
                          <IconShowIf />
                        </Button>
                      </Tip>
                      <Tip label="Copy">
                        <Button variant="ghost" size="icon" aria-label={`Copy ${tag}`} className={ICON} onClick={() => copy(tag)}>
                          <IconCopy />
                        </Button>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {shownBlocks.length > 0 && (
            <section aria-label="Blocks" className="mb-3">
              <h3 className="mb-1 px-2 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase">Ready-made blocks · HTML only</h3>
              <ul>
                {shownBlocks.map((b) => {
                  const tag = blockTag(b.name);
                  return (
                    <li key={b.name} className={ROW}>
                      <button type="button" onClick={() => insert(tag)} className="flex min-w-0 flex-1 flex-col items-start rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className={TAG}>{tag}</span>
                        <span className={cn(SUB, "w-full truncate")}>{b.description}</span>
                      </button>
                      <Tip label="Copy">
                        <Button variant="ghost" size="icon" aria-label={`Copy ${tag}`} className={ICON} onClick={() => copy(tag)}>
                          <IconCopy />
                        </Button>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {!shownGroups.length && !shownBlocks.length && <p className={cn(SUB, "px-2 py-6 text-center")}>No value matches “{q.trim()}”.</p>}
        </div>
        <p className={cn(SUB, "border-t px-5 py-3")}>
          The eye wraps the selected HTML in {"{{#if …}}…{{/if}}"}: it shows only when that value is not empty.
        </p>
      </DialogContent>
    </Dialog>
  );
}
