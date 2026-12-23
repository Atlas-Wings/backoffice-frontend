"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { OptionSelect, type SelectOption } from "@/components/app/data-table/option-select";
import { Bone } from "@/components/app/data-table/parts";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconLoadError, IconRefresh, IconSuccess } from "@/components/app/icons";
import { useFillHeight } from "@/components/app/legal/rich-editor";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { useLoad } from "@/components/app/products/parts";
import { IconArrowLeft } from "@/components/app/products/icons";
import { Segmented } from "@/components/app/products/product-option-more";
import { Err } from "@/components/app/products/product-fields";
import { Tip } from "@/components/app/tip";
import { UnsavedBar, useLeaveWarning } from "@/components/app/unsaved-bar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ApiError, errorMessage } from "@/lib/api";
import {
  blockTag,
  emailTemplatesApi,
  HTML_MAX,
  SUBJECT_MAX,
  WITH_BOOKING,
  type Rendered,
  type TemplateBlock,
  type TemplateContent,
  type TemplateDetail,
  type TemplateVar,
} from "@/lib/email-templates";
import { cn } from "@/lib/utils";
import { CodeBox, Counter, type CodeBoxHandle } from "./code-box";
import { IconReset, IconSendTest } from "./icons";
import { AudienceTag, EMAIL_TEMPLATES, StatusTag } from "./template-list";

const dayTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** The HTML on the left, the live preview on the right (wide screens); one under the other below 1024px. */
const SPLIT = "grid grid-cols-2 gap-4 max-lg:grid-cols-1";
const CARD = "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card";
const STRIP = "flex min-h-[calc(var(--aw-px)*40)] flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5";
const LABEL = "text-[calc(var(--aw-px)*13)] font-medium";
const HELP = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground";
const CHIP = "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[calc(var(--aw-px)*11.5)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-md:h-9";
/** Debounce of the server preview while typing. */
const PREVIEW_MS = 400;
const contentOf = (t: TemplateDetail): TemplateContent => t.override ?? t.default;
const isCustom = (t: TemplateDetail) => t.customised ?? t.override !== null;
type Field = "subject" | "html";
type Problems = Partial<Record<Field, string>>;

/**
 * 400 invalid_template {reasons: ["html: unknown variable {{foo}}", "subject: required", …]} → one line per box, in plain words.
 * Unknown names are listed together ("Not part of this email: {{a}}, {{b}}.").
 */
function reasonsOf(err: unknown): Problems {
  const reasons = err instanceof ApiError && Array.isArray(err.data?.reasons) ? (err.data.reasons as string[]) : [];
  const out: Problems = {};
  const unknown: Record<Field, string[]> = { subject: [], html: [] };
  const other: Record<Field, string[]> = { subject: [], html: [] };
  for (const r of reasons) {
    const [path, ...rest] = String(r).split(": ");
    const key: Field = path.startsWith("subject") ? "subject" : "html";
    const text = rest.join(": ") || path;
    const name = /unknown (?:variable|block) (\{\{[^}]+\}\})/.exec(text)?.[1];
    if (name) unknown[key].push(name);
    else other[key].push(/required/.test(text) ? (key === "subject" ? "Enter a subject" : "Enter the email's HTML") : text.replace(/^./, (c) => c.toUpperCase()).replace(/\.$/, ""));
  }
  for (const k of ["subject", "html"] as const) {
    const parts = [...other[k]];
    if (unknown[k].length) parts.unshift(`Not part of this email: ${[...new Set(unknown[k])].join(", ")}. Use the variables above`);
    if (parts.length) out[k] = `${parts.join(". ")}.`;
  }
  return out;
}

/**
 * Configuration › Email templates › one email (design/batch-22 FINAL): Subject, the variables panel
 * (values, blocks, "Show only if…"), the HTML on the left and the server's preview on the right
 * (Desktop / Phone, sample data or a booking), Send me a test, Reset to default (asks), the save bar.
 */
export function TemplateEditor({ templateKey, loading: forceLoading }: { templateKey: string; loading?: boolean }) {
  const router = useRouter();
  const t = useLoad<TemplateDetail>(() => (forceLoading ? new Promise<never>(() => {}) : emailTemplatesApi.get(templateKey)), [templateKey]);
  if (t.loadError instanceof ApiError && t.loadError.status === 404)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-muted-foreground" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">This email does not exist</b>
        <p className="mb-2 max-w-sm text-muted-foreground">Check the address, or pick an email from the list.</p>
        <Button variant="outline" onClick={() => router.push(EMAIL_TEMPLATES)}>
          <IconArrowLeft />
          Email templates
        </Button>
      </div>
    );
  if (t.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the email</b>
        <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer.</p>
        <Button variant="outline" onClick={t.reload}>
          <IconRefresh />
          Try again
        </Button>
      </div>
    );
  if (t.loading || !t.data) return <TemplateEditorSkeleton />;
  return <Editor key={t.data.key} initial={t.data} />;
}

function Editor({ initial }: { initial: TemplateDetail }) {
  const [saved, setSaved] = useState<TemplateDetail>(initial);
  const savedContent = contentOf(saved);
  const [draft, setDraft] = useState<TemplateContent>(savedContent);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [server, setServer] = useState<Problems>({});
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [view, setView] = useState<"desktop" | "phone">("desktop");
  const [askReset, setAskReset] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  const subjectRef = useRef<HTMLInputElement>(null);
  const htmlRef = useRef<CodeBoxHandle>(null);
  // Where a variable goes: the last box the owner was in (the HTML at first).
  const lastField = useRef<Field>("html");

  // "Preview with a booking": only for the booking emails; "" = the sample data.
  const withBooking = WITH_BOOKING.includes(saved.key);
  const [bookingId, setBookingId] = useState("");
  const bookings = useLoad(() => (withBooking ? emailTemplatesApi.bookings().catch(() => []) : Promise.resolve([])), [withBooking]);

  // The server's preview of the draft, debounced; a newer answer wins. 400 → the reasons under the boxes, the last good preview stays.
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [live, setLive] = useState<Problems>({});
  const [previewing, setPreviewing] = useState(true);
  const [previewFailed, setPreviewFailed] = useState(false);
  const previewSeq = useRef(0);
  useEffect(() => {
    const n = ++previewSeq.current;
    const timer = setTimeout(async () => {
      setPreviewing(true);
      try {
        const r = await emailTemplatesApi.preview(saved.key, { ...draft, bookingId: bookingId || null });
        if (n !== previewSeq.current) return;
        setRendered(r);
        setLive({});
        setPreviewFailed(false);
      } catch (err) {
        if (n !== previewSeq.current) return;
        const out = reasonsOf(err);
        setLive(out);
        setPreviewFailed(!Object.keys(out).length);
      }
      if (n === previewSeq.current) setPreviewing(false);
    }, PREVIEW_MS);
    return () => clearTimeout(timer);
  }, [draft, bookingId, saved.key]);

  const changes = (["subject", "html"] as const).filter((k) => draft[k] !== savedContent[k]);
  useLeaveWarning(changes.length > 0);
  usePageCrumbs([{ label: saved.name }]);

  const problems: Problems = {};
  if (!draft.subject.trim()) problems.subject = "Enter a subject.";
  if (!draft.html.trim()) problems.html = "Enter the email's HTML.";
  // Shown: what the last preview found (live), the empty boxes after a try, and the save's own answer.
  const shown: Problems = { ...live, ...(tried ? problems : {}), ...server };
  const blocked = Object.keys(problems).length > 0 || Object.keys(live).length > 0;

  const set = (k: Field, v: string) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setDone(null);
    setError(null);
    setServer((s) => (s[k] ? { ...s, [k]: undefined } : s));
  };

  /** A value into the box last used (Subject or HTML), at the cursor. */
  function insertValue(text: string) {
    if (lastField.current !== "subject") return htmlRef.current?.insert(text);
    const el = subjectRef.current;
    if (!el) return;
    const start = el.selectionStart ?? draft.subject.length;
    const end = el.selectionEnd ?? draft.subject.length;
    set("subject", (draft.subject.slice(0, start) + text + draft.subject.slice(end)).slice(0, SUBJECT_MAX));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  }

  async function save() {
    if (pending) return;
    setTried(true);
    if (blocked) {
      setError("Fix the fields in red.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const next = await emailTemplatesApi.save(saved.key, { subject: draft.subject.trim(), html: draft.html });
      setSaved(next);
      setDraft(contentOf(next));
      setTried(false);
      setDone("Saved. The next emails use this version.");
    } catch (err) {
      const out = reasonsOf(err);
      setServer(out);
      setError(Object.keys(out).length ? "Fix the fields in red." : errorMessage(err));
    }
    setPending(false);
  }

  async function sendTest() {
    if (testing) return;
    if (blocked) {
      setTried(true);
      say("Fix the fields in red first: the test sends what you see.");
      return;
    }
    setTesting(true);
    try {
      await emailTemplatesApi.test(saved.key, { subject: draft.subject.trim(), html: draft.html, bookingId: bookingId || null });
      say(`Test sent to your email, with ${bookingId ? "this booking" : "sample data"}. Its subject starts with “[Test]”.`);
    } catch (err) {
      const out = reasonsOf(err);
      if (Object.keys(out).length) setServer(out);
      say(`Not sent. ${Object.keys(out).length ? "Fix the fields in red." : errorMessage(err)}`);
    }
    setTesting(false);
  }

  const discard = () => {
    setDraft(savedContent);
    setTried(false);
    setError(null);
    setServer({});
  };

  const barShown = changes.length > 0 || Boolean(error);
  const [fillNode, fillMinH] = useFillHeight(barShown ? 7 : 1.5);
  const custom = isCustom(saved);
  const bookingOptions: SelectOption[] = [{ value: "", label: "Sample data" }, ...(bookings.data ?? []).map((b) => ({ value: b.id, label: b.label }))];

  return (
    <div data-fill-page className={barShown ? "pb-28" : "pb-6"}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        {/* The title takes the whole line when the buttons do not fit next to it (tablet, phone). */}
        <div className="min-w-[min(100%,calc(var(--aw-px)*460))] flex-1">
          <Link
            href={EMAIL_TEMPLATES}
            className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:text-[calc(var(--aw-px)*14)]"
          >
            <IconArrowLeft className="size-3.5" />
            Email templates
          </Link>
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight">
            <Truncate text={saved.name} />
          </h1>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
            <StatusTag customised={custom} />
            <span>·</span>
            <AudienceTag audience={saved.audience} />
            <span>· {saved.trigger}</span>
            {custom && saved.updatedAt && (
              <span>
                · Saved {dayTime.format(new Date(saved.updatedAt))}
                {saved.updatedBy ? ` by ${saved.updatedBy.name}` : ""}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:flex-1">
          {custom && (
            <Button variant="outline" onClick={() => setAskReset(true)}>
              <IconReset />
              Reset to default
            </Button>
          )}
          <Button variant="outline" onClick={sendTest} disabled={testing}>
            <IconSendTest />
            {testing ? "Sending…" : "Send me a test"}
          </Button>
          <Button onClick={save} disabled={pending || changes.length === 0}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>

      {done && changes.length === 0 && (
        <p role="status" className="mb-4 flex items-center gap-2 text-[calc(var(--aw-px)*12.5)]">
          <IconSuccess className="size-4 text-emerald-600 dark:text-emerald-400" />
          {done}
        </p>
      )}

      <div className="mb-4 flex min-w-0 flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <label htmlFor="et-subject" className={LABEL}>
            Subject
          </label>
          <Counter count={draft.subject.length} max={SUBJECT_MAX} id="et-subject-count" />
        </div>
        <Input
          ref={subjectRef}
          id="et-subject"
          value={draft.subject}
          maxLength={SUBJECT_MAX}
          onFocus={() => (lastField.current = "subject")}
          onChange={(e) => set("subject", e.target.value)}
          aria-invalid={shown.subject ? true : undefined}
          aria-describedby={["et-subject-count", shown.subject ? "et-subject-error" : ""].filter(Boolean).join(" ")}
        />
        {shown.subject ? <Err id="et-subject-error" text={shown.subject} /> : <p className={HELP}>Plain text. Values like {"{{customer.firstName}}"} work here too.</p>}
      </div>

      <Variables
        vars={saved.variables}
        blocks={saved.blocks}
        onValue={(v) => insertValue(`{{${v.name}}}`)}
        onBlock={(b) => htmlRef.current?.insert(blockTag(b.name))}
        onIf={(v) => htmlRef.current?.wrap(`{{#if ${v.name}}}`, "{{/if}}", "…")}
      />

      <div ref={fillNode} style={{ minHeight: fillMinH }} className={cn(SPLIT, "lg:h-px")}>
        <section aria-label="HTML" className={cn(CARD, "max-lg:h-[calc(var(--aw-px)*460)]")}>
          <div className={STRIP}>
            <span className={LABEL}>HTML</span>
            <Counter count={draft.html.length} max={HTML_MAX} id="et-html-count" />
          </div>
          <CodeBox
            ref={htmlRef}
            id="et-html"
            label={`${saved.name}: HTML`}
            value={draft.html}
            onChange={(v) => set("html", v)}
            onFocus={() => (lastField.current = "html")}
            maxLength={HTML_MAX}
            invalid={Boolean(shown.html)}
            describedBy={["et-html-count", shown.html ? "et-html-error" : ""].filter(Boolean).join(" ")}
          />
          {shown.html && (
            <div id="et-html-error" className="border-t px-3 py-2">
              <Err text={shown.html} />
            </div>
          )}
        </section>

        <section aria-label="Preview" aria-busy={previewing || undefined} className={cn(CARD, "max-lg:h-[calc(var(--aw-px)*600)]")}>
          <div className={STRIP}>
            <span className="flex items-center gap-2">
              <span className={LABEL}>Preview</span>
              {previewing && <span className={HELP}>Updating…</span>}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {withBooking && (
                <OptionSelect
                  id="et-booking"
                  label="Preview with a booking"
                  value={bookingId}
                  onChange={setBookingId}
                  options={bookingOptions}
                  className="w-[calc(var(--aw-px)*230)] max-md:w-[calc(var(--aw-px)*190)]"
                />
              )}
              <Segmented
                label="Preview size"
                value={view}
                options={[
                  { value: "desktop", label: "Desktop" },
                  { value: "phone", label: "Phone" },
                ]}
                onChange={setView}
                className="max-md:w-auto"
              />
            </span>
          </div>
          <div className="border-b px-3 py-2 text-[calc(var(--aw-px)*12.5)]">
            <span className="text-muted-foreground">Subject: </span>
            <span className="font-medium">{rendered?.subject || "—"}</span>
          </div>
          {(Object.keys(live).length > 0 || previewFailed) && (
            <p role="status" className={cn(HELP, "border-b bg-amber-500/10 px-3 py-1.5 text-amber-800 dark:text-amber-300")}>
              {previewFailed ? "The preview could not update. It shows the last version that worked." : "Fix the fields in red to update the preview. It shows the last version that worked."}
            </p>
          )}
          <div className={cn("flex min-h-0 flex-1 justify-center overflow-auto bg-muted/40", view === "phone" && "py-4")}>
            {rendered ? (
              // sandbox: no scripts, no forms, no navigation (the email is only shown).
              <iframe
                title={`${saved.name}: preview`}
                sandbox=""
                srcDoc={rendered.html}
                className={cn("h-full border-0 bg-white", view === "phone" ? "w-[calc(var(--aw-px)*375)] max-w-full rounded-[calc(var(--radius)*1.2)] shadow-sm ring-1 ring-border" : "w-full")}
              />
            ) : (
              <div aria-hidden className="flex w-full flex-col gap-3 p-6">
                {[40, 90, 75, 85, 60].map((w, i) => (
                  <Bone key={i} w={`${w}%`} h={i ? 10 : 18} />
                ))}
              </div>
            )}
          </div>
          <p className={cn(HELP, "border-t px-3 py-2")}>{bookingId ? "Filled with this booking's details." : "Filled with sample data. Your real emails use each booking's details."}</p>
        </section>
      </div>

      {barShown && (
        <UnsavedBar pending={pending} error={error} onDiscard={discard} onSave={save}>
          <b className="font-semibold">{changes.length === 1 ? "1 change" : `${changes.length} changes`}</b> not saved
        </UnsavedBar>
      )}
      {askReset && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAskReset(false)}
          title={`Reset “${saved.name}” to the default?`}
          description="Your saved subject and HTML are removed. The next emails use the built-in version. This can't be undone."
          confirmLabel="Reset"
          pendingLabel="Resetting…"
          destructive
          onConfirm={async () => {
            await emailTemplatesApi.reset(saved.key);
            const next = await emailTemplatesApi.get(saved.key);
            setSaved(next);
            setDraft(contentOf(next));
            setServer({});
            setTried(false);
            setError(null);
            setDone("Back to the default. The next emails use the built-in version.");
          }}
        />
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/**
 * The variables panel: Values ({{name}}, Subject or HTML, at the cursor), Blocks ({{block.name}},
 * ready-made HTML, HTML only), and "Show only if…" (wraps the selected HTML in {{#if name}}…{{/if}}).
 */
function Variables({
  vars,
  blocks,
  onValue,
  onBlock,
  onIf,
}: {
  vars: TemplateVar[];
  blocks: TemplateBlock[];
  onValue: (v: TemplateVar) => void;
  onBlock: (b: TemplateBlock) => void;
  onIf: (v: TemplateVar) => void;
}) {
  const GROUP = "flex flex-wrap items-center gap-1.5";
  const NAME = "w-[calc(var(--aw-px)*64)] shrink-0 text-[calc(var(--aw-px)*12)] font-medium max-md:w-full";
  return (
    <section aria-label="Variables" className="mb-4 flex flex-col gap-2.5 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-2.5">
      <p className={HELP}>Click to put it where your cursor is. Values work in the Subject and the HTML; blocks and “Show only if” in the HTML.</p>
      <div className={GROUP}>
        <span className={NAME}>Values</span>
        {vars.map((v) => (
          <Tip key={v.name} label={`${v.description}. Sample: ${v.sample || "(empty)"}`}>
            <button type="button" onClick={() => onValue(v)} onMouseDown={(e) => e.preventDefault()} className={CHIP}>
              {`{{${v.name}}}`}
            </button>
          </Tip>
        ))}
      </div>
      {blocks.length > 0 && (
        <div className={GROUP}>
          <span className={NAME}>Blocks</span>
          {blocks.map((b) => (
            <Tip key={b.name} label={b.description}>
              <button type="button" onClick={() => onBlock(b)} onMouseDown={(e) => e.preventDefault()} className={cn(CHIP, "border-dashed")}>
                {blockTag(b.name)}
              </button>
            </Tip>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger className={cn(CHIP, "font-sans font-medium data-popup-open:bg-muted")} onMouseDown={(e) => e.preventDefault()}>
              Show only if…
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[calc(var(--aw-px)*320)] min-w-[calc(var(--aw-px)*260)] overflow-y-auto">
              {/* A label must sit in a group (Base UI). */}
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[calc(var(--aw-px)*11.5)] font-normal whitespace-normal text-muted-foreground">
                  Wraps the selected HTML: it shows only when this value is not empty.
                </DropdownMenuLabel>
                {vars.map((v) => (
                  <DropdownMenuItem key={v.name} onClick={() => onIf(v)} className="font-mono text-[calc(var(--aw-px)*12)]">
                    {`{{#if ${v.name}}}`}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </section>
  );
}

/** The editor page while it loads: the same header, subject, variables and the two cards. */
export function TemplateEditorSkeleton() {
  const [fillNode, fillMinH] = useFillHeight(1.5);
  return (
    <div data-fill-page className="pb-6" aria-busy="true" aria-label="Loading the email">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Bone w={100} h={10} />
          <Bone w={220} h={22} />
          <Bone w={320} h={10} />
        </div>
        <span className="flex gap-2">
          <Bone w={130} h={32} r={8} />
          <Bone w={60} h={32} r={8} />
        </span>
      </div>
      <div className="mb-4 flex flex-col gap-2">
        <Bone w={52} h={10} />
        <Bone w="100%" h={32} r={8} />
      </div>
      <div className="mb-4 flex flex-col gap-2.5 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-3">
        <Bone w={360} h={9} />
        {[7, 5].map((n, j) => (
          <span key={j} className="flex flex-wrap items-center gap-1.5">
            <Bone w={48} h={10} className="mr-3" />
            {Array.from({ length: n }, (_, i) => (
              <Bone key={i} w={96 + ((i * 29) % 50)} h={26} r={6} />
            ))}
          </span>
        ))}
      </div>
      <div ref={fillNode} style={{ minHeight: fillMinH }} className={cn(SPLIT, "lg:h-px")}>
        {[0, 1].map((i) => (
          <div key={i} className={cn(CARD, "max-lg:h-[calc(var(--aw-px)*420)]")}>
            <div className={STRIP}>
              <Bone w={i ? 60 : 40} h={10} />
              <Bone w={i ? 130 : 80} h={i ? 26 : 9} r={i ? 8 : undefined} />
            </div>
            <div className="flex flex-col gap-2.5 p-4">
              {[90, 70, 84, 60, 92, 50].map((w, j) => (
                <Bone key={j} w={`${w}%`} h={9} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
