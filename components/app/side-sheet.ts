// Every side sheet in the app (owner): 40% of the screen on desktop, at least 480px,
// never wider than the screen. Phones use a bottom sheet instead.
// Use it on <SheetContent side="right" className={SIDE_SHEET_WIDTH}>, so new sheets match.
export const SIDE_SHEET_WIDTH = "data-[side=right]:w-[max(40vw,calc(var(--aw-px)*480))] data-[side=right]:max-w-[calc(100vw-2rem)] data-[side=right]:sm:max-w-[calc(100vw-2rem)]";
