import { groupSessions, startOfDay, type Totals, totals } from "./aggregate.js";
import { costOf } from "./pricing.js";
import type { UsageRecord } from "./scan.js";

const DAY_MS = 86_400_000;

/** Share of each token kind over all tokens; zeros when there are none. */
export interface TokenMix {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface UsageStats {
  totals: Totals;
  /** Calendar days covered by the range, today included. */
  days: number;
  /** Days of the range with at least one message. */
  activeDays: number;
  avgPerDay: number;
  avgPerActiveDay: number;
  /** Cost of the current calendar month so far, independent of the range. */
  monthToDate: number;
  /** `monthToDate` extrapolated linearly to the whole month. */
  monthProjection: number;
  /** Consecutive active days ending today, or yesterday while today is still empty. */
  streak: number;
  bestStreak: number;
  peakDay: { day: number; cost: number } | undefined;
  /** Hour of day (0-23) with the highest cost over the range. */
  peakHour: number | undefined;
  sessions: number;
  perSession: number;
  /** Average over priced messages only, so unpriced ones do not dilute it. */
  perMessage: number;
  mix: TokenMix;
  /**
   * Net estimated saving from prompt caching: the cost with every cache read
   * and write billed as plain input, minus the real cost. Negative when cache
   * writes cost more than the reads saved. Unpriced records are left out.
   */
  cacheSaved: number;
}

/** Whole calendar days from `a` to `b` (both day starts); rounding absorbs DST shifts. */
function dayDiff(a: number, b: number): number {
  return Math.round((b - a) / DAY_MS);
}

function prevDay(day: number): number {
  const d = new Date(day);
  d.setDate(d.getDate() - 1);
  return d.getTime();
}

/** Current and longest run of consecutive active days. */
export function streaks(records: UsageRecord[], now = Date.now()): { current: number; best: number } {
  const active = new Set(records.map((r) => startOfDay(r.ts)));
  const sorted = [...active].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && dayDiff(sorted[i - 1]!, sorted[i]!) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  // An empty today does not break the streak yet: the day is not over.
  let day = startOfDay(now);
  if (!active.has(day)) day = prevDay(day);
  let current = 0;
  while (active.has(day)) {
    current++;
    day = prevDay(day);
  }
  return { current, best };
}

/** Cost by weekday (rows, Monday first) and hour of day (24 columns). */
export function costByWeekdayHour(records: UsageRecord[]): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const r of records) {
    const d = new Date(r.ts);
    grid[(d.getDay() + 6) % 7]![d.getHours()]! += r.cost ?? 0;
  }
  return grid;
}

/** Cost saved by caching for one record, or 0 when the model is unpriced. */
function cacheSaving(r: UsageRecord): number {
  if (r.cost === undefined) return 0;
  const uncached = costOf(r.model, {
    input: r.input + r.cacheRead + r.cacheWrite5m + r.cacheWrite1h,
    output: r.output,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
  });
  return uncached === undefined ? 0 : uncached - r.cost;
}

function argmax(values: number[]): number | undefined {
  let best: number | undefined;
  for (let i = 0; i < values.length; i++) if (values[i]! > 0 && (best === undefined || values[i]! > values[best]!)) best = i;
  return best;
}

/**
 * Summary statistics for the stats view.
 * @param inRange records already filtered to the selected range
 * @param all the same records without the range filter, for streaks and the month projection
 * @param days range length in calendar days; `null` (all time) spans from the first record to today
 */
export function usageStats(inRange: UsageRecord[], all: UsageRecord[], days: number | null, now = Date.now()): UsageStats {
  const today = startOfDay(now);
  const t = totals(inRange);

  const byDay = new Map<number, number>();
  const byHour = new Array<number>(24).fill(0);
  let cacheSaved = 0;
  for (const r of inRange) {
    const day = startOfDay(r.ts);
    byDay.set(day, (byDay.get(day) ?? 0) + (r.cost ?? 0));
    byHour[new Date(r.ts).getHours()]! += r.cost ?? 0;
    cacheSaved += cacheSaving(r);
  }

  const first = inRange.reduce((m, r) => Math.min(m, r.ts), now);
  const span = Math.max(1, days ?? dayDiff(startOfDay(first), today) + 1);
  const activeDays = byDay.size;

  let peakDay: UsageStats["peakDay"];
  for (const [day, cost] of byDay) if (cost > 0 && (!peakDay || cost > peakDay.cost)) peakDay = { day, cost };

  const d = new Date(today);
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const monthDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const monthToDate = all.reduce((s, r) => (r.ts >= monthStart && r.ts < today + DAY_MS ? s + (r.cost ?? 0) : s), 0);

  const tokens = t.input + t.output + t.cacheRead + t.cacheWrite;
  const share = (n: number) => (tokens === 0 ? 0 : n / tokens);
  const priced = t.messages - t.unpriced;
  const sessions = groupSessions(inRange).length;
  const { current, best } = streaks(all, now);

  return {
    totals: t,
    days: span,
    activeDays,
    avgPerDay: t.cost / span,
    avgPerActiveDay: activeDays === 0 ? 0 : t.cost / activeDays,
    monthToDate,
    monthProjection: (monthToDate / d.getDate()) * monthDays,
    streak: current,
    bestStreak: best,
    peakDay,
    peakHour: argmax(byHour),
    sessions,
    perSession: sessions === 0 ? 0 : t.cost / sessions,
    perMessage: priced === 0 ? 0 : t.cost / priced,
    mix: { input: share(t.input), output: share(t.output), cacheRead: share(t.cacheRead), cacheWrite: share(t.cacheWrite) },
    cacheSaved,
  };
}
