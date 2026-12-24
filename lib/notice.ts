// "Minimum notice" in hours OR days (owner). The backend keeps minNoticeHours (0 to 720);
// the page shows days when the value is a whole number of days (24 h or more), else hours.

export type NoticeUnit = "hours" | "days";

/** The backend's limit for minNoticeHours (FormSettingsService / transfer settings). */
export const NOTICE_MAX_HOURS = 720;

export const NOTICE_UNIT_OPTIONS: { value: NoticeUnit; label: string }[] = [
  { value: "hours", label: "Hours" },
  { value: "days", label: "Days" },
];

/** Saved hours → what the field shows: 48 → "2" days, 30 → "30" hours, 0 → "0" hours. */
export function noticeFromHours(hours: number): { value: string; unit: NoticeUnit } {
  return hours >= 24 && hours % 24 === 0 ? { value: String(hours / 24), unit: "days" } : { value: String(hours), unit: "hours" };
}

/** What the field holds → hours to save (NaN when it is not a whole number). */
export function noticeHours(value: string, unit: NoticeUnit): number {
  return /^\d+$/.test(value.trim()) ? Number(value) * (unit === "days" ? 24 : 1) : NaN;
}

/** The highest number the field takes in this unit: 720 hours or 30 days. */
export const noticeMax = (unit: NoticeUnit) => (unit === "days" ? Math.floor(NOTICE_MAX_HOURS / 24) : NOTICE_MAX_HOURS);

/** The field's problem in its own unit ("… from 0 to 30 days."), or null. */
export function noticeProblem(value: string, unit: NoticeUnit): string | null {
  const n = /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  const max = noticeMax(unit);
  return n >= 0 && n <= max ? null : `Enter a whole number from 0 to ${max} ${unit}.`;
}

/** For "is it changed?": the same number of hours counts as no change (24 hours = 1 day). */
export const noticeKey = (value: string, unit: NoticeUnit) => {
  const h = noticeHours(value, unit);
  return Number.isNaN(h) ? `typed:${value}:${unit}` : String(h);
};
