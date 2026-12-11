"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconCalendar } from "@/components/app/data-table/dt-icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconChevronLeft, IconChevronRight, IconLoadError, IconRefresh } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { Tip, useTooltipsOn } from "@/components/app/tip";
import { dayAndTime, fullDay } from "@/components/app/users/cells";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { BONE, CHIP, LockNote, Row, Section, TEXT_BONE, VALUE, VALUE_SIDE } from "../general/parts";
import { PAGE_DESCRIPTION, PAGE_TITLE, type AccountRow } from "./account-parts";
import {
  buildYear,
  dayKey,
  failedText,
  longDay,
  monthStarts,
  MONTHS,
  quarter,
  shortDate,
  SIGN_INS_PATH,
  signInsText,
  sinceText,
  yearRange,
  type Cell,
  type SignIns,
} from "./sign-ins";
import "./heatmap.css";

// Settings › Account v3 (design/account/v3/SPEC.md): Your details (2/3) + At a glance
// (1/3, option B, same height), then Sign-in activity: the whole calendar year.

type Load = { s: "loading" } | { s: "ok"; data: SignIns } | { s: "error" };
const LOADING: Load = { s: "loading" };

export function AccountView({
  rows,
  today,
  initialYear,
  loading = false,
}: {
  rows: AccountRow[];
  /** Today in Casablanca, "2026-12-02" (from the server, so the first paint matches). */
  today: string;
  initialYear?: number;
  /** The route's loader: everything as bones, nothing asked. */
  loading?: boolean;
}) {
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(Math.min(initialYear ?? thisYear, thisYear));
  const [loads, setLoads] = useState<Record<number, Load>>({});
  const [retry, setRetry] = useState(0);

  // The card is always this year; the grid is the shown year. First load: one request.
  useEffect(() => {
    if (loading) return;
    let alive = true;
    for (const y of new Set([thisYear, year])) {
      if (loads[y]) continue;
      api<SignIns>(`${SIGN_INS_PATH}?${yearRange(y)}`).then(
        (data) => alive && setLoads((l) => ({ ...l, [y]: { s: "ok", data } })),
        () => alive && setLoads((l) => ({ ...l, [y]: { s: "error" } }))
      );
    }
    return () => {
      alive = false;
    };
    // `loads` is read, not watched: a new answer must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, thisYear, retry, loading]);

  const again = () => {
    setLoads((l) => Object.fromEntries(Object.entries(l).filter(([, v]) => v.s !== "error")));
    setRetry((r) => r + 1);
  };
  const card = loading ? LOADING : (loads[thisYear] ?? LOADING);
  const shown = loading ? LOADING : (loads[year] ?? LOADING);
  const joinedAt = card.s === "ok" ? card.data.joinedAt : shown.s === "ok" ? shown.data.joinedAt : null;
  const joined = joinedAt ? dayKey(new Date(joinedAt)) : null;

  function go(next: number) {
    setYear(next);
    // Back / refresh keep the year (SPEC §1).
    const url = new URL(window.location.href);
    if (next === thisYear) url.searchParams.delete("year");
    else url.searchParams.set("year", String(next));
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <div className="pb-4" aria-busy={loading || undefined}>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      {/* Details set the row height; the card fills exactly that height. < 1100px: one column. */}
      <div className="mb-[calc(var(--aw-section-gap)*0.8)] grid items-stretch gap-x-8 gap-y-5 min-[1100px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] [&>section]:mb-0">
        <Details rows={rows} loading={loading} />
        <Glance load={card} year={thisYear} today={today} onRetry={again} />
      </div>
      <Activity
        load={shown}
        year={year}
        today={today}
        joined={joined}
        canPrev={!loading && joined !== null && year > Number(joined.slice(0, 4))}
        canNext={!loading && year < thisYear}
        onYear={go}
        onRetry={again}
      />
    </div>
  );
}

// ---------- Your details ----------

function Details({ rows, loading }: { rows: AccountRow[]; loading: boolean }) {
  return (
    <Section id="details" title="Your details">
      {rows.map((row) => (
        <Row key={row.label} label={row.label} help={row.help}>
          <div className={VALUE_SIDE}>
            {row.chip ? (
              <span className={cn(CHIP, loading && cn(BONE, "border-transparent text-transparent select-none"))}>
                {row.chip.role}
                {row.chip.fleet && <span className={cn(!loading && "text-muted-foreground")}>&nbsp;·&nbsp;{row.chip.fleet}</span>}
              </span>
            ) : loading ? (
              <span className={cn(VALUE, "block w-fit min-w-0 truncate")}>
                <span className={TEXT_BONE}>{row.value}</span>
              </span>
            ) : (
              <Truncate text={row.value} className={cn(VALUE, "w-fit")} />
            )}
            {row.lock && <LockNote text={row.lock} />}
          </div>
        </Row>
      ))}
    </Section>
  );
}

// ---------- At a glance (option B: 2 × 2 small stats + "Joined" footer) ----------

const TITLE_LINE = "flex items-center gap-3";
const H2 = "text-sm font-semibold whitespace-nowrap";
const SMALL = "text-[calc(var(--aw-px)*11)] text-muted-foreground";

/** A value while loading: the words kept, invisible, on a bone (same size). */
function V({ loading, text, children }: { loading: boolean; text: string; children?: ReactNode }) {
  return loading ? <span className={TEXT_BONE}>{text}</span> : <>{children ?? text}</>;
}

function lastText(at: string): string {
  const { day, time } = dayAndTime(at);
  return `${day === "Today" || day === "Yesterday" ? day : fullDay(at)}, ${time}`;
}

function Glance({ load, year, today, onRetry }: { load: Load; year: number; today: string; onRetry: () => void }) {
  const loading = load.s === "loading";
  const d = load.s === "ok" ? load.data : null;
  const last = d?.last ?? null;
  const lastSub = last ? [last.device, last.ip].filter(Boolean).join(" · ") : "";
  const failed = d?.totals.failed ?? 0;
  const joinedKey = d ? dayKey(new Date(d.joinedAt)) : null;
  const cells: { label: string; value: ReactNode; bone: string; sub: string }[] = [
    { label: "Days with a sign-in", value: String(d?.totals.daysWithSignIn ?? 0), bone: "213", sub: "this year" },
    { label: "Sign-ins", value: String(d?.totals.signIns ?? 0), bone: "430", sub: "this year" },
    { label: "Last sign-in", value: last ? lastText(last.at) : "Not yet", bone: "Today, 09:12", sub: lastSub },
    {
      label: "Failed tries",
      value:
        failed > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-destructive">
            <i aria-hidden className="size-[calc(var(--aw-px)*7)] rounded-full bg-destructive" />
            {failed}
          </span>
        ) : (
          "0"
        ),
      bone: "9",
      sub: "this year",
    },
  ];
  return (
    <section aria-labelledby="glance-title" className="flex min-w-0 flex-col min-[1100px]:[contain:size]">
      <div className={TITLE_LINE}>
        <h2 id="glance-title" className={H2}>
          At a glance
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground tabular-nums">{year}</span>
      </div>
      {load.s === "error" ? (
        <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-1.5 py-6 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
          <IconLoadError className="size-6 text-destructive" />
          Could not load.
          <Button variant="outline" size="sm" onClick={onRetry}>
            <IconRefresh />
            Try again
          </Button>
        </div>
      ) : (
        <>
          <dl className="mt-3.5 grid flex-1 grid-cols-2 grid-rows-2 border-y">
            {cells.map((c, i) => (
              <div
                key={c.label}
                className={cn(
                  "flex min-w-0 flex-col justify-center gap-0.5 py-1.5 pr-3.5 max-[1099px]:py-3",
                  i % 2 === 1 && "border-l pl-4",
                  i >= 2 && "border-t"
                )}
              >
                <dt className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{c.label}</dt>
                <dd className="text-[calc(var(--aw-px)*17)] font-[650] tracking-[-0.01em] whitespace-nowrap tabular-nums">
                  <V loading={loading} text={c.bone}>
                    {c.value}
                  </V>
                </dd>
                {c.sub && !loading && <Truncate text={c.sub} className={SMALL} />}
                {loading && c.label === "Last sign-in" && (
                  <span className={cn(SMALL, "truncate")}>
                    <span className={TEXT_BONE}>Edge on Windows · 105.66.12.40</span>
                  </span>
                )}
                {loading && c.label !== "Last sign-in" && <span className={SMALL}>{c.sub}</span>}
              </div>
            ))}
          </dl>
          <p className="flex min-w-0 items-center gap-1.5 pt-2.5 text-xs font-medium">
            <IconCalendar linear className="size-[calc(var(--aw-px)*13)] text-muted-foreground" />
            <span className="truncate">
              <V loading={loading} text="Joined 12 Mar 2025 · 1 year 9 months ago">
                {joinedKey && (
                  <>
                    Joined {joinedKey === today ? "today" : shortDate(joinedKey)}
                    {joinedKey !== today && <span className="font-normal text-muted-foreground"> · {sinceText(joinedKey, today)}</span>}
                  </>
                )}
              </V>
            </span>
          </p>
        </>
      )}
    </section>
  );
}

// ---------- Sign-in activity ----------

function Activity({
  load,
  year,
  today,
  joined,
  canPrev,
  canNext,
  onYear,
  onRetry,
}: {
  load: Load;
  year: number;
  today: string;
  joined: string | null;
  canPrev: boolean;
  canNext: boolean;
  onYear: (year: number) => void;
  onRetry: () => void;
}) {
  const d = load.s === "ok" ? load.data : null;
  const cells = useMemo(() => buildYear(year, today, joined, d?.days ?? null), [year, today, joined, d]);
  const empty = d !== null && d.days.length === 0 && !d.last;
  const summary = !d
    ? null
    : empty
      ? "No sign-ins yet"
      : `${d.totals.daysWithSignIn} ${d.totals.daysWithSignIn === 1 ? "day" : "days"} · ${signInsText(d.totals.signIns)} · ${failedText(d.totals.failed)}`;
  const bones = load.s === "loading";
  const error = load.s === "error";
  const before = cells.some((c) => c.kind === "before");

  return (
    <section aria-labelledby="activity-title" className="aw-hm">
      <div className="flex items-center gap-3 max-md:flex-wrap max-md:gap-y-1">
        <h2 id="activity-title" className={H2}>
          Sign-in activity
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border max-md:hidden" />
        {summary && <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums max-md:order-3 max-md:basis-full">{summary}</span>}
        <span role="group" aria-label="Year" className="inline-flex items-center gap-1.5 max-md:ml-auto">
          <Tip label={`Show ${year - 1}`}>
            <Button variant="outline" size="icon-sm" className="size-7" aria-label={`Show ${year - 1}`} disabled={!canPrev || bones} onClick={() => onYear(year - 1)}>
              <IconChevronLeft className="size-3.5" />
            </Button>
          </Tip>
          <span aria-live="polite" className="min-w-10 text-center text-[calc(var(--aw-px)*13)] font-semibold tabular-nums">
            {year}
          </span>
          <Tip label={`Show ${year + 1}`}>
            <Button variant="outline" size="icon-sm" className="size-7" aria-label={`Show ${year + 1}`} disabled={!canNext || bones} onClick={() => onYear(year + 1)}>
              <IconChevronRight className="size-3.5" />
            </Button>
          </Tip>
        </span>
      </div>

      {/* Owner: the heat map on the left, the signals on the right (no centring), both inset from the title line; phone: stacked, same inset. */}
      <div className="relative flex items-start justify-between gap-6 pt-4 max-md:block">
        <div className={cn("relative ml-4 flex-none", error && "invisible")}>
          <div className="max-md:hidden">
            <Grid cells={cells} year={year} bones={bones} />
          </div>
          <div className="flex flex-col gap-3.5 md:hidden">
            {[0, 1, 2, 3].map((q) => (
              <div key={q}>
                <p className="mb-1.5 text-xs font-semibold">
                  {MONTHS[q * 3]} – {MONTHS[q * 3 + 2]}
                </p>
                <Grid cells={quarter(cells, q)} year={year} bones={bones} />
              </div>
            ))}
          </div>
          {empty && (
            <div className="absolute inset-[0_0_calc(var(--aw-px)*20)_calc(var(--aw-px)*38)] flex flex-col items-center justify-center gap-1 bg-[color-mix(in_oklab,var(--background)_70%,transparent)] text-center text-[calc(var(--aw-px)*12.5)] max-md:inset-0">
              <IconCalendar className="mb-1 size-6 text-muted-foreground" />
              <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">No sign-ins yet</b>
              <span className="text-muted-foreground">Your sign-ins will show here, one square per day.</span>
            </div>
          )}
        </div>
        <Legend before={before} className={cn("mr-4 max-md:ml-4", error && "invisible")} />
        {error && (
          <div role="alert" className="absolute inset-[calc(var(--aw-px)*16)_0_0] flex flex-col items-center justify-center gap-1 text-center text-[calc(var(--aw-px)*12.5)]">
            <IconLoadError className="mb-1 size-8 text-destructive" />
            <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load your sign-ins</b>
            <p className="mb-2 text-muted-foreground">The server did not answer.</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <IconRefresh />
              Try again
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Legend({ before, className }: { before: boolean; className?: string }) {
  const item = (k: string, text: string) => (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className="aw-hm-lg" data-k={k} />
      {text}
    </span>
  );
  return (
    <div className={cn("flex flex-col gap-2 pt-0.5 text-[calc(var(--aw-px)*11.5)] text-muted-foreground max-md:mt-1 max-md:flex-row max-md:flex-wrap max-md:gap-x-4 max-md:gap-y-1.5", className)}>
      {item("ok", "Signed in")}
      {item("failed", "Only failed tries")}
      {item("none", "No sign-in")}
      {item("today", "Today")}
      {before && item("before", "Before you joined")}
    </div>
  );
}

const tipText = (c: Cell, year: number) =>
  c.kind === "before" ? `${longDay(c, year)} · before you joined` : `${longDay(c, year)} · ${signInsText(c.ok)} · ${failedText(c.failed)}`;
const hasTip = (c: Cell) => c.kind !== "out" && c.kind !== "future";

/** One grid of weeks (a year, or a quarter on phones), with one tooltip. */
function Grid({ cells, year, bones }: { cells: Cell[]; year: number; bones: boolean }) {
  const tooltips = useTooltipsOn();
  const gridRef = useRef<HTMLDivElement>(null);
  const weeks = cells.length / 7;
  // The keyboard stop: today if it is here, else the last day that has a tooltip.
  const home = useMemo(() => {
    const t = cells.findIndex((c) => c.today);
    if (t >= 0) return t;
    for (let i = cells.length - 1; i >= 0; i--) if (hasTip(cells[i])) return i;
    return 0;
  }, [cells]);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  // The open tooltip: its day and where the square is (read in the event, not in render).
  const [tipAt, setTipAt] = useState<{ i: number; x: number; y: number; w: number } | null>(null);
  const tip = tipAt?.i ?? null;
  const show = (i: number, el: HTMLElement) => setTipAt({ i, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth });
  const setTip = (i: null) => setTipAt(i);
  const stop = focusAt !== null && focusAt < cells.length && hasTip(cells[focusAt]) ? focusAt : home;

  function move(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (!step) {
      if (e.key === "Escape") setTip(null);
      return;
    }
    e.preventDefault();
    let i = stop + step;
    while (i >= 0 && i < cells.length && !hasTip(cells[i])) i += step;
    if (i < 0 || i >= cells.length) return;
    setFocusAt(i);
    gridRef.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.focus();
  }

  // The tooltip sits left of the square, centred on it; near the left edge it flips right.
  const tipCell = tip !== null && !bones && tooltips ? cells[tip] : null;
  const pos = tipAt;

  return (
    <div className="flex gap-2">
      <div aria-hidden className="aw-hm-days pb-5 text-[calc(var(--aw-px)*10)] text-muted-foreground">
        {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
          <span key={i} className="flex items-center leading-none">
            {d}
          </span>
        ))}
      </div>
      <div className="flex-none">
        <div
          ref={gridRef}
          role="group"
          aria-label={`Sign-ins in ${year}, one square per day. Use the arrow keys to move between days.`}
          className="aw-hm-grid relative"
          style={{ gridTemplateColumns: `repeat(${weeks}, var(--cell))` }}
          onKeyDown={move}
          onMouseLeave={() => setTip(null)}
        >
          {cells.map((c, i) => {
            const tipped = hasTip(c);
            return (
              <span
                key={c.key + i}
                data-i={i}
                data-k={bones && tipped ? "bone" : c.kind}
                data-today={c.today || undefined}
                data-on={(tipCell && tip === i) || undefined}
                className="aw-hm-c"
                tabIndex={tipped && !bones ? (i === stop ? 0 : -1) : undefined}
                role={tipped && !bones ? "img" : undefined}
                aria-label={tipped && !bones ? tipText(c, year) : undefined}
                title={tipped && !bones && !tooltips ? tipText(c, year) : undefined}
                onMouseEnter={tipped && !bones ? (e) => show(i, e.currentTarget) : undefined}
                onFocus={
                  tipped && !bones
                    ? (e) => {
                        setFocusAt(i);
                        show(i, e.currentTarget);
                      }
                    : undefined
                }
                onBlur={() => setTip(null)}
                onClick={tipped && !bones ? (e) => (tip === i ? setTip(null) : show(i, e.currentTarget)) : undefined}
              />
            );
          })}
          {tipCell && pos && (
            <span
              role="tooltip"
              className="pointer-events-none absolute z-10 flex min-w-[calc(var(--aw-px)*170)] flex-col gap-[calc(var(--aw-px)*3)] rounded-(--radius) bg-foreground px-2.5 py-2 text-[calc(var(--aw-px)*11.5)] whitespace-nowrap text-background shadow-lg"
              style={
                pos.x > 190
                  ? { left: pos.x - 8, top: pos.y + pos.w / 2, transform: "translate(-100%, -50%)" }
                  : { left: pos.x + pos.w + 8, top: pos.y + pos.w / 2, transform: "translateY(-50%)" }
              }
            >
              <b className="font-semibold">{longDay(tipCell, year)}</b>
              {tipCell.kind === "before" ? (
                <span>Before you joined</span>
              ) : (
                <>
                  <span className="flex items-center gap-1.5">
                    <i className="aw-hm-lg" data-k="ok" />
                    {signInsText(tipCell.ok)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="aw-hm-lg" data-k="failed" />
                    {failedText(tipCell.failed)}
                  </span>
                </>
              )}
            </span>
          )}
        </div>
        <div aria-hidden className="relative mt-1.5 h-3.5 text-[calc(var(--aw-px)*10.5)] text-muted-foreground">
          {monthStarts(cells).map((m) => (
            <span key={m.month} className="absolute top-0" style={{ left: `calc(${m.week} * (var(--cell) + var(--gap)))` }}>
              {MONTHS[m.month]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
