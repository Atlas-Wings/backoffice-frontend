"use client";

import Link from "next/link";
import { IconArrowRight } from "@/components/app/icons";
import { Bone } from "@/components/app/data-table/parts";
import { IconSystem } from "@/components/app/data-table/dt-icons";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { actionLabel, actorName, categoryLabel, changes, deviceName, ipText, type AuditEntry, type Change } from "@/lib/audit";
import { cn } from "@/lib/utils";
import { Truncate } from "@/components/app/data-table/truncate";
import { initials, targetName, whenParts } from "./model";

const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";

/** Area tag: Access = info, Users = accent, Settings = violet, Operations = green. Always text, never colour alone. */
export function AreaTag({ category }: { category: string }) {
  const tone =
    category === "ACCESS"
      ? "bg-blue-500/12 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300"
      : category === "USERS"
        ? "bg-primary-soft text-primary dark:text-[color-mix(in_oklab,var(--primary)_80%,white)]"
        : category === "CONFIG"
          ? "bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
          : category === "OPERATIONS"
            ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
            : "bg-muted text-muted-foreground";
  return (
    <span
      data-aw-control
      className={cn(
        "inline-flex h-[calc(var(--aw-px)*17)] shrink-0 items-center rounded-[min(var(--radius-control),calc(var(--aw-px)*5))] px-1.5 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium whitespace-nowrap",
        tone
      )}
    >
      {categoryLabel(category)}
    </span>
  );
}

/** Initials in a circle; System = gear on the accent tint. */
export function Who({ entry, small }: { entry: AuditEntry; small?: boolean }) {
  const name = actorName(entry);
  const system = !entry.actor || entry.actor.type === "SYSTEM";
  return (
    <span className={cn("flex min-w-0 items-center", small ? "gap-1.5" : "gap-[calc(var(--aw-px)*7)]")}>
      <span
        aria-hidden
        className={cn(
          "inline-grid shrink-0 place-items-center rounded-full border font-semibold",
          small ? "size-[calc(var(--aw-px)*18)] text-[calc(var(--aw-px)*8)]" : "size-[calc(var(--aw-px)*22)] text-[calc(var(--aw-px)*9)]",
          system ? "border-transparent bg-primary-soft text-primary" : "bg-muted"
        )}
      >
        {system ? <IconSystem className={small ? "size-2.5" : "size-3"} /> : initials(name)}
      </span>
      <Truncate text={name} />
    </span>
  );
}

function ChangeLine({ change }: { change: Change }) {
  return (
    <>
      <span className="text-muted-foreground">{change.label}:</span>{" "}
      {change.from !== null && <s className="decoration-muted-foreground/60">{change.from}</s>}
      {change.from !== null && change.to !== null && (
        <IconArrowRight aria-label="changed to" className="mx-1 inline size-3 align-[calc(var(--aw-px)*-2)] text-muted-foreground" />
      )}
      {change.to !== null && <b className="font-medium">{change.to}</b>}
    </>
  );
}

/** Up to `lines` lines "Field: before → after", then "+N more". One line = "+N". */
const lineText = (c: Change) => `${c.label}: ${c.from ?? "(empty)"} → ${c.to ?? "(empty)"}`;

export function Changes({ entry, lines }: { entry: AuditEntry; lines: number }) {
  const list = changes(entry);
  if (list.length === 0) return <span className="text-muted-foreground">—</span>;
  const shown = list.slice(0, lines);
  const more = list.length - shown.length;
  if (lines === 1) {
    return (
      <Truncate text={list.map(lineText).join(" · ")} className="text-xs">
        <ChangeLine change={shown[0]} />
        {more > 0 && <span className="ml-1 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold text-muted-foreground">+{more}</span>}
      </Truncate>
    );
  }
  return (
    <span className="flex min-w-0 flex-col gap-0.5 text-xs">
      {shown.map((c) => (
        <Truncate key={c.label} text={lineText(c)}>
          <ChangeLine change={c} />
        </Truncate>
      ))}
      {more > 0 && <span className="text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold text-muted-foreground">+{more} more</span>}
    </span>
  );
}

/** The 6 columns, default order (design/action-log/SPEC.md §2). */
export function auditColumns(names: Record<string, string>): DataTableColumn<AuditEntry>[] {
  return [
    {
      id: "when",
      label: "When",
      width: "15%",
      sort: "descending",
      cell: (e, { compact }) => {
        const { time, date } = whenParts(e.at);
        return compact ? (
          <span className="block truncate tabular-nums">
            {time} <span className={SMALL}>{date}</span>
          </span>
        ) : (
          <span className="flex flex-col leading-tight tabular-nums">
            <span>{time}</span>
            <span className={SMALL}>{date}</span>
          </span>
        );
      },
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={64 - ((i * 7) % 20)} />
          {!compact && <Bone w={70 - ((i * 5) % 18)} h={8} />}
        </span>
      ),
    },
    {
      id: "who",
      label: "Who",
      width: "13.5%",
      cell: (e) => <Who entry={e} />,
      skeleton: (i) => (
        <span className="flex items-center gap-[calc(var(--aw-px)*7)]">
          <Bone w={22} h={22} r={11} />
          <Bone w={70 + ((i * 13) % 40)} />
        </span>
      ),
    },
    {
      id: "what",
      label: "What",
      width: "17.5%",
      cell: (e, { compact }) =>
        compact ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <Truncate text={actionLabel(e.action)} className="font-medium" />
            <AreaTag category={e.category} />
          </span>
        ) : (
          <span className="flex min-w-0 flex-col items-start gap-0.5 leading-tight">
            <Truncate text={actionLabel(e.action)} className="max-w-full font-medium" />
            <AreaTag category={e.category} />
          </span>
        ),
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={120 - ((i * 7) % 20)} />
          {!compact && <Bone w={52 - ((i * 5) % 18)} h={8} />}
        </span>
      ),
    },
    {
      id: "target",
      label: "Target",
      width: "14%",
      cell: (e) => {
        const name = targetName(e, names);
        // A user who still exists: open their row in the Users table.
        if (e.targetType === "USER" && e.targetId && names[e.targetId] && name !== "Own account")
          return (
            <Link href={`/users?open=${e.targetId}`} className="block min-w-0 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              <Truncate text={name} />
            </Link>
          );
        return <Truncate text={name} className={cn((name === "—" || name === "Own account") && "text-muted-foreground")} />;
      },
      skeleton: (i) => <Bone w={90 - ((i * 9) % 30)} />,
    },
    {
      id: "change",
      label: "Change",
      cell: (e, { compact }) => <Changes entry={e} lines={compact ? 1 : 2} />,
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={150 - ((i * 23) % 60)} />
          {!compact && i % 3 !== 2 && <Bone w={110 - ((i * 11) % 40)} />}
        </span>
      ),
    },
    {
      id: "ip",
      label: "IP · Device",
      width: "18%",
      cell: (e, { compact }) =>
        compact ? (
          <Truncate text={`${ipText(e)} · ${deviceName(e.userAgent)}`} className="tabular-nums">
            {ipText(e)} <span className={SMALL}>· {deviceName(e.userAgent)}</span>
          </Truncate>
        ) : (
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={ipText(e)} className="tabular-nums" />
            <Truncate text={deviceName(e.userAgent)} className={SMALL} />
          </span>
        ),
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={110 - ((i * 7) % 20)} />
          {!compact && <Bone w={96 - ((i * 5) % 18)} h={8} />}
        </span>
      ),
    },
  ];
}
