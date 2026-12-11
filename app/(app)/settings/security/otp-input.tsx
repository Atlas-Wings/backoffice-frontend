"use client";

import { Fragment, useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const LENGTH = 6;

/**
 * The 6-digit code from the authenticator app, one box per digit.
 * Typing moves to the next box, Backspace goes back, a pasted (or phone
 * auto-filled) code fills every box. Number pad on phones. `value` is the
 * digits typed so far (0 to 6).
 */
export function OtpInput({
  id,
  value,
  onChange,
  readOnly,
  autoFocus,
  invalid,
  label = "6-digit code",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  label?: string;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  // The newest code, also before React shows it: focus moves in the same event.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const set = (next: string) => {
    latest.current = next;
    onChange(next);
  };
  const focus = (i: number) => boxes.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus();

  /** Put digits in from box `at` on (typing one, or a paste / auto-fill of many). */
  function put(at: number, typed: string) {
    const digits = typed.replace(/\D/g, "");
    if (!digits) return;
    const start = Math.min(at, value.length);
    const next = (value.slice(0, start) + digits).slice(0, LENGTH);
    set(next);
    focus(next.length);
  }

  /** A change in box `i`: one digit replaces that box; more (paste, auto-fill) fill from there. */
  function type(i: number, raw: string) {
    const v = raw.replace(/\D/g, "");
    if (!v) return;
    if (i < value.length && v.length <= 2) {
      // The box had a digit and the caret was beside it: keep the new one.
      const d = v.length === 2 && v[0] === value[i] ? v[1] : v[0];
      set(value.slice(0, i) + d + value.slice(i + 1));
      focus(i + 1);
      return;
    }
    put(i, v);
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      e.preventDefault();
      // The box has a digit: clear it (and the ones after). Empty: go back one and clear it.
      const at = i < value.length ? i : i - 1;
      if (at < 0) return;
      set(value.slice(0, at));
      focus(at);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focus(Math.min(i + 1, value.length));
    }
  }

  function onPaste(i: number, e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    put(i, e.clipboardData.getData("text"));
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} id={`${id}-label`} className="text-[calc(var(--aw-px)*12.5)] font-medium">
        {label}
      </label>
      <div role="group" aria-labelledby={`${id}-label`} className="flex items-center gap-1.5">
        {Array.from({ length: LENGTH }, (_, i) => (
          <Fragment key={i}>
          {/* Owner: 3 – 3, easier to read off the app. */}
          {i === LENGTH / 2 && (
            <span aria-hidden className="px-0.5 text-[calc(var(--aw-px)*13)] text-muted-foreground">
              –
            </span>
          )}
          <input
            ref={(el) => {
              boxes.current[i] = el;
            }}
            id={i === 0 ? id : undefined}
            name={i === 0 ? "code" : undefined}
            aria-label={i === 0 ? undefined : `Digit ${i + 1}`}
            aria-invalid={invalid || undefined}
            inputMode="numeric"
            // Only the first box takes the phone's suggested code; type() spreads it.
            autoComplete={i === 0 ? "one-time-code" : "off"}
            pattern="[0-9]*"
            maxLength={LENGTH}
            value={value[i] ?? ""}
            readOnly={readOnly}
            autoFocus={autoFocus && i === 0}
            // Always type into the first empty box: no gaps in the code.
            onFocus={(e) => {
              if (i > latest.current.length) focus(latest.current.length);
              else e.currentTarget.select();
            }}
            onChange={(e) => type(i, e.target.value)}
            onKeyDown={(e) => onKeyDown(i, e)}
            onPaste={(e) => onPaste(i, e)}
            className={cn(
              "h-8 w-7 rounded-(--radius-control) border border-input bg-background text-center font-mono text-[calc(var(--aw-px)*13)] font-medium outline-none dark:bg-input/30",
              "transition-[border-color,box-shadow] focus:border-ring focus:ring-3 focus:ring-ring/50 motion-reduce:transition-none",
              "read-only:opacity-70 max-md:h-10 max-md:w-9",
              invalid && "border-destructive focus:border-destructive focus:ring-destructive/20"
            )}
          />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
