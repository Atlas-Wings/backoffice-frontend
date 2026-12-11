"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { CONFIG_PATHS, itemPath, LOGO_MAX_BYTES, LOGO_PREVIEW_PATH, LOGO_TYPES, logoPath, siteOf, type Brand, type LogoPreview } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { IconCopyB, IconGlobal, IconInfoB, IconOn, IconUpload } from "./kit";
import { IconLock, IconRefresh } from "@/components/app/data-table/dt-icons";
import { TableTip } from "@/components/app/data-table/table-tip";
import { ActiveRow, ConfigSheet, FIELD, Field, HELP, Prefixed, PREFIXED_INPUT, READONLY_FIELD, Section, SheetAlert } from "./sheet-kit";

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

/**
 * The Brand ID in Edit brand (owner): clearly locked. A lock on the left, the
 * muted read-only field (not typeable, still selectable), and an icon-only Copy
 * on the right; after a copy the icon is a tick for 1.5s ("Copied").
 */
function LockedId({ id, value }: { id: string; value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <span className={cn("relative flex items-center rounded-(--radius-control) border", READONLY_FIELD)} data-aw-control>
      <IconLock className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
      <Input
        id={id}
        value={value}
        readOnly
        aria-readonly="true"
        aria-describedby={`${id}-help`}
        className={cn(FIELD, READONLY_FIELD, "border-0 bg-transparent pr-11 pl-8 font-mono dark:bg-transparent")}
      />
      <TableTip label={copied ? "Copied" : "Copy"}>
        <button
          type="button"
          aria-label={copied ? "Copied" : `Copy ${value}`}
          onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}
          className="absolute right-1 grid size-8 place-items-center rounded-[calc(var(--radius-control)*0.8)] text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-10 [&_svg]:size-4"
        >
          {copied ? <IconOn className="text-emerald-600 dark:text-emerald-400" /> : <IconCopyB />}
        </button>
      </TableTip>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </span>
  );
}

/** A picked logo, read in the browser: shown at once, sent with Save. */
type Logo = { kind: "same" } | { kind: "removed" } | { kind: "new"; file: File; dataUrl: string } | { kind: "found"; preview: LogoPreview; site: string };
/** Reading the website (name + logo), on blur or 600ms after the last key. */
type Finder = { state: "idle" } | { state: "looking"; site: string } | { state: "done"; site: string } | { state: "none"; site: string };

const TAG = "rounded-[calc(var(--aw-px)*5)] px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium";

/**
 * New / Edit brand (brands v2 §3, owner: Edit = the same sheet, filled in; no
 * compare view). Website first and required; we read the site for its name and
 * logo. Name is optional (filled from the site, editable; empty = the server
 * uses the detected name). Logo: found, uploaded, or Fetch again. Brand ID.
 * The Active switch.
 */
export function BrandSheet({
  open,
  onOpenChange,
  brand,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brand: Brand | null;
  onSaved: (text: string) => void;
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
  const [site, setSite] = useState(brand ? siteOf(brand) : "");
  // The name found on the website; the field shows "Detected" while it still holds it.
  const [detected, setDetected] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [finder, setFinder] = useState<Finder>(brand ? { state: "done", site: siteOf(brand) } : { state: "idle" });
  const lookedUp = useRef(brand ? siteOf(brand) : "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Read the website: its name and logo (POST logo-preview). `again` = Fetch again (same site). */
  const readSite = async (domain: string, again = false) => {
    if (!DOMAIN.test(domain) || (!again && domain === lookedUp.current)) return;
    lookedUp.current = domain;
    setFinder({ state: "looking", site: domain });
    try {
      const preview = await api<LogoPreview & { detectedName?: string | null }>(LOGO_PREVIEW_PATH, { method: "POST", body: { websiteUrl: `https://${domain}` } });
      if (lookedUp.current !== domain) return;
      setLogo({ kind: "found", preview, site: domain });
      const found = preview.detectedName?.trim() || null;
      // Fill the name only if the person has not typed their own.
      if (found) setName((n) => (!n.trim() || n === detected ? found : n));
      setDetected(found);
      setFinder({ state: "done", site: domain });
    } catch (err) {
      if (lookedUp.current !== domain) return;
      setLogo((l) => (l.kind === "found" ? { kind: brand ? "same" : "removed" } : l));
      if (err instanceof ApiError && (err.code === "invalid_website" || err.code === "website_not_allowed")) {
        setSiteError("We can't read this website. Check the address.");
        setFinder({ state: "idle" });
      } else setFinder({ state: "none", site: domain });
    }
  };
  const readSoon = (domain: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void readSite(domain), 600);
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!LOGO_TYPES.includes(f.type)) return setLogoError("Use a PNG, JPEG, WebP, ICO or SVG file.");
    if (f.size > LOGO_MAX_BYTES) return setLogoError("The file is over 512 KB. Use a smaller one.");
    setLogoError(null);
    const reader = new FileReader();
    reader.onload = () => setLogo({ kind: "new", file: f, dataUrl: String(reader.result) });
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
    const cleanName = name.trim();
    const website = cleanDomain(site);
    setError(null);
    if (!DOMAIN.test(website)) {
      setSiteError(website ? "Enter a domain only, like riad-shuttle.com." : "Enter the website address.");
      (el.elements.namedItem("website") as HTMLInputElement).focus();
      return;
    }
    if (!canSubmit) {
      // The main button stays on (dialogs standard): say why it cannot save yet.
      setError("Wait a moment: we are still reading the website.");
      return;
    }
    if (cleanName && cleanName.length < 2) {
      setNameError("Use 2 characters or more, or leave it empty.");
      (el.elements.namedItem("name") as HTMLInputElement).focus();
      return;
    }
    setPending(true);
    try {
      // Empty name: the server uses the name found on the website (new) or keeps the current one (edit).
      // The website's logo is not sent: the server shows it live after the save.
      const body = { name: cleanName, websiteUrl: `https://${website}`, active };
      const saved = brand
        ? await api<Brand>(itemPath("brands", brand.id), { method: "PUT", body })
        : await api<Brand>(CONFIG_PATHS.brands, { method: "POST", body });
      const shownName = saved?.name || cleanName || website;
      // The logo is its own call, after the brand exists.
      try {
        if (logo.kind === "new") await uploadLogo(saved.id, logo.file);
        // An upload wins over the website: removing it (or picking the website's logo) shows the website's again.
        else if ((logo.kind === "removed" || logo.kind === "found") && brand?.logoSource === "upload") await api(logoPath(saved.id), { method: "DELETE" });
      } catch (err) {
        onSaved(`${shownName} is saved, but the logo is not: ${errorMessage(err)}`);
        onOpenChange(false);
        return;
      }
      onSaved(brand ? `${shownName} is saved.` : `${shownName} is added. Its Brand ID is ready to copy.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "website_taken") {
        setError("Could not save. Check the website below.");
        setSiteError("Another brand already uses this website.");
        (el.elements.namedItem("website") as HTMLInputElement).focus();
      } else if (err instanceof ApiError && (err.code === "invalid_website" || err.code === "website_not_allowed")) {
        setError("Could not save. Check the website below.");
        setSiteError("Enter a domain only, like riad-shuttle.com.");
      } else if (err instanceof ApiError && err.code === "brand_name_taken") {
        setError("Could not save. Check the name below.");
        setNameError("A brand with this name already exists.");
      } else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  // A picked or found image (data URL); null = no logo; undefined = the saved brand's live logo (from the server).
  const shown: string | null | undefined = logo.kind === "new" ? logo.dataUrl : logo.kind === "found" ? logo.preview.dataUrl : logo.kind === "removed" || !brand ? null : undefined;
  const hasLogo = shown !== null;
  const looking = finder.state === "looking";
  const siteOk = DOMAIN.test(cleanDomain(site));
  // New: Add only once the website is valid and read (owner). Edit: always.
  const canSubmit = edit || (siteOk && (finder.state === "done" || finder.state === "none"));
  const logoTitle =
    logo.kind === "new" ? logo.file.name : logo.kind === "found" ? `Found on ${logo.site}` : hasLogo ? "Current logo" : finder.state === "none" ? "We could not find a logo" : null;
  const logoLine =
    logo.kind === "found"
      ? "From the website icon. You can replace it."
      : logo.kind === "new"
        ? "Uploaded. It is saved with the brand."
        : hasLogo
          ? "Fetch again reads the website's logo now."
          : "PNG, JPEG, WebP, ICO or SVG, square, 512 KB at most.";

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
      <Section title="Website">
        <Field
          id="br-site"
          label={
            <>
              Website address <span className={cn(TAG, "ml-1 bg-muted text-muted-foreground")}>Required</span>
            </>
          }
          help="Just the domain. We read the name and logo from it."
          error={siteError}
        >
          <Prefixed prefix="https://" invalid={Boolean(siteError)}>
            <input
              id="br-site"
              name="website"
              value={site}
              placeholder="e.g. riad-shuttle.com"
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={253}
              autoFocus={!edit}
              readOnly={pending}
              aria-invalid={Boolean(siteError) || undefined}
              aria-describedby={siteError ? "br-site-error" : "br-site-help"}
              onChange={(e) => {
                setSite(e.target.value);
                if (siteError) setSiteError(null);
                readSoon(cleanDomain(e.target.value));
              }}
              onBlur={(e) => {
                const d = cleanDomain(e.currentTarget.value);
                setSite(d);
                void readSite(d);
              }}
              className={PREFIXED_INPUT}
            />
            <span className="grid w-8 shrink-0 place-items-center" aria-hidden>
              {looking ? (
                <span className="size-3.5 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-muted-foreground motion-reduce:animate-none" />
              ) : finder.state === "done" && siteOk ? (
                <IconOn className="size-4 text-emerald-600 dark:text-emerald-400" />
              ) : null}
            </span>
          </Prefixed>
        </Field>
        {looking && (
          <p role="status" className={HELP}>
            Reading the website…
          </p>
        )}
      </Section>

      <Section title="Name and logo">
        <Field
          id="br-name"
          label={
            <>
              Name <span className="ml-1 font-normal text-muted-foreground">Optional</span>
            </>
          }
          help="Empty: we use the name from the website. You can change it."
          error={nameError}
        >
          <span className="relative block">
            <Input
              id="br-name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder={detected ?? "Read from the website"}
              maxLength={60}
              autoComplete="off"
              readOnly={pending}
              aria-invalid={Boolean(nameError) || undefined}
              aria-describedby={nameError ? "br-name-error" : "br-name-help"}
              className={cn(FIELD, detected && name === detected && "pr-20")}
            />
            {detected && name === detected && (
              <span className={cn(TAG, "absolute top-1/2 right-2 -translate-y-1/2 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400")}>Detected</span>
            )}
          </span>
        </Field>

        <div className="space-y-1.5">
          <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">Logo</p>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={onDrop}
            className={cn(
              "flex items-center gap-3.5 rounded-[calc(var(--radius)*1.1)] border p-3.5",
              !hasLogo && "border-dashed",
              dropping && "border-primary bg-primary-soft",
              logoError && "border-destructive"
            )}
          >
            {looking ? (
              <span className="grid size-[calc(var(--aw-px)*52)] shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] bg-muted">
                <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-muted-foreground motion-reduce:animate-none" />
              </span>
            ) : (
              // No logo: the globe tile (owner), the same as in the table.
              <BrandLogo brand={{ id: brand?.id ?? "", name: name || detected || site || "?", logoUrl: brand?.logoUrl }} src={shown} size={52} />
            )}
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">
                {finder.state === "none" && !hasLogo && <IconInfoB className="size-3.5 shrink-0 text-muted-foreground" />}
                <span className="truncate">{looking ? "Reading the website…" : (logoTitle ?? "Shown after we read the website")}</span>
              </p>
              <p className={cn(HELP, "truncate")}>{looking ? finder.site : logoLine}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {siteOk && (
                  <Button type="button" variant="outline" size="sm" disabled={pending || looking} onClick={() => void readSite(cleanDomain(site), true)}>
                    <IconRefresh />
                    Fetch again
                  </Button>
                )}
                <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => file.current?.click()}>
                  <IconUpload />
                  {hasLogo ? "Upload" : "Choose a file"}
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
              accept=".png,.jpg,.jpeg,.webp,.ico,.svg,image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          {logoError && (
            <p role="alert" className="text-xs text-destructive">
              {logoError}
            </p>
          )}
        </div>
      </Section>

      {/* Edit only (owner): the Brand ID, shown as a field that can't be edited. New brands get it when saved. */}
      {brand && (
        <Section title="Brand ID">
          <Field id="br-id" label="Brand ID" help="The website sends it with every request. It never changes.">
            <LockedId id="br-id" value={brand.publicId} />
          </Field>
        </Section>
      )}

      <Section title="Status">
        <ActiveRow checked={active} onChange={setActive} disabled={pending} help="Off: its website can't send new requests. Old requests keep the brand." />
      </Section>
      {!canSubmit && !pending && (
        <p className={HELP}>{siteOk ? "Reading the website…" : "Enter the website address to add the brand."}</p>
      )}
    </ConfigSheet>
  );
}
