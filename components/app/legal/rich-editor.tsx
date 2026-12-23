"use client";

import "./legal-doc.css";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Image from "@tiptap/extension-image";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ChevronDown,
  Code,
  CodeXml,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  ListIndentDecrease,
  ListIndentIncrease,
  Minus,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// The legal page editor (design/legal-pages, Update 2): Tiptap (MIT), an HTML-style editor.
// Only the allowed blocks and marks exist in the schema, so pasted or typed HTML is cut
// down to them too (the server checks again with the same allow-list).

/** Images by URL: a width keyword and an alignment (no upload in v1). */
const DocImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: "full", parseHTML: (el) => (["small", "medium", "full"].includes(el.getAttribute("width") ?? "") ? el.getAttribute("width") : "full"), renderHTML: (a) => ({ width: a.width }) },
      align: { default: "left", parseHTML: (el) => (["left", "center", "right"].includes(el.getAttribute("align") ?? "") ? el.getAttribute("align") : "left"), renderHTML: (a) => ({ align: a.align }) },
    };
  },
});

const EXTENSIONS = [
  // Link and Underline come as their own packages (owner's list), not from the kit.
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, underline: false, codeBlock: false }),
  Underline,
  Link.configure({ openOnClick: false, autolink: true, protocols: ["mailto"], HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null } }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  Subscript,
  Superscript,
  DocImage.configure({ inline: false, allowBase64: false }),
];

/** The reduced mode (product Additional information): paragraphs, lists, tables, bold, italic, links. */
const SIMPLE_EXTENSIONS = [
  StarterKit.configure({ heading: false, blockquote: false, codeBlock: false, code: false, strike: false, horizontalRule: false, link: false, underline: false }),
  Link.configure({ openOnClick: false, autolink: true, protocols: ["mailto"], HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null } }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
];

// ---------------- small parts ----------------

function ToolBtn({ label, on, disabled, onClick, children }: { label: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        className={cn(
          "grid size-[calc(var(--aw-px)*30)] shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 max-md:size-9 [&_svg]:size-4",
          on && "bg-muted text-foreground"
        )}
      >
        {children}
      </button>
    </Tip>
  );
}
const Sep = () => <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border max-md:hidden" />;
const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="flex shrink-0 items-center gap-0.5">
    {children}
  </div>
);
const POP_BTN =
  "inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md px-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:text-foreground disabled:pointer-events-none disabled:opacity-40 max-md:h-9 [&_svg]:size-4";

// ---------------- block type ----------------

type Block = { id: string; label: string; is: (e: Editor) => boolean; run: (e: Editor) => void; preview: string };
const BLOCKS: Block[] = [
  { id: "h1", label: "Title", preview: "text-[calc(var(--aw-px)*17)] font-bold", is: (e) => e.isActive("heading", { level: 1 }), run: (e) => e.chain().focus().clearNodes().setHeading({ level: 1 }).run() },
  { id: "h2", label: "Subtitle", preview: "text-[calc(var(--aw-px)*15)] font-semibold", is: (e) => e.isActive("heading", { level: 2 }), run: (e) => e.chain().focus().clearNodes().setHeading({ level: 2 }).run() },
  { id: "h3", label: "Small heading", preview: "text-[calc(var(--aw-px)*13.5)] font-semibold", is: (e) => e.isActive("heading", { level: 3 }), run: (e) => e.chain().focus().clearNodes().setHeading({ level: 3 }).run() },
  { id: "p", label: "Paragraph", preview: "text-[calc(var(--aw-px)*13)]", is: (e) => e.isActive("paragraph") && !e.isActive("bulletList") && !e.isActive("orderedList") && !e.isActive("blockquote"), run: (e) => e.chain().focus().clearNodes().setParagraph().run() },
  { id: "ul", label: "Bullet list", preview: "text-[calc(var(--aw-px)*13)]", is: (e) => e.isActive("bulletList"), run: (e) => (e.isActive("bulletList") ? e.chain().focus().run() : e.chain().focus().clearNodes().toggleBulletList().run()) },
  { id: "ol", label: "Numbered list", preview: "text-[calc(var(--aw-px)*13)]", is: (e) => e.isActive("orderedList"), run: (e) => (e.isActive("orderedList") ? e.chain().focus().run() : e.chain().focus().clearNodes().toggleOrderedList().run()) },
  { id: "quote", label: "Quote", preview: "text-[calc(var(--aw-px)*13)] italic text-muted-foreground", is: (e) => e.isActive("blockquote"), run: (e) => (e.isActive("blockquote") ? e.chain().focus().run() : e.chain().focus().clearNodes().toggleBlockquote().run()) },
];
/** The reduced mode's choices: Paragraph, Bullet list, Numbered list, Table (a 3 × 3 table, first row = header). */
const SIMPLE_BLOCKS: Block[] = [
  BLOCKS[3],
  BLOCKS[4],
  BLOCKS[5],
  { id: "table", label: "Table", preview: "text-[calc(var(--aw-px)*13)]", is: (e) => e.isActive("table"), run: (e) => (e.isActive("table") ? e.chain().focus().run() : e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()) },
];

function BlockMenu({ editor, disabled, open, onOpenChange, blocks = BLOCKS }: { editor: Editor; disabled?: boolean; open?: boolean; onOpenChange?: (o: boolean) => void; blocks?: Block[] }) {
  // Tables, lists and quotes first: their inner paragraph is "Paragraph" too.
  const para = blocks.find((b) => b.id === "p")!;
  const current = [...blocks.filter((b) => ["table", "ul", "ol", "quote"].includes(b.id)), ...blocks].find((b) => b.is(editor)) ?? para;
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`Block type: ${current.label}`}
        className="inline-flex h-8 w-[calc(var(--aw-px)*132)] shrink-0 items-center justify-between gap-1 rounded-md border border-input bg-background px-2.5 text-[calc(var(--aw-px)*13)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-ring disabled:opacity-40 max-md:h-9 max-md:w-[calc(var(--aw-px)*140)] dark:bg-input/30"
      >
        <span className="truncate">{current.label}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[calc(var(--aw-px)*220)]">
        {blocks.map((b, i) => (
          <DropdownMenuItem key={b.id} onClick={() => b.run(editor)} className={cn("min-h-9", b.id === current.id && "bg-muted/70")}>
            <span className={cn("min-w-0 flex-1 truncate", b.preview)}>
              {b.id === "ul" ? "• " : b.id === "ol" ? "1. " : b.id === "quote" ? "“ " : b.id === "table" ? "▦ " : ""}
              {b.label}
            </span>
            {b.id === current.id && <span className="text-[calc(var(--aw-px)*11)] text-muted-foreground">Now</span>}
            {i === 2 && blocks === BLOCKS && <span className="sr-only">,</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------- colour ----------------

const PALETTE = ["#111827", "#6b7280", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0d9488", "#2563eb", "#7c3aed", "#db2777"];
const MARKS = ["#fef08a", "#fed7aa", "#fecaca", "#bbf7d0", "#bae6fd", "#ddd6fe", "#fbcfe8", "#e5e7eb"];

function ColourPop({ label, icon, colours, current, onPick, onClear, disabled }: { label: string; icon: ReactNode; colours: string[]; current: string | null; onPick: (c: string) => void; onClear: () => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState("");
  const ok = /^#[0-9a-f]{6}$/i.test(hex.trim());
  return (
    <ToolbarPopover
      label={label}
      open={open}
      onOpenChange={setOpen}
      className="w-[calc(var(--aw-px)*212)]"
      trigger={
        <button type="button" aria-label={label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} className={POP_BTN}>
          <span className="relative">
            {icon}
            <span aria-hidden className="absolute inset-x-0 -bottom-1 h-[calc(var(--aw-px)*3)] rounded-full" style={{ background: current ?? "currentColor", opacity: current ? 1 : 0.35 }} />
          </span>
          <ChevronDown className="size-3!" />
        </button>
      }
    >
      <div className="grid grid-cols-5 gap-1.5 p-1">
        {colours.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            onClick={() => {
              onPick(c);
              setOpen(false);
            }}
            className={cn("size-8 rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring", current?.toLowerCase() === c && "ring-2 ring-foreground ring-offset-1 ring-offset-popover")}
            style={{ background: c }}
          />
        ))}
      </div>
      <form
        className="flex gap-1.5 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          onPick(hex.trim());
          setOpen(false);
        }}
      >
        <Input value={hex} onChange={(e) => setHex(e.target.value)} placeholder="#1f2937" aria-label={`${label}: hex`} className="h-8 font-mono text-xs" />
        <Button type="submit" size="sm" variant="outline" disabled={!ok}>
          Use
        </Button>
      </form>
      <button
        type="button"
        onClick={() => {
          onClear();
          setOpen(false);
        }}
        className="mt-0.5 flex h-8 w-full items-center rounded-md px-2 text-left text-xs hover:bg-muted"
      >
        Default (none)
      </button>
    </ToolbarPopover>
  );
}

// ---------------- insert: table, image, link ----------------

function TablePicker({ onPick, disabled }: { onPick: (rows: number, cols: number) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ r: 3, c: 3 });
  const N = 8;
  return (
    <ToolbarPopover
      label="Insert a table"
      open={open}
      onOpenChange={setOpen}
      className="w-auto"
      trigger={
        <button type="button" aria-label="Insert a table" disabled={disabled} onMouseDown={(e) => e.preventDefault()} className={POP_BTN}>
          <TableIcon />
          <ChevronDown className="size-3!" />
        </button>
      }
    >
      <p className="px-1 pb-1.5 text-xs text-muted-foreground">
        Table: <b className="text-foreground tabular-nums">{at.r} × {at.c}</b> (first row = header)
      </p>
      <div className="grid gap-[calc(var(--aw-px)*3)] p-1" style={{ gridTemplateColumns: `repeat(${N}, 18px)` }} onMouseLeave={() => setAt({ r: 3, c: 3 })}>
        {Array.from({ length: N * N }, (_, i) => {
          const r = Math.floor(i / N) + 1;
          const c = (i % N) + 1;
          const on = r <= at.r && c <= at.c;
          return (
            <button
              key={i}
              type="button"
              aria-label={`${r} rows × ${c} columns`}
              onMouseEnter={() => setAt({ r, c })}
              onFocus={() => setAt({ r, c })}
              onClick={() => {
                onPick(r, c);
                setOpen(false);
              }}
              className={cn("size-[calc(var(--aw-px)*18)] rounded-[calc(var(--aw-px)*3)] border outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary bg-primary/25" : "bg-background")}
            />
          );
        })}
      </div>
    </ToolbarPopover>
  );
}

function TableMenu({ editor, open, onOpenChange }: { editor: Editor; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const inTable = editor.isActive("table");
  const c = () => editor.chain().focus();
  const items: ({ label: string; run: () => void; ok: boolean; danger?: boolean } | "sep")[] = [
    { label: "Add row above", run: () => c().addRowBefore().run(), ok: editor.can().addRowBefore() },
    { label: "Add row below", run: () => c().addRowAfter().run(), ok: editor.can().addRowAfter() },
    { label: "Delete row", run: () => c().deleteRow().run(), ok: editor.can().deleteRow() },
    "sep",
    { label: "Add column before", run: () => c().addColumnBefore().run(), ok: editor.can().addColumnBefore() },
    { label: "Add column after", run: () => c().addColumnAfter().run(), ok: editor.can().addColumnAfter() },
    { label: "Delete column", run: () => c().deleteColumn().run(), ok: editor.can().deleteColumn() },
    "sep",
    { label: "Header row on / off", run: () => c().toggleHeaderRow().run(), ok: editor.can().toggleHeaderRow() },
    { label: "Merge cells", run: () => c().mergeCells().run(), ok: editor.can().mergeCells() },
    { label: "Split cell", run: () => c().splitCell().run(), ok: editor.can().splitCell() },
    "sep",
    { label: "Delete table", run: () => c().deleteTable().run(), ok: editor.can().deleteTable(), danger: true },
  ];
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <Tip label={inTable ? "Table options" : "Click in a table first"}>
        <DropdownMenuTrigger disabled={!inTable} aria-label="Table options" className={cn(POP_BTN, "text-[calc(var(--aw-px)*12.5)]")}>
          Table
          <ChevronDown className="size-3!" />
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="start" className="min-w-[calc(var(--aw-px)*200)]">
        {items.map((it, i) =>
          it === "sep" ? (
            <DropdownMenuSeparator key={i} />
          ) : (
            <DropdownMenuItem key={it.label} disabled={!it.ok} variant={it.danger ? "destructive" : undefined} onClick={it.run}>
              {it.label}
            </DropdownMenuItem>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ImagePop({ editor, disabled }: { editor: Editor; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const [width, setWidth] = useState("medium");
  const [align, setAlign] = useState("center");
  const ok = /^https?:\/\/\S+$/i.test(src.trim());
  const seg = (value: string, set: (v: string) => void, options: [string, string][]) => (
    <div className="inline-flex rounded-md bg-muted p-0.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => set(v)} className={cn("rounded px-2 py-1 text-xs", value === v ? "bg-background font-semibold shadow-sm" : "text-muted-foreground")}>
          {l}
        </button>
      ))}
    </div>
  );
  return (
    <ToolbarPopover
      label="Insert an image"
      open={open}
      onOpenChange={setOpen}
      className="w-[calc(var(--aw-px)*280)]"
      trigger={
        <button type="button" aria-label="Insert an image" disabled={disabled} onMouseDown={(e) => e.preventDefault()} className={POP_BTN}>
          <ImageIcon />
        </button>
      }
    >
      <form
        className="flex flex-col gap-2 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          editor.chain().focus().insertContent({ type: "image", attrs: { src: src.trim(), alt: alt.trim() || null, width, align } }).run();
          setOpen(false);
          setSrc("");
          setAlt("");
        }}
      >
        <label className="text-xs font-medium">
          Image URL
          <Input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="https://…" className="mt-1 h-8 text-xs" />
        </label>
        <label className="text-xs font-medium">
          Alt text <span className="font-normal text-muted-foreground">(what the image shows)</span>
          <Input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Our office in Marrakech" className="mt-1 h-8 text-xs" />
        </label>
        <span className="flex items-center justify-between text-xs font-medium">
          Width
          {seg(width, setWidth, [["small", "Small"], ["medium", "Medium"], ["full", "Full"]])}
        </span>
        <span className="flex items-center justify-between text-xs font-medium">
          Align
          {seg(align, setAlign, [["left", "Left"], ["center", "Center"], ["right", "Right"]])}
        </span>
        <Button type="submit" size="sm" disabled={!ok}>
          Insert image
        </Button>
      </form>
    </ToolbarPopover>
  );
}

function LinkPop({ editor, disabled }: { editor: Editor; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState("");
  const ok = /^(https?:\/\/|mailto:)\S+$/i.test(href.trim());
  return (
    <ToolbarPopover
      label="Link"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setHref((editor.getAttributes("link").href as string | undefined) ?? "");
      }}
      className="w-[calc(var(--aw-px)*280)]"
      trigger={
        <button type="button" aria-label="Link" aria-pressed={editor.isActive("link")} disabled={disabled} onMouseDown={(e) => e.preventDefault()} className={cn(POP_BTN, editor.isActive("link") && "bg-muted text-foreground")}>
          <LinkIcon />
        </button>
      }
    >
      <form
        className="flex flex-col gap-2 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          const url = href.trim();
          if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
          else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
          setOpen(false);
        }}
      >
        <label className="text-xs font-medium">
          Link address
          <Input value={href} onChange={(e) => setHref(e.target.value)} placeholder="https://… or mailto:…" className="mt-1 h-8 text-xs" autoFocus />
        </label>
        <span className="flex gap-1.5">
          <Button type="submit" size="sm" disabled={!ok} className="flex-1">
            Apply
          </Button>
          {editor.isActive("link") && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setOpen(false);
              }}
            >
              Remove
            </Button>
          )}
        </span>
      </form>
    </ToolbarPopover>
  );
}

/** The HTML view: one line per block (easier to read and edit). */
const prettyHtml = (html: string) =>
  html
    .replace(/(<\/(h1|h2|h3|p|ul|ol|li|blockquote|table|thead|tbody|tr|th|td)>|<hr\s*\/?>|<img[^>]*>)/g, "$1\n")
    .replace(/(<(ul|ol|table|tbody|thead|tr|blockquote)[^>]*>)/g, "$1\n")
    .replace(/\n{2,}/g, "\n")
    .trim();

// ---------------- the editor ----------------

/**
 * Owner: the editor card reaches the bottom of the screen (it still grows with long text and the
 * page scrolls). Its top inside the page's scroll box is measured (like the toolbar's offset); the
 * card's min-height = the scroll box's height − that top − `gapRem` (the page's bottom padding,
 * bigger while the save bar shows). Returns [the card's ref callback, its min-height].
 */
export function useFillHeight(gapRem: number) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [minH, setMinH] = useState<number | undefined>(undefined);
  const attach = useCallback((node: HTMLElement | null) => setEl(node), []);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      // The page's scroll box: the inset panel (it scrolls even when short), else the window.
      let sc: HTMLElement | null = el.parentElement;
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const top = sc ? el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop : el.getBoundingClientRect().top + window.scrollY;
      const viewH = sc ? sc.clientHeight : window.innerHeight;
      // Phones: the settings panel is on top, so the editor starts low; it fills one screen
      // under the sticky top bar once scrolled to (the page scrolls anyway).
      const bar = [...document.querySelectorAll("header")].find((h) => getComputedStyle(h).position === "sticky");
      const phone = window.matchMedia("(max-width: 767px)").matches;
      const room = phone ? viewH - (bar?.getBoundingClientRect().height ?? 0) : viewH - top;
      setMinH(Math.max(rem * 20, Math.floor(room - gapRem * rem)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    // What sits above can change height (the panel on phones, the "Saved" line…).
    if (el.parentElement) ro.observe(el.parentElement);
    const page = el.closest("[data-fill-page]");
    if (page) ro.observe(page);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [el, gapRem]);
  return [attach, minH] as const;
}

/** The app's sticky top bar (breadcrumbs) height: the toolbar sticks just under it. */
export function useStickyTop() {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const bar = () => [...document.querySelectorAll("header")].find((e) => getComputedStyle(e).position === "sticky") ?? null;
    const measure = () => setTop(Math.round(bar()?.getBoundingClientRect().height ?? 0));
    measure();
    const ro = new ResizeObserver(measure);
    const h = bar();
    if (h) ro.observe(h);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return top;
}

/**
 * Word-like editor: a sticky toolbar grouped like Word (History | Style | Font marks |
 * Colour | Align | Lists | Insert | HTML), wrapping on phones, over a clean document.
 * `menus` opens a menu from outside (screenshots, tests).
 */
export function RichEditor({
  initial,
  onChange,
  label,
  invalid,
  menus,
  fillGapRem = 1.5,
  simple = false,
  fill = false,
}: {
  initial: JSONContent;
  onChange: (doc: JSONContent) => void;
  label: string;
  invalid?: boolean;
  menus?: { block?: boolean; table?: boolean };
  /** The space kept under the card, in rem (the page padding; more while the save bar shows). */
  fillGapRem?: number;
  /** Reduced mode (product Additional information): Paragraph / Bullet list / Numbered list / Table, bold,
   * italic, link. No colours, headings, images or HTML view; the card does not fill the screen. */
  simple?: boolean;
  /** Reduced mode only: fill the parent's height (a flex column) and scroll inside (product tab mode). */
  fill?: boolean;
}) {
  const stickyTop = useStickyTop();
  const [fillNode, fillMin] = useFillHeight(fillGapRem);
  const fillMinH = simple ? undefined : fillMin;
  const [source, setSource] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(Boolean(menus?.block));
  const [tableOpen, setTableOpen] = useState(Boolean(menus?.table));
  const editor = useEditor({
    extensions: simple ? SIMPLE_EXTENSIONS : EXTENSIONS,
    content: initial,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: simple ? "aw-doc aw-doc-simple" : "aw-doc", "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChange(e.getJSON()),
  });

  const html = source !== null;
  const toHtml = () => editor && setSource(prettyHtml(editor.getHTML()));
  const toEditor = () => {
    if (!editor || source === null) return;
    // Parsed through the editor's schema: anything not allowed is dropped.
    editor.commands.setContent(source, { emitUpdate: true });
    setSource(null);
  };

  if (!editor)
    return (
      <div ref={fillNode} style={{ minHeight: fillMinH }} className={cn("overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card", invalid && "border-destructive")}>
        <EditorToolbarSkeleton />
        <div className="mx-auto flex max-w-[calc(var(--aw-px)*760)] flex-col gap-3 px-12 py-10 max-md:px-4 max-md:py-5">
          <span className="h-7 w-1/2 animate-pulse rounded bg-muted" />
          <span className="h-3 w-full animate-pulse rounded bg-muted" />
          <span className="h-3 w-5/6 animate-pulse rounded bg-muted" />
        </div>
      </div>
    );

  const e = editor;
  const off = html;
  const can = e.can();
  const colour = (e.getAttributes("textStyle").color as string | undefined) ?? null;
  const mark = (e.getAttributes("highlight").color as string | undefined) ?? null;
  if (simple)
    return (
      <div className={cn("flex flex-col rounded-[calc(var(--radius)*1.2)] border bg-card", fill && "min-h-0 flex-1", invalid && "border-destructive")}>
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-x-0.5 gap-y-1 rounded-t-[calc(var(--radius)*1.2)] border-b bg-card px-2 py-1.5">
          <Group label="History">
            <ToolBtn label="Undo" disabled={!can.undo()} onClick={() => e.chain().focus().undo().run()}>
              <Undo2 />
            </ToolBtn>
            <ToolBtn label="Redo" disabled={!can.redo()} onClick={() => e.chain().focus().redo().run()}>
              <Redo2 />
            </ToolBtn>
          </Group>
          <Sep />
          <Group label="Block">
            <BlockMenu editor={e} blocks={SIMPLE_BLOCKS} open={blockOpen} onOpenChange={setBlockOpen} />
          </Group>
          <Sep />
          <Group label="Font">
            <ToolBtn label="Bold" on={e.isActive("bold")} onClick={() => e.chain().focus().toggleBold().run()}>
              <Bold />
            </ToolBtn>
            <ToolBtn label="Italic" on={e.isActive("italic")} onClick={() => e.chain().focus().toggleItalic().run()}>
              <Italic />
            </ToolBtn>
            <LinkPop editor={e} />
          </Group>
          {e.isActive("table") && (
            <>
              <Sep />
              <Group label="Table">
                <TableMenu editor={e} open={tableOpen} onOpenChange={setTableOpen} />
              </Group>
            </>
          )}
        </div>
        <EditorContent editor={e} className={cn("flex min-h-0 flex-1 flex-col", fill && "overflow-y-auto overscroll-contain rounded-b-[calc(var(--radius)*1.2)] [&>.ProseMirror]:flex-1")} />
      </div>
    );
  return (
    <div ref={fillNode} style={{ minHeight: fillMinH }} className={cn("flex flex-col rounded-[calc(var(--radius)*1.2)] border bg-card", invalid && "border-destructive")}>
      <div
        role="toolbar"
        aria-label="Formatting"
        style={{ top: stickyTop }}
        className="sticky z-20 flex flex-wrap items-center gap-x-0.5 gap-y-1 rounded-t-[calc(var(--radius)*1.2)] border-b bg-card/95 px-2 py-1.5 backdrop-blur supports-[backdrop-filter]:bg-card/85"
      >
        <Group label="History">
          <ToolBtn label="Undo" disabled={off || !can.undo()} onClick={() => e.chain().focus().undo().run()}>
            <Undo2 />
          </ToolBtn>
          <ToolBtn label="Redo" disabled={off || !can.redo()} onClick={() => e.chain().focus().redo().run()}>
            <Redo2 />
          </ToolBtn>
        </Group>
        <Sep />
        <Group label="Style">
          <BlockMenu editor={e} disabled={off} open={blockOpen} onOpenChange={setBlockOpen} />
        </Group>
        <Sep />
        <Group label="Font">
          <ToolBtn label="Bold" on={e.isActive("bold")} disabled={off} onClick={() => e.chain().focus().toggleBold().run()}>
            <Bold />
          </ToolBtn>
          <ToolBtn label="Italic" on={e.isActive("italic")} disabled={off} onClick={() => e.chain().focus().toggleItalic().run()}>
            <Italic />
          </ToolBtn>
          <ToolBtn label="Underline" on={e.isActive("underline")} disabled={off} onClick={() => e.chain().focus().toggleUnderline().run()}>
            <UnderlineIcon />
          </ToolBtn>
          <ToolBtn label="Strikethrough" on={e.isActive("strike")} disabled={off} onClick={() => e.chain().focus().toggleStrike().run()}>
            <Strikethrough />
          </ToolBtn>
          <ToolBtn label="Superscript" on={e.isActive("superscript")} disabled={off} onClick={() => e.chain().focus().unsetSubscript().toggleSuperscript().run()}>
            <SupIcon />
          </ToolBtn>
          <ToolBtn label="Subscript" on={e.isActive("subscript")} disabled={off} onClick={() => e.chain().focus().unsetSuperscript().toggleSubscript().run()}>
            <SubIcon />
          </ToolBtn>
          <ToolBtn label="Inline code" on={e.isActive("code")} disabled={off} onClick={() => e.chain().focus().toggleCode().run()}>
            <Code />
          </ToolBtn>
          <ToolBtn label="Clear formatting" disabled={off} onClick={() => e.chain().focus().unsetAllMarks().unsetTextAlign().run()}>
            <RemoveFormatting />
          </ToolBtn>
        </Group>
        <Sep />
        <Group label="Colour">
          <ColourPop label="Text colour" icon={<Baseline />} colours={PALETTE} current={colour} disabled={off} onPick={(c) => e.chain().focus().setColor(c).run()} onClear={() => e.chain().focus().unsetColor().run()} />
          <ColourPop label="Highlight" icon={<Highlighter />} colours={MARKS} current={mark} disabled={off} onPick={(c) => e.chain().focus().setHighlight({ color: c }).run()} onClear={() => e.chain().focus().unsetHighlight().run()} />
        </Group>
        <Sep />
        <Group label="Align">
          {(
            [
              ["left", "Align left", AlignLeft],
              ["center", "Center", AlignCenter],
              ["right", "Align right", AlignRight],
              ["justify", "Justify", AlignJustify],
            ] as const
          ).map(([a, l, Icon]) => (
            <ToolBtn key={a} label={l} on={e.isActive({ textAlign: a })} disabled={off} onClick={() => e.chain().focus().setTextAlign(a).run()}>
              <Icon />
            </ToolBtn>
          ))}
        </Group>
        <Sep />
        <Group label="Lists">
          <ToolBtn label="Outdent" disabled={off || !can.liftListItem("listItem")} onClick={() => e.chain().focus().liftListItem("listItem").run()}>
            <ListIndentDecrease />
          </ToolBtn>
          <ToolBtn label="Indent (a list inside a list)" disabled={off || !can.sinkListItem("listItem")} onClick={() => e.chain().focus().sinkListItem("listItem").run()}>
            <ListIndentIncrease />
          </ToolBtn>
        </Group>
        <Sep />
        <Group label="Insert">
          <TablePicker disabled={off} onPick={(rows, cols) => e.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()} />
          <TableMenu editor={e} open={tableOpen} onOpenChange={setTableOpen} />
          <ImagePop editor={e} disabled={off} />
          <ToolBtn label="Divider" disabled={off} onClick={() => e.chain().focus().setHorizontalRule().run()}>
            <Minus />
          </ToolBtn>
          <LinkPop editor={e} disabled={off} />
        </Group>
        <Sep />
        <Group label="HTML">
          <Tip label={html ? "Back to the editor (the HTML is checked)" : "Show and edit the HTML"}>
            <button
              type="button"
              aria-pressed={html}
              onClick={html ? toEditor : toHtml}
              className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 font-mono text-[calc(var(--aw-px)*12)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-md:h-9", html ? "bg-foreground text-background hover:bg-foreground/90" : "text-muted-foreground hover:text-foreground")}
            >
              <CodeXml className="size-4" />
              HTML
            </button>
          </Tip>
        </Group>
      </div>
      {html ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <p className="border-b bg-muted/40 px-4 py-2 text-[calc(var(--aw-px)*12)] text-muted-foreground">
            HTML view. Only the allowed tags stay: headings, paragraphs, lists, quotes, tables, links, images, colours. Click <b className="font-mono text-foreground">HTML</b> again to go back.
          </p>
          <textarea aria-label="HTML source" spellCheck={false} value={source ?? ""} onChange={(ev) => setSource(ev.target.value)} className="aw-source" />
        </div>
      ) : (
        // The document fills the card (a click anywhere below the text still puts the cursor in it).
        <EditorContent editor={e} className="flex min-h-0 flex-1 flex-col" />
      )}
    </div>
  );
}

/** The toolbar while the editor starts (same height, the groups as bones). */
export function EditorToolbarSkeleton() {
  const bones = [64, 148, 252, 72, 136, 72, 150, 70];
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5">
      {bones.map((w, i) => (
        <span key={i} className="h-8 animate-pulse rounded-md bg-muted max-md:h-9" style={{ width: w }} />
      ))}
    </div>
  );
}
