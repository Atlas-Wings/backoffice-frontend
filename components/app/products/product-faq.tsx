"use client";

import { useEffect, useRef } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FAQ_ANSWER_MAX, FAQ_MAX, FAQ_QUESTION_MAX } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowDown, IconArrowUp, IconFaq, IconMenu, IconPlus, IconTrash } from "./icons";
import { AREA, Card, Err, NOTE, useReorder, type SectionProps } from "./product-fields";
import { newKey, type FaqRow } from "./product-model";
import { Textarea } from "@/components/app/textarea";

// The product page's FAQ (design/product-faq): questions customers often ask, in order.

/** "180/200": only near the limit (from 80%), red over it. */
function Counter({ n, max }: { n: number; max: number }) {
  if (n < max * 0.8) return null;
  return <span className={cn("shrink-0 text-[calc(var(--aw-px)*11)] tabular-nums", n > max ? "text-destructive" : "text-muted-foreground")}>{n}/{max}</span>;
}

const MOVE_BTN = "grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 max-md:size-11";

/**
 * FAQ: one card per item (Question + Answer, the answer grows with its text). Drag the
 * handle to reorder (mouse); ↑ ↓ buttons on phones. The bin removes it. "+ Add question"
 * adds an empty one and focuses it. 20 at most. Like Extras, an empty item shows its errors on Save.
 */
export function FaqSection({ draft, set, issues, changed, bad }: SectionProps & { bad: number }) {
  const list = draft.faqs;
  const order = useReorder(list, (next) => set("faqs", next));
  // The item just added gets the focus once it is on the page.
  const focus = useRef<string | null>(null);
  useEffect(() => {
    if (!focus.current) return;
    const el = document.getElementById(`faq-q-${focus.current}`);
    if (!el) return;
    focus.current = null;
    el.focus();
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  const edit = (key: string, change: Partial<FaqRow>) => set("faqs", (l) => l.map((f) => (f.key === key ? { ...f, ...change } : f)));
  const move = (i: number, by: -1 | 1) =>
    set("faqs", (l) => {
      const j = i + by;
      if (j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const add = () => {
    const key = newKey();
    set("faqs", (l) => [...l, { key, question: "", answer: "" }]);
    focus.current = key;
  };
  const full = list.length >= FAQ_MAX;

  return (
    <Card id="faq" title="FAQ" sub="Questions customers often ask, with your answers. The form shows them in this order." bad={bad} error={issues["section:faq"]}>
      <div className={cn("flex flex-col gap-2.5", changed.has("faq") && "rounded-xl ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {list.length === 0 && (
          <div className="flex flex-col items-center gap-1.5 rounded-[calc(var(--radius)*1.1)] border border-dashed px-4 py-7 text-center">
            <IconFaq className="size-6 text-muted-foreground" />
            <p className="text-[calc(var(--aw-px)*13)] font-medium">No questions yet</p>
            <p className={NOTE}>Add the questions customers often ask.</p>
          </div>
        )}
        {list.map((f, i) => {
          const eq = issues[`faq:${f.key}:question`];
          const ea = issues[`faq:${f.key}:answer`];
          const label = f.question.trim() || `question ${i + 1}`;
          // Only the handle starts a drag (text in the boxes stays selectable); the whole card is a drop place.
          const { draggable, onMouseDown, onDragStart, onDragEnd, ...drop } = order.handlers(i);
          return (
            <div
              key={f.key}
              data-drag-row
              {...drop}
              className={cn("flex gap-2.5 rounded-[calc(var(--radius)*1.1)] border bg-card py-3 pr-2 pl-3 max-md:flex-col max-md:pr-3", (eq || ea) && "border-destructive/50", order.over === i && "ring-3 ring-primary/40")}
            >
              <span draggable={draggable} onMouseDown={onMouseDown} onDragStart={onDragStart} onDragEnd={onDragEnd} className="flex shrink-0 cursor-grab items-center gap-2 self-start pt-1.5 max-md:hidden">
                <IconMenu aria-hidden className="size-3.5 text-muted-foreground/60" />
                <span className="grid size-6 place-items-center rounded-md bg-muted text-[calc(var(--aw-px)*12)] font-semibold tabular-nums">{i + 1}</span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <label htmlFor={`faq-q-${f.key}`} className="text-[calc(var(--aw-px)*12)] text-muted-foreground">
                      <span className="mr-1.5 font-semibold text-foreground tabular-nums md:hidden">{i + 1}.</span>
                      Question
                    </label>
                    <Counter n={f.question.trim().length} max={FAQ_QUESTION_MAX} />
                  </span>
                  <Input
                    id={`faq-q-${f.key}`}
                    value={f.question}
                    maxLength={FAQ_QUESTION_MAX + 20}
                    placeholder="e.g. Is lunch included?"
                    onChange={(e) => edit(f.key, { question: e.target.value.replace(/\n/g, " ") })}
                    aria-invalid={eq ? true : undefined}
                    aria-describedby={eq ? `faq-q-${f.key}-error` : undefined}
                  />
                  {eq && <Err id={`faq-q-${f.key}-error`} text={eq} />}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <label htmlFor={`faq-a-${f.key}`} className="text-[calc(var(--aw-px)*12)] text-muted-foreground">
                      Answer
                    </label>
                  </span>
                  <Textarea
                    id={`faq-a-${f.key}`}
                    rows={2}
                    value={f.answer}
                    maxLength={FAQ_ANSWER_MAX}
                    placeholder="e.g. Yes, a traditional lunch in a Berber village."
                    onChange={(e) => edit(f.key, { answer: e.target.value })}
                    aria-invalid={ea ? true : undefined}
                    aria-describedby={ea ? `faq-a-${f.key}-error` : undefined}
                    // Grows with the text (up to a limit, then it scrolls).
                    className={cn(AREA, "field-sizing-content max-h-72 min-h-16 resize-none")}
                  />
                  {ea && <Err id={`faq-a-${f.key}-error`} text={ea} />}
                </span>
              </div>
              <span className="flex shrink-0 gap-1 self-start max-md:self-stretch max-md:border-t max-md:pt-2 max-md:[&>*]:flex-1">
                <button type="button" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(i, -1)} className={cn(MOVE_BTN, "md:hidden")}>
                  <IconArrowUp className="size-4" />
                </button>
                <button type="button" aria-label={`Move ${label} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)} className={cn(MOVE_BTN, "md:hidden")}>
                  <IconArrowDown className="size-4" />
                </button>
                <Tip label="Remove this question">
                  <button type="button" aria-label={`Remove ${label}`} onClick={() => set("faqs", (l) => l.filter((x) => x.key !== f.key))} className={MOVE_BTN}>
                    <IconTrash className="size-4" />
                  </button>
                </Tip>
              </span>
            </div>
          );
        })}
        <span className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={full} onClick={add}>
            <IconPlus />
            Add question
          </Button>
          {full && <span className={NOTE}>{FAQ_MAX} questions at most. Remove one to add another.</span>}
        </span>
      </div>
    </Card>
  );
}

/** The FAQ section in the page's loader: the title row and 2 items. */
export function FaqSkeleton() {
  return (
    <div>
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-2">
          <Bone w={16} h={16} r={4} />
          <Bone w={40} h={13} />
        </span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </span>
      <div className="mt-5 flex flex-col gap-2.5">
        {[0, 1].map((i) => (
          <span key={i} className="flex gap-2.5 rounded-[calc(var(--radius)*1.1)] border py-3 pr-2 pl-3">
            <Bone w={24} h={24} r={6} className="max-md:hidden" />
            <span className="flex flex-1 flex-col gap-2">
              <Bone w={60} h={9} />
              <Bone w="100%" h={32} r={8} />
              <Bone w={50} h={9} />
              <Bone w="100%" h={64} r={8} />
            </span>
            <Bone w={32} h={32} r={6} className="max-md:hidden" />
          </span>
        ))}
        <Bone w={120} h={28} r={6} />
      </div>
    </div>
  );
}
