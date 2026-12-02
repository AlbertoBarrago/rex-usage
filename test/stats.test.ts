import assert from "node:assert/strict";
import { test } from "node:test";
import { since } from "../src/aggregate.js";
import { costOf } from "../src/pricing.js";
import type { UsageRecord } from "../src/scan.js";
import { costByWeekdayHour, streaks, usageStats } from "../src/stats.js";

/** Monday 2026-11-02, 15:00 local. */
const NOW = new Date(2026, 10, 2, 15, 0).getTime();
const DAY = 86_400_000;

function rec(p: Partial<UsageRecord>): UsageRecord {
  return {
    key: Math.random().toString(), source: "claude", ts: NOW, model: "claude-opus-5-5", project: "a", sessionId: "s",
    input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cost: 0, ...p,
  };
}

const daysAgo = (n: number, hour = 10) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};

test("streaks: current run ends today or yesterday, best is the longest run", () => {
  const at = (...ns: number[]) => ns.map((n) => rec({ ts: daysAgo(n) }));
  assert.deepEqual(streaks(at(0, 1, 2, 5, 6, 7, 8), NOW), { current: 3, best: 4 });
  // Today still empty: the run ending yesterday is alive.
  assert.deepEqual(streaks(at(1, 2), NOW), { current: 2, best: 2 });
  // A gap before yesterday breaks it.
  assert.deepEqual(streaks(at(2, 3), NOW), { current: 0, best: 2 });
  assert.deepEqual(streaks([], NOW), { current: 0, best: 0 });
});

test("averages over calendar days and active days", () => {
  const rs = [rec({ ts: daysAgo(0), cost: 3, sessionId: "a" }), rec({ ts: daysAgo(2), cost: 4, sessionId: "b" })];
  const s = usageStats(since(rs, 7, NOW), rs, 7, NOW);
  assert.equal(s.days, 7);
  assert.equal(s.activeDays, 2);
  assert.equal(s.avgPerDay, 1);
  assert.equal(s.avgPerActiveDay, 3.5);
  assert.equal(s.sessions, 2);
  assert.equal(s.perSession, 3.5);
  assert.deepEqual(s.peakDay, { day: new Date(daysAgo(2)).setHours(0, 0, 0, 0), cost: 4 });
  assert.equal(s.peakHour, 10);
});

test("all time spans from the first record to today", () => {
  const rs = [rec({ ts: daysAgo(9), cost: 10 })];
  const s = usageStats(rs, rs, null, NOW);
  assert.equal(s.days, 10);
  assert.equal(s.avgPerDay, 1);
  assert.equal(usageStats([], [], null, NOW).days, 1);
});

test("month projection uses the current month regardless of range", () => {
  // NOW is Nov 2: Nov 1 and Nov 2 count, Oct 31 does not.
  const all = [rec({ ts: daysAgo(0), cost: 2 }), rec({ ts: daysAgo(1), cost: 4 }), rec({ ts: daysAgo(2), cost: 100 })];
  const s = usageStats(since(all, 1, NOW), all, 1, NOW);
  assert.equal(s.monthToDate, 6);
  assert.equal(s.monthProjection, (6 / 2) * 30);
  // Last day of the month: projection equals month to date.
  const end = new Date(2026, 10, 30, 12).getTime();
  const late = [rec({ ts: end, cost: 5 })];
  assert.equal(usageStats(late, late, 1, end).monthProjection, 5);
});

test("per message skips unpriced records, mix sums tokens", () => {
  const rs = [rec({ cost: 2, input: 10, output: 30 }), rec({ cost: undefined, model: "mystery", cacheRead: 50, cacheWrite5m: 10 })];
  const s = usageStats(rs, rs, 1, NOW);
  assert.equal(s.perMessage, 2);
  assert.equal(s.totals.unpriced, 1);
  assert.deepEqual(s.mix, { input: 0.1, output: 0.3, cacheRead: 0.5, cacheWrite: 0.1 });
});

test("cache saving is net of write premiums and ignores unpriced models", () => {
  const model = "claude-opus-5-5";
  const u = { input: 1000, output: 500, cacheRead: 100_000, cacheWrite5m: 0, cacheWrite1h: 0 };
  const cost = costOf(model, u)!;
  const uncached = costOf(model, { ...u, input: u.input + u.cacheRead, cacheRead: 0 })!;
  const reads = rec({ model, ...u, cost });
  const unpriced = rec({ model: "mystery", cacheRead: 1e6, cost: undefined });
  assert.ok(Math.abs(usageStats([reads, unpriced], [], 1, NOW).cacheSaved - (uncached - cost)) < 1e-12);

  // Writes only: paying the write premium with no reads is a net loss.
  const w = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 10_000 };
  const writes = rec({ model, ...w, cost: costOf(model, w)! });
  assert.ok(usageStats([writes], [], 1, NOW).cacheSaved < 0);
});

test("costByWeekdayHour puts Monday first", () => {
  // NOW is a Monday at 15:00; yesterday was Sunday.
  const grid = costByWeekdayHour([rec({ cost: 2 }), rec({ ts: daysAgo(1, 9), cost: 1 }), rec({ cost: undefined })]);
  assert.equal(grid.length, 7);
  assert.equal(grid[0]![15], 2);
  assert.equal(grid[6]![9], 1);
  assert.equal(grid.flat().reduce((a, b) => a + b, 0), 3);
});
