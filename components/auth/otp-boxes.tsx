"use client";

import { Fragment, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The XS code input (users v4 §2): 6 boxes 28 × 32, 13px digits, "3 – 3". On
 * phones the boxes fill the width and are 44px high. One real input sits on top
 * (invisible), so typing, paste and the phone's "fill code" all work.
 */
export function OtpBoxes({
  id,
  value,
  onChange,
  invalid,
  readOnly,
  autoFocus,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  describedBy?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(Boolean(autoFocus));
  const at = Math.min(value.length, 5);
  return (
    <div className="relative flex w-full items-center gap-1.5 md:inline-flex md:w-auto" onClick={() => input.current?.focus()}>
      {Array.from({ length: 6 }, (_, i) => (
        <Fragment key={i}>
          {i === 3 && (
            <span aria-hidden className="w-2.5 shrink-0 text-center text-muted-foreground">
              –
            </span>
          )}
          <span
            aria-hidden
            className={cn(
              "grid h-8 w-7 place-items-center rounded-[calc(var(--radius-control)*0.8)] border bg-background font-mono text-[calc(var(--aw-px)*13)] tabular-nums max-md:h-11 max-md:min-w-0 max-md:flex-1 max-md:text-base",
              invalid && "border-destructive",
              focused && i === at && !readOnly && (invalid ? "ring-3 ring-destructive/20" : "border-ring ring-3 ring-ring/50")
            )}
          >
            {value[i] ?? (focused && i === at && !readOnly ? <span className="h-3.5 w-px animate-pulse bg-foreground motion-reduce:animate-none" /> : "")}
          </span>
        </Fragment>
      ))}
      <input
        ref={input}
        id={id}
        name="code"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        // All 6 boxes full and a new digit typed: start a new code with it.
        onKeyDown={(e) => {
          if (!readOnly && value.length === 6 && /^\d$/.test(e.key) && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
            e.preventDefault();
            onChange(e.key);
          }
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        readOnly={readOnly}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        // 16px keeps iOS from zooming; the text itself is never seen.
        className="absolute inset-0 h-full w-full cursor-text text-base opacity-0"
      />
    </div>
  );
}
