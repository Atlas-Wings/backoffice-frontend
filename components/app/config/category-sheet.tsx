"use client";

import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { BOOKING_FORMS, CONFIG_PATHS, itemPath, type Category } from "@/lib/config";
import { IconCategory } from "./kit";
import { ActiveRow, ConfigSheet, FIELD, Field, RadioRows, Section, SheetAlert } from "./sheet-kit";

const NAME_MAX = 40;
const DESC_MAX = 120;

/** New / Edit category (SPEC §4). `category` null = new. The order is set only by dragging in the table: a new one goes to the end. */
export function CategorySheet({
  open,
  onOpenChange,
  category,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: Category | null;
  onSaved: (text: string) => void;
}) {
  const edit = Boolean(category);
  const [form, setForm] = useState<string>(category ? (category.bookingFormKey ?? "") : "transfer");
  const [active, setActive] = useState(category?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    setPending(true);
    try {
      // No displayOrder: the server puts a new one last and keeps the order on edit.
      const body = { name, description: description || null, bookingFormKey: form || null, active };
      if (category) await api(itemPath("categories", category.id), { method: "PUT", body });
      else await api(CONFIG_PATHS.categories, { method: "POST", body });
      onSaved(category ? `${name} is saved.` : `${name} is created.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "category_name_taken")) {
        setError("Could not save. Check the name below.");
        setNameError("A category with this name already exists.");
        (el.elements.namedItem("name") as HTMLInputElement).focus();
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
      icon={<IconCategory />}
      title={edit ? "Edit category" : "New category"}
      sub={category ? `${category.name} · ${products} ${products === 1 ? "product" : "products"}` : "A group of products, like Transport."}
      pending={pending}
      submitLabel={edit ? "Save changes" : "Create category"}
      pendingLabel={edit ? "Saving…" : "Creating…"}
      onSubmit={onSubmit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        <Field id="cat-name" label="Name" help="Shown in the back office and on the booking site." error={nameError}>
          <Input
            id="cat-name"
            name="name"
            defaultValue={category?.name}
            placeholder="e.g. Transport"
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
        <Field id="cat-desc" label="Short description" help={`One line. ${DESC_MAX} characters at most.`}>
          <textarea
            id="cat-desc"
            name="description"
            defaultValue={category?.description ?? ""}
            placeholder="e.g. Airport and city transfers, private car with driver."
            maxLength={DESC_MAX}
            rows={2}
            readOnly={pending}
            aria-describedby="cat-desc-help"
            className="block w-full resize-none rounded-(--radius-control) border bg-background px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </Field>
      </Section>
      <Section
        title="Booking form"
        note={<span className="shrink-0 rounded-full bg-amber-500/12 px-2 py-0.5 text-[length:calc(10.5px*var(--aw-text-scale))] font-semibold text-amber-700 dark:text-amber-400">To confirm</span>}
      >
        <p className="text-[length:calc(12px*var(--aw-text-scale))] text-muted-foreground">Which form on book.atlaswings.ma this category uses.</p>
        <RadioRows name="bookingForm" label="Booking form" value={form} options={[...BOOKING_FORMS]} onChange={setForm} disabled={pending} />
      </Section>
      <Section title="Status">
        <ActiveRow checked={active} onChange={setActive} disabled={pending} help="Inactive: hidden from the booking forms, and it can't get new products." />
      </Section>
    </ConfigSheet>
  );
}
