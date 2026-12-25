"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { movedColumns, moveTo } from "./order";
import { GripDots, Kbd } from "./parts";
import { ToolbarPopover } from "./popover";
import { IconColumns, IconDown, IconLock, IconRefresh, IconUp } from "./dt-icons";

type Col = { id: string; label: string };

/**
 * Columns menu: show/hide + order (drag the grip, ↑ ↓ buttons, or Alt + ↑/↓).
 * Pinned columns are listed greyed and cannot move or hide. "Reset order"
 * puts the default order back; it does not change hidden columns.
 */
export function ColumnsMenu({
  columns,
  pinned,
  order,
  hidden,
  defaultOrder,
  onOrder,
  onHidden,
  onReset,
}: {
  columns: Col[];
  pinned: string[];
  order: string[];
  hidden: string[];
  defaultOrder: string[];
  onOrder: (order: string[]) => void;
  onHidden: (hidden: string[]) => void;
  /** "Reset order": clears this table's saved settings. */
  onReset: () => void;
}) {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const listRef = useRef<HTMLUListElement>(null);
  const boxes = useRef(new Map<string, HTMLInputElement>());
  const focusAfterMove = useRef<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const visibleCount = order.filter((id) => !hidden.includes(id)).length;
  const moved = movedColumns(order, defaultOrder);

  // Moving a row re-orders the DOM, which drops focus: put it back.
  useLayoutEffect(() => {
    if (!focusAfterMove.current) return;
    boxes.current.get(focusAfterMove.current)?.focus();
    focusAfterMove.current = null;
  }, [order]);

  const move = (id: string, delta: number) => {
    const index = order.indexOf(id) + delta;
    if (index < 0 || index >= order.length) return;
    onOrder(moveTo(order, order, id, index));
    focusAfterMove.current = id;
  };

  const onRowKey = (id: string) => (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    move(id, event.key === "ArrowUp" ? -1 : 1);
  };

  // Drag a row by its grip: it takes the place of the row under the pointer.
  const onGripDown = (id: string) => (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(id);
  };
  const onGripMove = (id: string) => (event: PointerEvent<HTMLSpanElement>) => {
    if (dragging !== id || !listRef.current) return;
    const rows = [...listRef.current.querySelectorAll<HTMLElement>("[data-menu-col]")];
    const index = rows.filter((row) => {
      const r = row.getBoundingClientRect();
      return row.dataset.menuCol !== id && r.top + r.height / 2 < event.clientY;
    }).length;
    if (order.indexOf(id) !== index) onOrder(moveTo(order, order, id, index));
  };
  const onGripUp = () => setDragging(null);

  return (
    <ToolbarPopover
      label="Columns"
      align="end"
      className="w-[calc(var(--aw-px)*264)]"
      trigger={
        <Button variant="outline" size="sm" className="data-popup-open:bg-muted">
          <IconColumns />
          Columns
        </Button>
      }
    >
      <p className="px-2 pt-1 pb-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">Show and order columns</p>
      <ul ref={listRef} className="space-y-px">
        {pinned.map((label) => (
          <li key={label} className="flex h-8 items-center gap-2.5 rounded-md px-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">
            <IconLock className="size-3.5 opacity-70" />
            <input type="checkbox" checked disabled aria-label={`${label} (pinned)`} className="size-3.5 accent-primary opacity-50" />
            {label}
            <span className="ml-auto rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))]">Pinned</span>
          </li>
        ))}
        {order.map((id, index) => {
          const col = byId.get(id);
          if (!col) return null;
          const shown = !hidden.includes(id);
          return (
            <li
              key={id}
              data-menu-col={id}
              onKeyDown={onRowKey(id)}
              className={cn(
                "group/row flex h-8 items-center gap-2.5 rounded-md px-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] hover:bg-muted focus-within:bg-muted",
                dragging === id && "bg-primary-soft"
              )}
            >
              <span
                aria-hidden
                onPointerDown={onGripDown(id)}
                onPointerDownCapture={() => window.getSelection()?.removeAllRanges()}
                onDragStart={(e) => e.preventDefault()}
                onPointerMove={onGripMove(id)}
                onPointerUp={onGripUp}
                onPointerCancel={onGripUp}
                className="grid h-6 w-3 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
              >
                <GripDots />
              </span>
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                <input
                  ref={(el) => {
                    if (el) boxes.current.set(id, el);
                    else boxes.current.delete(id);
                  }}
                  type="checkbox"
                  checked={shown}
                  disabled={shown && visibleCount <= 1}
                  onChange={() => onHidden(shown ? [...hidden, id] : hidden.filter((h) => h !== id))}
                  aria-describedby="dt-cols-keys"
                  className="size-3.5 accent-primary"
                />
                <span className="truncate" title={col.label}>{col.label}</span>
                {moved.has(id) && <span className="text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-semibold text-primary">moved</span>}
              </label>
              <span className="flex opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100">
                <Tip label="Move up">
                  <button
                    type="button"
                    aria-label={`Move ${col.label} up`}
                    disabled={index === 0}
                    onClick={() => move(id, -1)}
                    className="grid size-6 place-items-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 [&_svg]:size-3.5"
                  >
                    <IconUp />
                  </button>
                </Tip>
                <Tip label="Move down">
                  <button
                    type="button"
                    aria-label={`Move ${col.label} down`}
                    disabled={index === order.length - 1}
                    onClick={() => move(id, 1)}
                    className="grid size-6 place-items-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 [&_svg]:size-3.5"
                  >
                    <IconDown />
                  </button>
                </Tip>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-1.5 flex items-center justify-between border-t px-0.5 pt-1.5">
        <Button variant="ghost" size="sm" onClick={onReset} disabled={order.every((id, i) => id === defaultOrder[i])}>
          <IconRefresh />
          Reset order
        </Button>
        <span id="dt-cols-keys" className="flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">
          <Kbd>Alt</Kbd>+<Kbd>↑</Kbd>
          <Kbd>↓</Kbd> moves
        </span>
      </div>
    </ToolbarPopover>
  );
}
