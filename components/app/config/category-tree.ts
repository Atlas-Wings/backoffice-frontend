import type { Category } from "@/lib/config";

/** One visible row of the tree table: the item, its level (0 = main category) and its top-level parent. */
export type TreeRow = { c: Category; depth: number; top: Category; parent: Category | null; hasKids: boolean };

export const byOrder = (list: Category[]) => [...list].sort((a, b) => a.displayOrder - b.displayOrder);
export const kidsOf = (c: Category) => byOrder(c.children ?? []);
export const isVisible = (c: Category) => c.visible ?? c.active;

/** Every item of the tree, with its parent, in display order. */
export function walk(roots: Category[], visit: (c: Category, depth: number, parent: Category | null, top: Category) => void) {
  const go = (c: Category, depth: number, parent: Category | null, top: Category) => {
    visit(c, depth, parent, top);
    for (const k of kidsOf(c)) go(k, depth + 1, c, top);
  };
  for (const r of roots) go(r, 0, null, r);
}

/** The rows to show: closed branches hide what is inside them (unless `openAll`, e.g. while searching). */
export function flatten(roots: Category[], closed: ReadonlySet<string>, openAll: boolean): TreeRow[] {
  const out: TreeRow[] = [];
  const go = (c: Category, depth: number, parent: Category | null, top: Category) => {
    const kids = kidsOf(c);
    out.push({ c, depth, top, parent, hasKids: kids.length > 0 });
    if (openAll || !closed.has(c.id)) for (const k of kids) go(k, depth + 1, c, top);
  };
  for (const r of roots) go(r, 0, null, r);
  return out;
}

/** The ids of an item and everything inside it (it can't move into those). */
export function subtreeIds(c: Category): Set<string> {
  const ids = new Set<string>();
  const go = (n: Category) => {
    ids.add(n.id);
    (n.children ?? []).forEach(go);
  };
  go(c);
  return ids;
}
export const countInside = (c: Category) => subtreeIds(c).size - 1;

/** Find an item, its parent and its top-level category. */
export function locate(roots: Category[], id: string): { c: Category; parent: Category | null; top: Category; depth: number } | null {
  let hit: { c: Category; parent: Category | null; top: Category; depth: number } | null = null;
  walk(roots, (c, depth, parent, top) => {
    if (c.id === id) hit = { c, parent, top, depth };
  });
  return hit;
}

/** Search text of an item and everything inside it. */
export const searchText = (c: Category): string => [c.name, c.description ?? "", ...(c.children ?? []).map(searchText)].join(" ");

/**
 * batch-9: the form a category really uses = its own key, else its parent's (up to the main category).
 * `inherited` = it has no own key (a sub-category "Same as main category").
 */
export function effectiveForm(roots: Category[], id: string): { key: string | null; inherited: boolean } {
  const path: Category[] = [];
  const go = (list: Category[]): boolean => {
    for (const c of list) {
      path.push(c);
      if (c.id === id || go(c.children ?? [])) return true;
      path.pop();
    }
    return false;
  };
  if (!go(roots)) return { key: null, inherited: false };
  const self = path[path.length - 1];
  if (self.bookingFormKey) return { key: self.bookingFormKey, inherited: false };
  // The server's answer when it has one (V50), else the nearest category above with a form.
  if (self.effectiveBookingFormKey) return { key: self.effectiveBookingFormKey, inherited: path.length > 1 };
  for (let i = path.length - 2; i >= 0; i--) if (path[i].bookingFormKey) return { key: path[i].bookingFormKey ?? null, inherited: true };
  return { key: self.effectiveBookingFormKey ?? null, inherited: path.length > 1 };
}
