"use client";

import { IconArrowRight } from "@/components/app/icons";
import { IconLock } from "@/components/app/data-table/dt-icons";
import { roleLabel } from "@/lib/auth-types";
import { actionLabel, actorName, categoryLabel, changes, deviceName, type AuditEntry } from "@/lib/audit";
import { cn } from "@/lib/utils";
import { targetName, whenParts, type Person } from "./model";

/** A short line under each field name, so the change reads on its own. */
const FIELD_HELP: Record<string, string> = {
  role: "what the person can open and do",
  fleetType: "for fleet users: a driver or a car",
  enabled: "can log in",
  required: "must use an authenticator app at login",
  email: "used to log in",
  displayName: "shown in the app",
  reason: "why the login was refused",
  allowed: "can reset their own password by email",
};

const EMPTY = <i className="text-muted-foreground not-italic">(empty)</i>;

/** Before: muted and struck through. "—" or missing = (empty). */
function OldValue({ value }: { value: string | null }) {
  if (value === null || value === "—") return EMPTY;
  return <s className="text-muted-foreground decoration-muted-foreground/60">{value}</s>;
}

/** After: strong. */
function NewValue({ value }: { value: string | null }) {
  if (value === null || value === "—") return EMPTY;
  return <b className="font-semibold">{value}</b>;
}

const HEAD = "mb-1 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";

/**
 * Row details: every field before → after, and the full entry (time with
 * seconds + UTC, who, action code, target id, IPs, the whole device text).
 * Read-only on purpose.
 */
export function EntryDetails({
  entry,
  names,
  people,
  stacked,
}: {
  entry: AuditEntry;
  names: Record<string, string>;
  people: Record<string, Person>;
  /** Phone: one column. */
  stacked?: boolean;
}) {
  const fields = changes(entry);
  const { time, date, utc } = whenParts(entry.at);
  const actor = entry.actor?.id ? people[entry.actor.id] : undefined;
  const who = actorName(entry);
  const target = targetName(entry, names);
  const proxy = entry.peerIp && entry.peerIp !== entry.clientIp ? entry.peerIp : null;

  return (
    <div
      className={cn(
        "grid gap-3 text-xs",
        stacked ? "grid-cols-1 p-3" : "grid-cols-1 pt-1.5 pr-4 pb-3 pl-[calc(var(--aw-px)*52)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-x-6"
      )}
    >
      <section aria-label="What changed" className="min-w-0">
        <h3 className={HEAD}>What changed</h3>
        {fields.length === 0 ? (
          <p className="text-muted-foreground">No field was changed.</p>
        ) : (
          // Same arrow style as the Change column, but every field and the full values.
          <ul className="flex flex-col gap-2.5">
            {fields.map((f) => (
              <li key={f.key}>
                <p className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className="font-medium">{f.label}</span>
                  {FIELD_HELP[f.key] && (
                    <span className="text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">{FIELD_HELP[f.key]}</span>
                  )}
                </p>
                <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] break-words">
                  <OldValue value={f.from} />
                  <IconArrowRight aria-label="changed to" className="size-3.5 shrink-0 self-center text-muted-foreground" />
                  <NewValue value={f.to} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Entry" className="min-w-0">
        <h3 className={HEAD}>Entry</h3>
        <dl className="grid grid-cols-[calc(var(--aw-px)*74)_minmax(0,1fr)] gap-x-2.5 gap-y-1">
          <dt className="text-muted-foreground">Time</dt>
          <dd className="tabular-nums">
            {date}, {time} <span className="text-muted-foreground">(Casablanca) · {utc} UTC</span>
          </dd>
          <dt className="text-muted-foreground">Who</dt>
          <dd className="break-words">
            {who}
            {(actor?.email ?? entry.actor?.email) && <span className="text-muted-foreground"> · {actor?.email ?? entry.actor?.email}</span>}
            {actor && <span className="text-muted-foreground"> · {roleLabel(actor.role)}</span>}
          </dd>
          <dt className="text-muted-foreground">Action</dt>
          <dd className="break-words">
            {actionLabel(entry.action)} <span className="text-muted-foreground">· {entry.action} · {categoryLabel(entry.category)}</span>
          </dd>
          <dt className="text-muted-foreground">Target</dt>
          <dd className="break-words">
            {target}
            {entry.targetId && (
              <span className="text-muted-foreground">
                {" "}
                · {entry.targetType === "USER" ? "User" : (entry.targetType ?? "Item")} {entry.targetId.slice(0, 8)}
              </span>
            )}
          </dd>
          <dt className="text-muted-foreground">IP</dt>
          <dd className="tabular-nums">
            {entry.clientIp ?? entry.peerIp ?? "—"}
            {entry.clientIp && <span className="text-muted-foreground"> (client)</span>}
            {proxy && <span className="text-muted-foreground"> · {proxy} (proxy)</span>}
          </dd>
          <dt className="text-muted-foreground">Device</dt>
          <dd className="font-mono text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] break-all text-muted-foreground">
            {entry.userAgent || deviceName(entry.userAgent)}
          </dd>
          <dt className="text-muted-foreground">Entry ID</dt>
          <dd className="font-mono text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] break-all">{entry.id}</dd>
        </dl>
        {/* The old button line (owner): the read-only note stays at its bottom right. */}
        <div className="mt-2 flex min-h-7 items-center">
          <span className="ml-auto inline-flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
            <IconLock className="size-3" />
            Read-only: entries cannot be changed or deleted.
          </span>
        </div>
      </section>
    </div>
  );
}
