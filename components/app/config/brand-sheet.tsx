"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { CONFIG_PATHS, itemPath, LOGO_MAX_BYTES, LOGO_PREVIEW_FIELD, LOGO_PREVIEW_PATH, LOGO_TYPES, logoPath, siteOf, type Brand, type LogoPreview } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { IconCopyB, IconGalleryAdd, IconGlobal, IconInfoB, IconLockB, IconOn, IconUpload } from "./kit";
import { ActiveRow, ConfigSheet, FIELD, Field, HELP, Note, Prefixed, PREFIXED_INPUT, Section, SheetAlert } from "./sheet-kit";

/** "https://www.Site.com/page" → "www.site.com" (domain only). */
export function cleanDomain(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "");
}

/** PUT …/logo, multipart "file" (the JSON helper can't send files). Same CSRF header as lib/api. */
async function uploadLogo(id: string, file: File): Promise<void> {
  const token = () => document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.slice(11);
  if (!token()) await fetch("/api/auth/csrf", { credentials: "same-origin" }).catch(() => undefined);
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`/api${logoPath(id)}`, {
    method: "PUT",
    body,
    credentials: "same-origin",
    headers: { Accept: "application/json", "X-XSRF-TOKEN": decodeURIComponent(token() ?? "") },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new ApiError(res.status, data?.error ?? "unknown_error", data?.message ?? "Could not upload the logo.");
  }
}
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/** A picked logo, read in the browser: shown at once, sent with Save. */
type Logo = { kind: "same" } | { kind: "removed" } | { kind: "new"; file: File; dataUrl: string } | { kind: "found"; preview: LogoPreview; site: string };
/** Looking for the logo on the website (on blur of the Website field). */
type Finder = { state: "idle" } | { state: "looking"; site: string } | { state: "none"; site: string };

/** New / Edit brand (SPEC §5): name, website (domain only), logo, Brand ID, status. */
export function BrandSheet({
  open,
  onOpenChange,
  brand,
  onSaved,
  say,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brand: Brand | null;
  onSaved: (text: string) => void;
  say: (text: string) => void;
}) {
  const edit = Boolean(brand);
  const [active, setActive] = useState(brand?.active ?? true);
  const [logo, setLogo] = useState<Logo>({ kind: "same" });
  const [logoError, setLogoError] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(brand?.name ?? "");
  const file = useRef<HTMLInputElement>(null);
  const [finder, setFinder] = useState<Finder>({ state: "idle" });
  // "Use another image": shows the upload zone under a found logo.
  const [another, setAnother] = useState(false);
  const lookedUp = useRef(brand ? siteOf(brand) : "");

  /** Website filled (blur): look for its logo, unless the person already picked a file. */
  const findLogo = async (site: string) => {
    if (!DOMAIN.test(site) || site === lookedUp.current || logo.kind === "new") return;
    lookedUp.current = site;
    setFinder({ state: "looking", site });
    try {
      const preview = await api<LogoPreview>(LOGO_PREVIEW_PATH, { method: "POST", body: { websiteUrl: `https://${site}` } });
      if (lookedUp.current !== site) return;
      setLogo((l) => (l.kind === "new" ? l : { kind: "found", preview, site }));
      setAnother(false);
      setFinder({ state: "idle" });
    } catch {
      // logo_not_found, or the site did not answer: the upload zone, with a line saying so.
      if (lookedUp.current !== site) return;
      setLogo((l) => (l.kind === "found" ? { kind: brand?.logoUrl ? "same" : "removed" } : l));
      setFinder({ state: "none", site });
    }
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!LOGO_TYPES.includes(f.type)) return setLogoError("Use a PNG, WebP or SVG file.");
    if (f.size > LOGO_MAX_BYTES) return setLogoError("The file is over 512 KB. Use a smaller one.");
    setLogoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setLogo({ kind: "new", file: f, dataUrl: String(reader.result) });
      setFinder({ state: "idle" });
    };
    reader.onerror = () => setLogoError("Could not read this file. Try another one.");
    reader.readAsDataURL(f);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDropping(false);
    if (!pending) pick(e.dataTransfer.files[0]);
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const el = event.currentTarget;
    const data = new FormData(el);
    const cleanName = String(data.get("name")).trim();
    const website = cleanDomain(String(data.get("website")));
    setError(null);
    if (cleanName.length < 2) {
      setNameError(cleanName ? "Use 2 characters or more." : "Enter a name.");
      (el.elements.namedItem("name") as HTMLInputElement).focus();
      return;
    }
    if (!DOMAIN.test(website)) {
      setSiteError("Enter a domain only, like riad-shuttle.com.");
      (el.elements.namedItem("website") as HTMLInputElement).focus();
      return;
    }
    setPending(true);
    try {
      const body = { name: cleanName, websiteUrl: `https://${website}`, active, ...(logo.kind === "found" ? { [LOGO_PREVIEW_FIELD]: logo.preview.token } : {}) };
      const saved = brand
        ? await api<Brand>(itemPath("brands", brand.id), { method: "PUT", body })
        : await api<Brand>(CONFIG_PATHS.brands, { method: "POST", body });
      // The logo is its own call, after the brand exists.
      try {
        if (logo.kind === "new") await uploadLogo(saved.id, logo.file);
        else if (logo.kind === "removed" && brand?.logoUrl) await api(logoPath(saved.id), { method: "DELETE" });
      } catch (err) {
        onSaved(`${cleanName} is saved, but the logo is not: ${errorMessage(err)}`);
        onOpenChange(false);
        return;
      }
      onSaved(brand ? `${cleanName} is saved.` : `${cleanName} is added. Its Brand ID is ready to copy.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "website_taken")) {
        setError("Could not save. Check the website below.");
        setSiteError("Another brand already uses this website.");
        (el.elements.namedItem("website") as HTMLInputElement).focus();
      } else if (err instanceof ApiError && err.code === "invalid_website") {
        setError("Could not save. Check the website below.");
        setSiteError("Enter a domain only, like riad-shuttle.com.");
      } else if (err instanceof ApiError && err.code === "logo_token_invalid") {
        // The found logo is kept 15 minutes on the server: look it up again.
        setError("The logo from the website has expired. We are looking for it again; then save.");
        setLogo({ kind: brand?.logoUrl ? "same" : "removed" });
        lookedUp.current = "";
        void findLogo(website);
      } else if (err instanceof ApiError && err.code === "brand_name_taken") {
        setError("Could not save. Check the name below.");
        setNameError("A brand with this name already exists.");
      } else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const shown = logo.kind === "new" ? logo.dataUrl : logo.kind === "found" ? logo.preview.dataUrl : logo.kind === "removed" ? null : (brand?.logoUrl ?? null);
  const hasLogo = Boolean(shown);
  const fileName = logo.kind === "new" ? logo.file.name : brand?.logoUrl ? "Current logo" : null;

  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={<IconGlobal />}
      title={edit ? "Edit brand" : "New brand"}
      sub={brand ? brand.name : "One of your websites."}
      pending={pending}
      submitLabel={edit ? "Save changes" : "Add brand"}
      pendingLabel={edit ? "Saving…" : "Adding…"}
      onSubmit={onSubmit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        <Field id="br-name" label="Name" help="Shown in lists, filters and reports." error={nameError}>
          <Input
            id="br-name"
            name="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="e.g. Riad Shuttle"
            maxLength={60}
            autoFocus={!edit}
            autoComplete="off"
            readOnly={pending}
            aria-invalid={Boolean(nameError) || undefined}
            aria-describedby={nameError ? "br-name-error" : "br-name-help"}
            className={FIELD}
          />
        </Field>
        <Field id="br-site" label="Website address" help="The address of the website. No page, just the domain." error={siteError}>
          <Prefixed prefix="https://" invalid={Boolean(siteError)}>
            <input
              id="br-site"
              name="website"
              defaultValue={brand ? siteOf(brand) : undefined}
              placeholder="e.g. riad-shuttle.com"
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={253}
              readOnly={pending}
              aria-invalid={Boolean(siteError) || undefined}
              aria-describedby={siteError ? "br-site-error" : "br-site-help"}
              onChange={() => siteError && setSiteError(null)}
              onBlur={(e) => {
                e.currentTarget.value = cleanDomain(e.currentTarget.value);
                void findLogo(e.currentTarget.value);
              }}
              className={PREFIXED_INPUT}
            />
          </Prefixed>
        </Field>
      </Section>

      <Section title="Logo">
        {finder.state === "looking" ? (
          <div role="status" className="flex items-center gap-3.5 rounded-[calc(var(--radius)*1.1)] border p-3.5">
            <span className="grid size-[52px] shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] bg-muted">
              <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-muted-foreground motion-reduce:animate-none" />
            </span>
            <div className="min-w-0">
              <p className="text-[length:calc(12.5px*var(--aw-text-scale))] font-medium">Looking for the logo on your website…</p>
              <p className={cn(HELP, "truncate")}>{finder.site}</p>
            </div>
          </div>
        ) : (
          <>
            {logo.kind === "found" && (
              <div className="flex items-center gap-3.5 rounded-[calc(var(--radius)*1.1)] border p-3.5">
                <BrandLogo brand={{ id: brand?.id ?? name, name: name || "?", logoUrl: null }} src={logo.preview.dataUrl} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[length:calc(12.5px*var(--aw-text-scale))] font-medium">
                    <IconOn className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    Found on your website
                  </p>
                  <p className={cn(HELP, "truncate")}>{logo.preview.sourceUrl ? logo.preview.sourceUrl.replace(/^https?:\/\//, "") : logo.site}</p>
                  {!another && (
                    <button
                      type="button"
                      onClick={() => setAnother(true)}
                      disabled={pending}
                      className="mt-1 rounded-sm text-[length:calc(12px*var(--aw-text-scale))] font-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Use another image
                    </button>
                  )}
                </div>
              </div>
            )}
            {finder.state === "none" && logo.kind !== "new" && (
              <p className="flex items-center gap-1.5 text-[length:calc(12.5px*var(--aw-text-scale))] font-medium">
                <IconInfoB className="size-3.5 text-muted-foreground" />
                We could not find a logo. Upload one.
              </p>
            )}
            {(logo.kind !== "found" || another) && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={onDrop}
            className={cn(
              "flex items-center gap-3.5 rounded-[calc(var(--radius)*1.1)] border border-dashed p-3.5",
              dropping && "border-primary bg-primary-soft",
              logoError && "border-destructive"
            )}
          >
            {hasLogo && logo.kind !== "found" ? (
              <BrandLogo brand={{ id: brand?.id ?? name, name: name || "?", logoUrl: null }} src={shown} size={52} />
            ) : (
              <span className="grid size-[52px] shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] bg-muted text-muted-foreground">
                <IconGalleryAdd className="size-[22px]" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[length:calc(12.5px*var(--aw-text-scale))] font-medium">{hasLogo && logo.kind !== "found" ? fileName || "Logo" : "Drop an image here, or choose a file"}</p>
              <p className={HELP}>PNG, WebP or SVG, square, 512 KB at most.</p>
              <div className="mt-2 flex gap-1.5">
                <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => file.current?.click()}>
                  <IconUpload />
                  {hasLogo && logo.kind !== "found" ? "Replace" : "Choose a file"}
                </Button>
                {hasLogo && logo.kind !== "found" && (
                  <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setLogo({ kind: "removed" })}>
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <input
              ref={file}
              type="file"
              accept=".png,.webp,.svg,image/png,image/webp,image/svg+xml"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
            )}
          </>
        )}
        {logoError && (
          <p role="alert" className="text-xs text-destructive">
            {logoError}
          </p>
        )}
      </Section>

      <Section title="Brand ID">
        {brand ? (
          <div className="flex h-[38px] items-center gap-2 rounded-(--radius-control) border bg-muted/50 pr-1.5 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-[length:calc(13px*var(--aw-text-scale))]">{brand.publicId}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void navigator.clipboard.writeText(brand.publicId).then(
                  () => say(`Copied ${brand.publicId}.`),
                  () => say("Could not copy. Select the text and copy it.")
                )
              }
            >
              <IconCopyB />
              Copy
            </Button>
          </div>
        ) : (
          <div className="flex h-[38px] items-center gap-2 rounded-(--radius-control) border border-dashed px-3 text-[length:calc(12.5px*var(--aw-text-scale))] text-muted-foreground">
            <IconLockB className="size-3.5" />
            Made when you save. You can copy it then.
          </div>
        )}
        <Note>The website sends this ID with every request, so we know which brand it came from. It never changes.</Note>
      </Section>

      <Section title="Status">
        <ActiveRow checked={active} onChange={setActive} disabled={pending} help="Inactive: its website can't send new requests. Old requests keep the brand." />
      </Section>
    </ConfigSheet>
  );
}
