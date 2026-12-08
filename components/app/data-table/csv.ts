import type { DataTableColumn } from "./types";

/**
 * CSV download for the standard table. Columns come from each column's `csv`
 * (all of them, hidden ones too, in the table's own order). UTF-8 with a BOM, so
 * Excel opens accents and Arabic names right; CRLF line ends; every value quoted
 * when it holds a comma, quote or line break.
 */
type CsvColumn<T> = { label: string; value: (row: T) => string };

const cell = (v: string) => {
  // A value Excel would run as a formula (=, +, -, @) gets a leading quote mark (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(v) && !/^[+-]?[\d.,\s€]+$/.test(v) ? `'${v}` : v;
  return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function tableCsv<T>(columns: DataTableColumn<T>[], rows: T[], first: CsvColumn<T>[] = []): string {
  const cols = [...first, ...columns.flatMap((c) => c.csv ?? [])];
  const lines = [cols.map((c) => cell(c.label)).join(","), ...rows.map((r) => cols.map((c) => cell(c.value(r) ?? "")).join(","))];
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Saves the text as a file (e.g. "bookings-2026-12-08.csv"). */
export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
