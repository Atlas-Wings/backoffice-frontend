"use client";

import { useId, useState, type ChangeEvent, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** From this share of the limit the counter turns amber ("near the limit"). */
const NEAR = 0.9;

/**
 * The back office's textarea (owner): with `maxLength` (the server's limit) it shows "0/500" under the box on the
 * right, muted, amber near the limit, red at the limit. Screen readers get "12 of 500 characters" with the box.
 * Works controlled (`value`) or not (`defaultValue`). `wrapperClassName` styles the box + counter wrapper
 * (e.g. flex-1 in a grid cell); `className` styles the textarea itself, as before.
 */
export function Textarea({ maxLength, value, defaultValue, onChange, className, wrapperClassName, ...props }: ComponentProps<"textarea"> & { wrapperClassName?: string }) {
  const id = useId();
  const [typed, setTyped] = useState(() => String(defaultValue ?? "").length);
  const count = value !== undefined ? String(value).length : typed;
  const change = (e: ChangeEvent<HTMLTextAreaElement>) => {
    if (value === undefined) setTyped(e.target.value.length);
    onChange?.(e);
  };
  if (!maxLength) return <textarea value={value} defaultValue={defaultValue} onChange={change} className={className} {...props} />;
  const at = count >= maxLength;
  const near = !at && count >= maxLength * NEAR;
  const counterId = `${id}-count`;
  const describedBy = [props["aria-describedby"], counterId].filter(Boolean).join(" ");
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wrapperClassName)}>
      <textarea value={value} defaultValue={defaultValue} onChange={change} maxLength={maxLength} className={className} {...props} aria-describedby={describedBy} />
      <span
        id={counterId}
        className={cn(
          "self-end text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-none tabular-nums",
          at ? "font-medium text-destructive" : near ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground"
        )}
      >
        <span aria-hidden>
          {count}/{maxLength}
        </span>
        <span className="sr-only">
          {count} of {maxLength} characters
        </span>
      </span>
    </div>
  );
}
