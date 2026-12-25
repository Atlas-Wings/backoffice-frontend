"use client";

import { forwardRef, useImperativeHandle, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/** What the editor page can do with the box: put text at the cursor, or around the selected text (the variables panel). */
export type CodeBoxHandle = { insert: (text: string) => void; wrap: (before: string, after: string, empty: string) => void; focus: () => void };

/**
 * A light HTML code box (no editor library): line numbers on the left that scroll with the text,
 * no wrapping, monospace. Tab puts 2 spaces; press Escape first and the next Tab leaves the box
 * (Shift+Tab always leaves), so keyboard users are never trapped.
 */
export const CodeBox = forwardRef<CodeBoxHandle, { id: string; value: string; onChange: (v: string) => void; maxLength: number; invalid?: boolean; label: string; describedBy?: string; onFocus?: () => void }>(function CodeBox(
  { id, value, onChange, maxLength, invalid, label, describedBy, onFocus },
  ref
) {
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const tabOut = useRef(false);
  const lines = value.split("\n").length;

  const put = (text: string, select = false) => {
    const el = area.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = (value.slice(0, start) + text + value.slice(end)).slice(0, maxLength);
    onChange(next);
    // After React writes the new value: the cursor after the inserted text.
    requestAnimationFrame(() => {
      el.focus();
      const at = Math.min(start + text.length, next.length);
      el.setSelectionRange(select ? start : at, at);
    });
  };
  /** Around the selection (a textarea keeps it while a menu is open); nothing selected → around `empty`, which is selected after. */
  const wrap = (before: string, after: string, empty: string) => {
    const el = area.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const inner = value.slice(start, end) || empty;
    const next = (value.slice(0, start) + before + inner + after + value.slice(end)).slice(0, maxLength);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + inner.length);
    });
  };
  useImperativeHandle(ref, () => ({ insert: (t) => put(t, false), wrap, focus: () => area.current?.focus() }));

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      tabOut.current = true;
      return;
    }
    if (e.key === "Tab" && !e.shiftKey && !tabOut.current) {
      e.preventDefault();
      put("  ");
      return;
    }
    tabOut.current = false;
  };

  // Phones: the textarea is 16px (globals.css, no zoom on focus), so the line numbers follow it.
  return (
    <div className={cn("flex min-h-0 flex-1 overflow-hidden font-mono text-[calc(var(--aw-px)*12.5)] leading-[1.6] max-md:text-[max(16px,1rem)]", invalid && "ring-1 ring-destructive ring-inset")}>
      <div ref={gutter} aria-hidden className="w-[calc(var(--aw-px)*44)] shrink-0 overflow-hidden border-r bg-muted/40 py-3 pr-2 text-right text-muted-foreground/70 tabular-nums select-none">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        ref={area}
        id={id}
        value={value}
        maxLength={maxLength}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onFocus={onFocus}
        onKeyDown={onKey}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        className="min-h-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-3 whitespace-pre text-foreground outline-none"
      />
    </div>
  );
});

/** "1 234/100 000": muted, amber near the limit, red at it (the textarea counter's rule). */
export function Counter({ count, max, id }: { count: number; max: number; id?: string }) {
  const at = count >= max;
  const near = !at && count >= max * 0.9;
  const n = new Intl.NumberFormat("en-GB");
  return (
    <span id={id} className={cn("text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-none tabular-nums", at ? "font-medium text-destructive" : near ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
      <span aria-hidden>
        {n.format(count)}/{n.format(max)}
      </span>
      <span className="sr-only">
        {count} of {max} characters
      </span>
    </span>
  );
}
