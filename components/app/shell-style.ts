// The app shell's sidebar styles (Settings › General › Sidebar, design/general/SPEC-v3.md §4).
// The preference value comes from lib/preferences.ts; anything unknown (old Glass, Dual) shows Inset.

export const SHELL_STYLES = ["inset", "flush", "floating", "lined"] as const;
export type ShellStyle = (typeof SHELL_STYLES)[number];

export function shellStyle(value: string | undefined): ShellStyle {
  return (SHELL_STYLES as readonly string[]).includes(value ?? "") ? (value as ShellStyle) : "inset";
}

/** The shadcn <Sidebar variant> each style is built on. */
export const SHELL_VARIANT: Record<ShellStyle, "inset" | "sidebar" | "floating"> = {
  inset: "inset",
  flush: "sidebar",
  floating: "floating",
  lined: "sidebar",
};

/**
 * Active item marker: the 2px accent line on the left of the selected sub-item.
 * Shown only when <html data-marker="on"> (the setting is off by default).
 */
export const MARKER = "[:root[data-marker=on]_&]:data-active:shadow-[inset_calc(var(--aw-px)*2)_0_0_var(--brand)]";
