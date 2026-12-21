// Legal pages (design/legal-pages/api-contract.md, owner approved 2026-12-11): Privacy policy,
// Terms… for All brands or one brand. Save = live; Active off hides a page. API: /api/legal-pages.

import type { JSONContent } from "@tiptap/react";
import { api } from "./api";
import type { SlugCheck } from "./products";

export const LEGAL_TITLE_MAX = 120;
/** a-z, 0-9 and single hyphens, 1–80 (the product URL rules, shorter minimum). */
export const LEGAL_SLUG_MIN = 1;

type By = { id?: string; name?: string | null; displayName?: string | null } | null;
/** The brand a page is for (backend V32): its id, the publicId the websites use, its name. */
export type LegalBrand = { id: string; publicId?: string | null; name: string };

/** The page's type (owner, 2026-12-21): a fixed list. `kind` in the API; required when creating. */
export const LEGAL_KINDS = [
  { value: "TERMS", label: "Terms and conditions" },
  { value: "PRIVACY", label: "Privacy policy" },
  { value: "CANCELLATION", label: "Cancellation policy" },
  { value: "REFUND", label: "Refund policy" },
  { value: "COOKIES", label: "Cookie policy" },
  { value: "LEGAL_NOTICE", label: "Legal notice" },
  { value: "OTHER", label: "Other" },
] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number]["value"];
/** "Privacy policy"; "—" for an older page without a type. */
export const kindLabel = (k: LegalKind | null | undefined) => LEGAL_KINDS.find((x) => x.value === k)?.label ?? "—";

/** A row of GET /legal-pages. */
export type LegalRow = {
  id: string;
  title: string;
  slug: string;
  /** null = All brands. */
  brand: LegalBrand | null;
  /** null: an older page saved before types existed. */
  kind?: LegalKind | null;
  active: boolean;
  updatedAt?: string | null;
  updatedBy?: By;
};
/** GET /legal-pages/{id}. `html` is made by the server (read-only). An empty page's content may be {"type":"doc","content":[]}. */
export type LegalPage = {
  id: string;
  title: string;
  slug: string;
  /** null = All brands. */
  brand: LegalBrand | null;
  kind?: LegalKind | null;
  active: boolean;
  content: JSONContent | null;
  html?: string;
  updatedAt?: string | null;
  updatedBy?: By;
};
/** `kind`: required on create; left out on update = kept (backend 463251f). */
export type LegalBody = { kind?: LegalKind; title: string; slug: string; brandId: string | null; active: boolean; content: JSONContent };

const enc = encodeURIComponent;
export const LEGAL_PATHS = {
  list: "/legal-pages",
  item: (id: string) => `/legal-pages/${enc(id)}`,
  active: (id: string) => `/legal-pages/${enc(id)}/active`,
  slugAvailable: (slug: string, brandId: string | null, exceptId: string | null) =>
    `/legal-pages/slug-available?${new URLSearchParams({ slug, ...(brandId ? { brandId } : {}), ...(exceptId ? { exceptId } : {}) })}`,
};

export const legalApi = {
  list: (): Promise<LegalRow[]> => api<LegalRow[]>(LEGAL_PATHS.list),
  get: (id: string): Promise<LegalPage> => api<LegalPage>(LEGAL_PATHS.item(id)),
  save: (id: string | null, body: LegalBody): Promise<LegalPage> => api<LegalPage>(id ? LEGAL_PATHS.item(id) : LEGAL_PATHS.list, { method: id ? "PUT" : "POST", body }),
  /** The list switch (PATCH {active}, nothing else). */
  setActive: (id: string, active: boolean): Promise<LegalPage> => api<LegalPage>(LEGAL_PATHS.active(id), { method: "PATCH", body: { active } }),
  remove: async (id: string): Promise<void> => {
    await api(LEGAL_PATHS.item(id), { method: "DELETE" });
  },
  slugAvailable: (slug: string, brandId: string | null, exceptId: string | null): Promise<SlugCheck> => api<SlugCheck>(LEGAL_PATHS.slugAvailable(slug, brandId, exceptId)),
};

/** An empty document (one empty paragraph). */
export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
/** The brand as the select holds it (the backend takes its id or publicId; "" = All brands). */
export const brandKey = (b: LegalBrand | null | undefined) => (b ? b.publicId || b.id : "");
/** The name of who saved last. */
export const byName = (b: By | undefined) => b?.name ?? b?.displayName ?? null;
