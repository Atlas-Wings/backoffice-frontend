"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { ApiError, api, errorMessage } from "@/lib/api";
import { CONFIG_PATHS, categoryMovePath, categoryParentPath, itemPath, type Category } from "@/lib/config";
import { formName, useBookingForms } from "@/lib/booking-forms";
import { effectiveForm, locate, subtreeIds, walk } from "./category-tree";
import { ActiveRow, ConfigSheet, FIELD, Field, Note, RadioRows, Section, SheetAlert } from "./sheet-kit";
import { sp } from "@/lib/px";
import { Textarea } from "@/components/app/textarea";

const NAME_MAX = 60;
const DESC_MAX = 200;
const TOP = "";
type ParentItem = { value: string; label: string; depth: number; disabled: boolean; off: boolean };

/**
 * New / Edit category (Categories v2.2, owner): one sheet for every level. The
 * Parent picker shows the whole tree ("Top level" = a main category, the
 * default). batch-9: a main category MUST pick a booking form; a sub-category picks its own or
 * "Same as main category" (null = it follows its parent). `parentId` (new): the parent already picked
 * (⋯ › Add inside). Editing can also move it (it goes last in its new list).
 */
export function CategorySheet({
  open,
  onOpenChange,
  category,
  parentId,
  at,
  roots,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: Category | null;
  parentId?: string;
  /** New, from the insert line: the place in the parent's list (0 = first). Left out = last. */
  at?: number;
  roots: Category[];
  onSaved: (text: string) => void;
}) {
  const edit = Boolean(category);
  const [parent, setParent] = useState<string>(category?.parentId ?? parentId ?? TOP);
  const forms = useBookingForms();
  // "" = no own form (a sub-category: same as its main category).
  const [form, setForm] = useState<string>(category ? (category.bookingFormKey ?? "") : (parentId ?? TOP) === TOP ? (forms[0]?.key ?? "booking") : "");
  const [formError, setFormError] = useState<string | null>(null);
  const [active, setActive] = useState(category?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [parentError, setParentError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // It can't go inside itself or inside one of its own children.
  const blocked = useMemo(() => (category ? subtreeIds(category) : new Set<string>()), [category]);
  const options = useMemo(() => {
    const list: { c: Category; depth: number }[] = [];
    walk(roots, (c, depth) => list.push({ c, depth }));
    return list;
  }, [roots]);
  // The picker's list: Top level, then the whole tree (it can't go inside itself or its own children).
  const parentItems = useMemo<ParentItem[]>(
    () => [
      { value: TOP, label: "Top level (main category)", depth: -1, disabled: false, off: false },
      ...options.map(({ c, depth }) => ({ value: c.id, label: c.name, depth, disabled: blocked.has(c.id), off: !c.active })),
    ],
    [options, blocked]
  );
  const top = parent === TOP;
  const parentInfo = parent ? locate(roots, parent) : null;
  // The form a "Same as main category" sub-category would use: the parent's effective form.
  const parentEff = parent ? effectiveForm(roots, parent).key : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const el = event.currentTarget;
    const data = new FormData(el);
    const name = String(data.get("name")).trim();
    const description = String(data.get("description")).trim();
    setError(null);
    if (name.length < 2) {
      setNameError(name ? "Use 2 characters or more." : "Enter a name.");
      (el.elements.namedItem("name") as HTMLInputElement).focus();
      return;
    }
    if (top && !form) {
      setFormError("Choose the booking form of this main category.");
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      // No displayOrder: the server puts a new one last and keeps the order on edit.
      const body = { name, description: description || null, bookingFormKey: form || null, active };
      if (category) {
        await api(itemPath("categories", category.id), { method: "PUT", body });
        // Moved: it goes last in its new list (backend).
        if ((category.parentId ?? TOP) !== parent) await api(categoryParentPath(category.id), { method: "PUT", body: { parentId: parent || null } });
      } else {
        const made = await api<Category>(CONFIG_PATHS.categories, { method: "POST", body: { ...body, parentId: parent || null } });
        // The insert line: it goes last, then to its place (only if the parent was not changed in the sheet).
        if (at !== undefined && made?.id && parent === (parentId ?? TOP)) await api(categoryMovePath(made.id), { method: "PUT", body: { parentId: parent || null, index: at } });
      }
      onSaved(category ? `${name} is saved.` : `${name} is created${parentInfo ? ` in ${parentInfo.c.name}` : ""}.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "category_name_taken") {
        setError("Could not save. Check the name below.");
        setNameError(parentInfo ? `${parentInfo.c.name} already has a category with this name.` : "A main category with this name already exists.");
        (el.elements.namedItem("name") as HTMLInputElement).focus();
      } else if (err instanceof ApiError && err.code === "invalid_parent") {
        setError("Could not save. Check the parent.");
        setParentError("It can't go inside itself or one of its own categories.");
      } else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const products = category?.productCount ?? 0;
  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      title={edit ? "Edit category" : parentInfo ? `New sub-category in ${parentInfo.c.name}` : "New category"}
      sub={
        category
          ? `${category.name} · ${products} ${products === 1 ? "product" : "products"}`
          : parentInfo
            ? `Inside ${parentInfo.c.name}${at !== undefined ? `, at place ${at + 1}` : ""}.`
            : "A group of products, like Transport."
      }
      pending={pending}
      submitLabel={edit ? "Save changes" : "Create category"}
      pendingLabel={edit ? "Saving…" : "Creating…"}
      onSubmit={onSubmit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Place">
        <Field
          id="cat-parent"
          label="Parent"
          help={top ? "Top level: a main category, with its own booking form." : `Inside ${parentInfo?.c.name ?? "its parent"}. Its booking form is below.`}
          error={parentError}
        >
          {/* A long list (the whole tree): a searchable select. The └ marker shows the level (no icons). */}
          <Combobox<ParentItem>
            items={parentItems}
            value={parentItems.find((p) => p.value === parent) ?? parentItems[0]}
            onValueChange={(item) => {
              setParent(item?.value ?? TOP);
              setParentError(null);
            }}
            itemToStringLabel={(item) => item.label}
            isItemEqualToValue={(a, b) => a.value === b.value}
            disabled={pending}
          >
            <ComboboxInput
              id="cat-parent"
              placeholder="Search categories"
              invalid={Boolean(parentError)}
              aria-describedby={parentError ? "cat-parent-error" : "cat-parent-help"}
            />
            <ComboboxContent>
              <ComboboxEmpty>No category matches.</ComboboxEmpty>
              <ComboboxList>
                {(item: ParentItem) => (
                  <ComboboxItem key={item.value || "__top"} value={item} disabled={item.disabled} style={{ paddingLeft: sp(8 + Math.max(0, item.depth) * 16) }}>
                    {item.depth > 0 && <span aria-hidden className="h-3.5 w-2 shrink-0 -translate-y-1 rounded-bl-[calc(var(--aw-px)*4)] border-b border-l border-muted-foreground/50" />}
                    <span className={item.depth === 0 ? "truncate font-medium" : "truncate"}>{item.label}</span>
                    {item.off && <span className="shrink-0 text-xs text-muted-foreground">· Off</span>}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </Field>
      </Section>
      <Section title="Details">
        <Field id="cat-name" label="Name" help={`Shown on the booking site. ${NAME_MAX} characters at most, not used twice in the same place.`} error={nameError}>
          <Input
            id="cat-name"
            name="name"
            defaultValue={category?.name}
            placeholder={top ? "e.g. Transport" : "e.g. Airport transfer"}
            maxLength={NAME_MAX}
            required
            autoFocus={!edit}
            autoComplete="off"
            readOnly={pending}
            aria-invalid={Boolean(nameError) || undefined}
            aria-describedby={nameError ? "cat-name-error" : "cat-name-help"}
            onChange={() => nameError && setNameError(null)}
            className={FIELD}
          />
        </Field>
        <Field id="cat-desc" label="Short line" help={`One line. ${DESC_MAX} characters at most.`}>
          <Textarea
            id="cat-desc"
            name="description"
            defaultValue={category?.description ?? ""}
            placeholder={top ? "e.g. Airport and city transfers, private car with driver." : "e.g. From or to Marrakech Menara Airport."}
            maxLength={DESC_MAX}
            rows={2}
            readOnly={pending}
            aria-describedby="cat-desc-help"
            className="block w-full resize-none rounded-(--radius-control) border bg-background px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </Field>
      </Section>
      <Section title="Booking form">
        <p className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
          {top ? "Which booking form this main category uses. What is inside it uses it too, unless it picks its own." : "Its own booking form, or the same as its main category."}
        </p>
        <RadioRows
          name="bookingForm"
          label="Booking form"
          value={form}
          options={[
            ...(top ? [] : [{ value: "", label: `Same as main category (${formName(parentEff, forms)})`, line: `Follows ${parentInfo?.c.name ?? "its parent"}, also when it changes.` }]),
            ...forms.map((f) => ({ value: f.key, label: f.active ? f.name : `${f.name} (off)`, line: f.description })),
          ]}
          onChange={(v) => {
            setForm(v);
            setFormError(null);
          }}
          disabled={pending}
        />
        {formError && <p className="text-xs text-destructive">{formError}</p>}
      </Section>
      <Section title="Status">
        <ActiveRow
          checked={active}
          onChange={setActive}
          disabled={pending}
          help="Off: hidden from the booking forms, with everything inside it. Its products stay."
        />
        {!edit && <Note>New categories go last in their list. Drag the rows to change the order.</Note>}
      </Section>
    </ConfigSheet>
  );
}
