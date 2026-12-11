"use client";

import type { JSONContent } from "@tiptap/react";
import { RichEditor } from "@/components/app/legal/rich-editor";
import { cn } from "@/lib/utils";
import { Card, type SectionProps } from "./product-fields";

// Additional information (design/option-schedule-people-info §3): the Legal editor in its reduced mode
// (Paragraph / Bullet list / Numbered list / Table, bold, italic, link). The server makes the html.

const EMPTY: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

export function AdditionalInfoSection({ draft, set, issues, changed }: SectionProps) {
  const err = issues["section:additional"];
  return (
    <Card id="additional" title="Additional information" sub="Anything else the traveler should know, shown on the form. Lists and tables are fine." bad={err ? 1 : 0} error={err}>
      <div className={cn(changed.has("additional") && "rounded-[calc(var(--radius)*1.2)] ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <RichEditor simple initial={(draft.additionalInfo as JSONContent | null) ?? EMPTY} onChange={(doc) => set("additionalInfo", doc as Record<string, unknown>)} label="Additional information" invalid={Boolean(err)} />
      </div>
    </Card>
  );
}
