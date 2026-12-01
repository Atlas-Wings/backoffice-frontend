import { IconArrowRight } from "@/components/app/icons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  actionLabel,
  actorName,
  categoryLabel,
  changes,
  deviceName,
  formatAt,
  ipText,
  type AuditEntry,
} from "@/lib/audit";

/** id -> name, for showing who a target user is. */
export type NameMap = Record<string, string>;

function targetName(entry: AuditEntry, names: NameMap): string {
  if (!entry.targetId) return "—";
  if (entry.actor?.id && entry.targetId === entry.actor.id) return "Own account";
  if (entry.targetType === "USER") {
    const fromValues = (v: Record<string, unknown> | null) =>
      (typeof v?.displayName === "string" && v.displayName) || (typeof v?.email === "string" && v.email) || null;
    // A cancelled invite has no user any more: its name is in the old value.
    return names[entry.targetId] ?? fromValues(entry.newValue) ?? fromValues(entry.oldValue) ?? "Removed user";
  }
  return `${entry.targetType ?? "Item"} ${entry.targetId.slice(0, 8)}`;
}

function Changes({ entry }: { entry: AuditEntry }) {
  const list = changes(entry);
  if (list.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="space-y-0.5">
      {list.map((change) => (
        <li key={change.label} className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground">{change.label}:</span>
          {change.from !== null && <span className="line-through decoration-muted-foreground/60">{change.from}</span>}
          {change.from !== null && change.to !== null && (
            <IconArrowRight aria-label="changed to" className="size-3.5 text-muted-foreground" />
          )}
          {change.to !== null && <span className="font-medium">{change.to}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Read-only list, newest first: a table on desktop, cards on phones. */
export function AuditList({ entries, names, compact = false }: { entries: AuditEntry[]; names: NameMap; compact?: boolean }) {
  return (
    <>
      {/* Phones (and the short list on a user's page): one card per action. */}
      <ul className={compact ? "space-y-(--aw-cell-py)" : "space-y-(--aw-cell-py) md:hidden"}>
        {entries.map((entry) => (
          <li key={entry.id} className="space-y-2 rounded-xl border p-[calc(var(--aw-row-py)-2px)] text-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium">{actionLabel(entry.action)}</p>
              <Badge variant="outline">{categoryLabel(entry.category)}</Badge>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">When</dt>
              <dd>
                <time dateTime={entry.at}>{formatAt(entry.at)}</time>
              </dd>
              <dt className="text-muted-foreground">Who</dt>
              <dd className="break-words">{actorName(entry)}</dd>
              <dt className="text-muted-foreground">Target</dt>
              <dd className="break-words">{targetName(entry, names)}</dd>
              {changes(entry).length > 0 && (
                <>
                  <dt className="text-muted-foreground">Change</dt>
                  <dd>
                    <Changes entry={entry} />
                  </dd>
                </>
              )}
              {!compact && (
                <>
                  <dt className="text-muted-foreground">IP</dt>
                  <dd className="break-all">{ipText(entry)}</dd>
                  <dt className="text-muted-foreground">Device</dt>
                  <dd>{deviceName(entry.userAgent)}</dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>

      {/* Desktop: a table. */}
      {!compact && (
        <div
          className={cn(
            // overflow-clip (not auto): it rounds the corners without making a scroll
            // box, so the sticky header cells stick to the page, under the top bar.
            "hidden overflow-clip rounded-xl border md:block",
            "[--aw-sticky-top:4rem] [:root:has([data-aw-style=lined])_&]:[--aw-sticky-top:52px]",
            "[--aw-sticky-head-bg:color-mix(in_oklab,var(--muted)_50%,var(--card))]"
          )}
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">When</th>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">Who</th>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">What</th>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">Target</th>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">Change</th>
                <th scope="col" className="px-3 py-[calc(var(--aw-cell-py)-4px)] font-medium">IP · Device</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="px-3 py-(--aw-cell-py) whitespace-nowrap">
                    <time dateTime={entry.at}>{formatAt(entry.at)}</time>
                  </td>
                  <td className="px-3 py-(--aw-cell-py)">{actorName(entry)}</td>
                  <td className="px-3 py-(--aw-cell-py)">
                    {actionLabel(entry.action)}
                    <span className="block text-xs text-muted-foreground">{categoryLabel(entry.category)}</span>
                  </td>
                  <td className="px-3 py-(--aw-cell-py)">{targetName(entry, names)}</td>
                  <td className="px-3 py-(--aw-cell-py)">
                    <Changes entry={entry} />
                  </td>
                  <td className="px-3 py-(--aw-cell-py)">
                    <span className="block">{ipText(entry)}</span>
                    <span className="block text-xs text-muted-foreground">{deviceName(entry.userAgent)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
