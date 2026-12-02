import type { ReactNode } from "react";

export type Density = "comfortable" | "compact";

/** What a cell gets besides its row. */
export type CellContext = { compact: boolean };

/**
 * One column of the standard table (design/tables/SPEC.md).
 * Columns can be moved and hidden by the user unless `pinned`.
 */
export type DataTableColumn<T> = {
  /** Stable id: saved in the user's table settings. Never rename it. */
  id: string;
  /** Header text, also used in the Columns menu and screen reader messages. */
  label: string;
  /** CSS width for <col> ("15%", "172px"). Leave empty for the column that takes the rest. */
  width?: string;
  /** The sorted column: shows the arrow and sets aria-sort. */
  sort?: "ascending" | "descending";
  /** Header click sorts (the page passes `onSort` to the table). */
  sortable?: boolean;
  /** The body cell. Keep it to the fixed row height: long text ends with "…". */
  cell: (row: T, ctx: CellContext) => ReactNode;
  /** The loading bone for row `index` (same height as a real cell). */
  skeleton?: (index: number, ctx: CellContext) => ReactNode;
};

/** Saved per user per table: GET / PUT /api/me/table-prefs/{tableId}. */
export type TablePrefs = { order: string[]; hidden: string[]; version: 1 };
