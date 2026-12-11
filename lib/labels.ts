// Product labels (design/labels/api-contract.md, owner approved 2026-12-11): small
// coloured tags on products ("Best seller", "New"). A product can have many labels.
// API: /api/labels. Every path and field name is here.

import { api } from "./api";

/** The colours the server accepts (`gray` = the default). The frontend picks the shades. */
export const LABEL_COLOURS = ["gray", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"] as const;
export type LabelColour = (typeof LABEL_COLOURS)[number];
export const DEFAULT_LABEL_COLOUR: LabelColour = "gray";
/** Trimmed, 1–40 characters, unique without regard to case. */
export const LABEL_NAME_MAX = 40;

export type LabelItem = {
  id: string;
  name: string;
  colour: LabelColour;
  /** Off: it stays on the products that have it, but can't be added again. */
  active: boolean;
  /** Products that have it (on or off). */
  productCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
};
/** A label on a product (GET /products rows and /products/{id}), sorted by name. */
export type ProductLabel = { id: string; name: string; colour: LabelColour; active?: boolean };

const enc = encodeURIComponent;
export const LABEL_PATHS = {
  list: "/labels",
  item: (id: string) => `/labels/${enc(id)}`,
  active: (id: string) => `/labels/${enc(id)}/active`,
};

/** "green" → its name for people ("Green"). */
export const colourName = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);
/** An unknown colour from the server shows as gray. */
export const colourOf = (c: string | null | undefined): LabelColour => (LABEL_COLOURS.includes(c as LabelColour) ? (c as LabelColour) : DEFAULT_LABEL_COLOUR);

/** Sorted A→Z, like the server. */
export const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });

export const labelsApi = {
  /** Sorted by name. `active` left out = all. Needs labels.view or products.view. */
  list: (active?: boolean): Promise<LabelItem[]> => api<LabelItem[]>(active === undefined ? LABEL_PATHS.list : `${LABEL_PATHS.list}?active=${active}`),
  create: (body: { name: string; colour?: LabelColour }): Promise<LabelItem> => api<LabelItem>(LABEL_PATHS.list, { method: "POST", body }),
  /** Only what changes. */
  update: (id: string, body: { name?: string; colour?: LabelColour }): Promise<LabelItem> => api<LabelItem>(LABEL_PATHS.item(id), { method: "PATCH", body }),
  setActive: (id: string, active: boolean): Promise<LabelItem> => api<LabelItem>(LABEL_PATHS.active(id), { method: "PATCH", body: { active } }),
  /** Allowed when used: the server removes it from those products first. */
  remove: (id: string): Promise<{ removedFromProducts: number }> => api<{ removedFromProducts: number }>(LABEL_PATHS.item(id), { method: "DELETE" }),
};
