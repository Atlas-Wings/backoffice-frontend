// Product labels (design/labels/api-contract.md, owner approved 2026-12-11): small
// coloured tags on products ("Best seller", "New"). A product can have many labels.
// API: /api/labels. Every path and field name is here.

import { api } from "./api";

/** The colours the server accepts (`gray` = the default). The frontend picks the shades. */
export const LABEL_COLOURS = ["gray", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"] as const;
export type LabelColour = (typeof LABEL_COLOURS)[number];
export const DEFAULT_LABEL_COLOUR: LabelColour = "gray";
/** batch-5 §3: a named colour, or a custom hex "#rrggbb" (lower case). */
export type TagColour = LabelColour | `#${string}`;
const HEX6 = /^#[0-9a-f]{6}$/;
export const isHexColour = (c: string | null | undefined): c is `#${string}` => typeof c === "string" && HEX6.test(c);
/** Trimmed, 1–40 characters, unique without regard to case. */
export const LABEL_NAME_MAX = 40;

export type LabelItem = {
  id: string;
  name: string;
  colour: TagColour;
  /** Off: it stays on the products that have it, but can't be added again. */
  active: boolean;
  /** Products that have it (on or off). */
  productCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
};
/** A label on a product (GET /products rows and /products/{id}), sorted by name. */
export type ProductLabel = { id: string; name: string; colour: TagColour; active?: boolean };

const enc = encodeURIComponent;
export const LABEL_PATHS = {
  list: "/labels",
  item: (id: string) => `/labels/${enc(id)}`,
  active: (id: string) => `/labels/${enc(id)}/active`,
};

/** "green" → its name for people ("Green"); a custom colour shows its hex ("#1e90ff"). */
export const colourName = (c: string) => (isHexColour(c) ? c : c.charAt(0).toUpperCase() + c.slice(1));
/** A named or custom colour as it is; an unknown one shows as gray. */
export const colourOf = (c: string | null | undefined): TagColour => (isHexColour(c) ? c : LABEL_COLOURS.includes(c as LabelColour) ? (c as LabelColour) : DEFAULT_LABEL_COLOUR);

/** Sorted A→Z, like the server. */
export const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });

// ---------------- labels and destinations (batch-5 §4: the same UI, two lists) ----------------

export type TagKind = "labels" | "destinations";
/** What differs between the two lists (copy, API path, limits, permission keys). */
export const TAG_KINDS: Record<TagKind, { one: string; many: string; One: string; Many: string; path: string; nameMax: number; taken: string; example: string; perm: string; description: string }> = {
  labels: {
    one: "label",
    many: "labels",
    One: "Label",
    Many: "Labels",
    path: "/labels",
    nameMax: LABEL_NAME_MAX,
    taken: "label_name_taken",
    example: "Best seller",
    perm: "labels",
    description: "Small coloured tags on products, like Best seller or New. A product can have many.",
  },
  destinations: {
    one: "destination",
    many: "destinations",
    One: "Destination",
    Many: "Destinations",
    path: "/destinations",
    nameMax: 60,
    taken: "destination_name_taken",
    example: "Ourika valley",
    perm: "destinations",
    description: "Where the products go, like Ourika valley or Agafay. A product can have many.",
  },
};

function tagsApi(kind: TagKind) {
  const base = TAG_KINDS[kind].path;
  const item = (id: string) => `${base}/${enc(id)}`;
  // Labels: PATCH (only what changes) and PATCH …/active. Destinations (contract): PUT …/{id}.
  const update = (id: string, body: { name?: string; colour?: TagColour; active?: boolean }): Promise<LabelItem> =>
    api<LabelItem>(item(id), { method: kind === "labels" ? "PATCH" : "PUT", body });
  return {
    /** Sorted by name. `active` left out = all. */
    list: (active?: boolean): Promise<LabelItem[]> => api<LabelItem[]>(active === undefined ? base : `${base}?active=${active}`),
    create: (body: { name: string; colour?: TagColour }): Promise<LabelItem> => api<LabelItem>(base, { method: "POST", body }),
    update,
    setActive: (id: string, active: boolean): Promise<LabelItem> => (kind === "labels" ? api<LabelItem>(`${item(id)}/active`, { method: "PATCH", body: { active } }) : update(id, { active })),
    /** Allowed when used: the server removes it from those products first. */
    remove: (id: string): Promise<{ removedFromProducts: number }> => api<{ removedFromProducts: number }>(item(id), { method: "DELETE" }),
  };
}
export type TagsApi = ReturnType<typeof tagsApi>;
export const labelsApi = tagsApi("labels");
export const destinationsApi = tagsApi("destinations");
export const tagApi = (kind: TagKind) => (kind === "labels" ? labelsApi : destinationsApi);
