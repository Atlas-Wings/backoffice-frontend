// Every side sheet in the app (owner, 2026-12-12): 45% of the screen on desktop, at least
// 28rem and at most 56rem, full width on phones. The rule now lives in components/ui/sheet.tsx
// (every <SheetContent side="right"> gets it); this stays empty so older call sites keep working.
export const SIDE_SHEET_WIDTH = "";
