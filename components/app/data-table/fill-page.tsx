import type { ReactNode } from "react";
import { InlineScript } from "@/components/app/theme-sync";
import { FillFlag } from "./fill-flag";
import "./fill.css";

/**
 * Wrap a table page in this: the page fills the content panel's height and
 * never scrolls; the table card takes the space left under the header and
 * the toolbar, and only its rows scroll (see fill.css).
 */
export function FillPage({ children }: { children: ReactNode }) {
  return (
    <div data-aw-fill className="flex min-h-0 flex-1 flex-col pb-4 md:pb-6">
      {/* First page load: set the flag before paint (FillFlag keeps it right after that). */}
      <InlineScript html={`document.documentElement.setAttribute("data-aw-fill-on","")`} />
      <FillFlag />
      {children}
    </div>
  );
}
