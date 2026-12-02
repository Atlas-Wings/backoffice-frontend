import { IconInfo } from "@/components/app/icons";

// Shared by the page and its loader (design/configuration/SPEC.md §7).

export const PAGE_TITLE = "Form settings";
export const PAGE_DESCRIPTION = "Settings for every booking form on book.atlaswings.ma.";

/**
 * GET /api/config/form-settings. PUT sends the full settings:
 * {"version": 1, "whatsappNote": {"text": "..."}} (text 1 to 300 characters).
 */
export type FormSettings = {
  version: number;
  /** The note under the phone field: always shown, only the text can change. */
  whatsappNote: { enabled: boolean; text: string };
  updatedAt: string | null;
  updatedBy: { id: string; displayName: string | null } | null;
};
export const FORMAT_VERSION = 1;
export const API_PATH = "/config/form-settings";

export const NOTE_MAX = 300;
export const NOTE_ROW = {
  label: "Note under the phone field",
  help: "Every form shows it under the phone number. Only the text can change.",
  lock: "Always shown",
};
/** The note box and the preview: the same height in the page and the loader. */
export const NOTE_BOX = "h-[92px]";
export const PREVIEW_PHONE = "+212 6 12 34 56 78";

/** "Changes apply to all forms at once…" (CFG-20, 21, 22). */
export function ApplyNote() {
  return (
    <p className="mb-6 flex items-center gap-2 rounded-(--radius) border bg-muted/60 px-3 py-2.5 text-[12.5px]">
      <IconInfo className="size-4 flex-none text-blue-600 dark:text-blue-400" />
      <span>
        Changes apply to <b className="font-semibold">all forms at once</b> when you save. Requests already received never change.
      </span>
    </p>
  );
}

export const MORE_LATER = "More booking form settings will come here.";
