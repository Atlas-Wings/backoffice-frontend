// Pure helpers for column order (no React): easy to read and to test.

/** Keep only known ids, drop repeats, add new columns at their default place. */
export function normalizeOrder(saved: readonly string[] | undefined, defaults: readonly string[]): string[] {
  const known = new Set(defaults);
  const out: string[] = [];
  for (const id of saved ?? []) if (known.has(id) && !out.includes(id)) out.push(id);
  defaults.forEach((id, index) => {
    if (out.includes(id)) return;
    // A column added in a later version: put it after its default left neighbour.
    const before = defaults.slice(0, index).reverse().find((d) => out.includes(d));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  });
  return out;
}

export function normalizeHidden(saved: readonly string[] | undefined, defaults: readonly string[]): string[] {
  const known = new Set(defaults);
  return [...new Set((saved ?? []).filter((id) => known.has(id)))];
}

export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * Move `id` so it lands at `index` among the visible columns (`visible` is the
 * visible order WITHOUT hidden ones). Hidden columns keep their place relative
 * to their neighbours in the full order.
 */
export function moveTo(order: readonly string[], visible: readonly string[], id: string, index: number): string[] {
  const others = visible.filter((v) => v !== id);
  const clamped = Math.max(0, Math.min(index, others.length));
  const rest = order.filter((v) => v !== id);
  if (clamped === 0) {
    const first = others[0];
    const at = first ? rest.indexOf(first) : rest.length;
    rest.splice(at, 0, id);
  } else {
    rest.splice(rest.indexOf(others[clamped - 1]) + 1, 0, id);
  }
  return rest;
}

/**
 * The columns the user really moved: those outside the longest run that is
 * still in default order. Move one column and only that one is "moved".
 */
export function movedColumns(order: readonly string[], defaults: readonly string[]): Set<string> {
  const idx = order.map((id) => defaults.indexOf(id));
  // Longest increasing subsequence (n is tiny: O(n²) is fine).
  const len = idx.map(() => 1);
  const prev = idx.map(() => -1);
  for (let i = 0; i < idx.length; i++)
    for (let j = 0; j < i; j++)
      if (idx[j] < idx[i] && len[j] + 1 > len[i]) {
        len[i] = len[j] + 1;
        prev[i] = j;
      }
  let end = len.indexOf(Math.max(0, ...len));
  const keep = new Set<string>();
  while (end >= 0) {
    keep.add(order[end]);
    end = prev[end];
  }
  return new Set(order.filter((id) => !keep.has(id)));
}
