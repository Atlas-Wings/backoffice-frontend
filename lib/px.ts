// The app's size unit (owner, 2026-12-11): every design size in px follows the app scale.
// --aw-px is 1/16 rem (html is 90%), and the floating layers set it smaller
// (globals.css, .aw-layer). For sizes given in JS: inline styles, column widths, bones.
// Sizes MEASURED from the page (getBoundingClientRect, clientWidth) stay plain px.

/** A design size: sp(30) = "calc(var(--aw-px) * 30)". */
export const sp = (n: number) => `calc(var(--aw-px) * ${n})`;

/** A CSS size value: a number or "124px" becomes sp(…); "15%", "auto"… stay as they are. */
export function spCss<T extends string | number | undefined>(value: T): T | string {
  if (typeof value === "number") return sp(value);
  if (typeof value === "string") {
    const m = /^(-?\d+(?:\.\d+)?)px$/.exec(value.trim());
    if (m) return sp(Number(m[1]));
  }
  return value;
}
