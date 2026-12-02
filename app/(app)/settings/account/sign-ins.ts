// Sign-in activity (Settings › Account, design/account/v3/SPEC.md):
// GET /api/me/sign-ins?from=YYYY-01-01&to=YYYY-12-31, days in Africa/Casablanca.

export type SignInDay = { date: string; ok: number; failed: number };
export type SignIns = {
  from: string;
  to: string;
  /** Only days with something. */
  days: SignInDay[];
  totals: { daysWithSignIn: number; signIns: number; failed: number };
  /** The latest sign-in ever (null: none yet). */
  last: { at: string; device: string | null; userAgent: string | null; ip: string | null } | null;
  joinedAt: string;
};

export const SIGN_INS_PATH = "/me/sign-ins";
export const yearRange = (year: number) => `from=${year}-01-01&to=${year}-12-31`;

const ZONE = "Africa/Casablanca";
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });
/** "2026-12-02": the day in Casablanca. */
export const dayKey = (d: Date) => keyFmt.format(d);

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type CellKind = "out" | "future" | "before" | "none" | "ok" | "failed";
export type Cell = { key: string; month: number; day: number; weekday: number; kind: CellKind; ok: number; failed: number; today: boolean };

/** Calendar maths on plain days (UTC dates, so no daylight-saving surprises). */
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

/**
 * One calendar year in Monday-first weeks (columns of 7). Days outside the year are
 * "out" (not drawn); after today "future"; before joining "before".
 */
export function buildYear(year: number, today: string, joined: string | null, days: SignInDay[] | null): Cell[] {
  const byDay = new Map((days ?? []).map((d) => [d.date, d]));
  const jan1 = utc(year, 0, 1);
  const start = utc(year, 0, 1 - ((jan1.getUTCDay() + 6) % 7));
  const dec31 = utc(year, 11, 31);
  const end = utc(year, 11, 31 + (6 - ((dec31.getUTCDay() + 6) % 7)));
  const cells: Cell[] = [];
  for (let d = start; d <= end; d = utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)) {
    const key = isoOf(d);
    const hit = byDay.get(key);
    const ok = hit?.ok ?? 0;
    const failed = hit?.failed ?? 0;
    const kind: CellKind =
      d.getUTCFullYear() !== year
        ? "out"
        : key > today
          ? "future"
          : joined && key < joined
            ? "before"
            : ok
              ? "ok"
              : failed
                ? "failed"
                : "none";
    cells.push({ key, month: d.getUTCMonth(), day: d.getUTCDate(), weekday: (d.getUTCDay() + 6) % 7, kind, ok, failed, today: key === today });
  }
  return cells;
}

/** The first week (column) of each month, for the labels under the grid. */
export function monthStarts(cells: Cell[]): { month: number; week: number }[] {
  const out: { month: number; week: number }[] = [];
  for (let w = 0; w * 7 < cells.length; w++) {
    const first = cells.slice(w * 7, w * 7 + 7).find((c) => c.kind !== "out" && c.day === 1);
    if (first) out.push({ month: first.month, week: w });
    else if (w === 0) {
      const c = cells.slice(0, 7).find((x) => x.kind !== "out");
      if (c) out.push({ month: c.month, week: 0 });
    }
  }
  return out;
}

/** The weeks of one quarter (phone), other days blanked. */
export function quarter(cells: Cell[], q: number): Cell[] {
  const first = cells.findIndex((c) => c.kind !== "out" && c.month === q * 3);
  let last = -1;
  cells.forEach((c, i) => {
    if (c.kind !== "out" && c.month === q * 3 + 2) last = i;
  });
  const from = Math.floor(first / 7) * 7;
  const to = (Math.floor(last / 7) + 1) * 7;
  return cells.slice(from, to).map((c) => (c.kind !== "out" && Math.floor(c.month / 3) !== q ? { ...c, kind: "out" } : c));
}

/** "Tue 20 Oct 2026". */
export function longDay(c: Cell, year: number): string {
  return `${WEEKDAYS[c.weekday]} ${c.day} ${MONTHS[c.month]} ${year}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const signInsText = (n: number) => plural(n, "sign-in", "sign-ins");
export const failedText = (n: number) => plural(n, "failed try", "failed tries");

/** "1 year 9 months ago", "3 months ago", "Today". */
export function sinceText(fromKey: string, todayKey: string): string {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  let months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  if (months <= 0) {
    const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
    return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
  }
  const years = Math.floor(months / 12);
  months %= 12;
  const parts = [years ? plural(years, "year", "years") : "", months ? plural(months, "month", "months") : ""].filter(Boolean);
  return `${parts.join(" ")} ago`;
}

/** "12 Mar 2025". */
export function shortDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
