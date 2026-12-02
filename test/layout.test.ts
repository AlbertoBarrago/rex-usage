import assert from "node:assert/strict";
import { test } from "node:test";
import { fitWidths, layout, scaleFor } from "../src/ui/layout.js";

test("layout: compact below 34 rows, 1-row charts", () => {
  assert.deepEqual(layout(24), { compact: true, chartRows: 1, tableRows: 7 });
  assert.deepEqual(layout(10), { compact: true, chartRows: 1, tableRows: 3 });
});

test("layout: table takes every remaining row, no fixed cap", () => {
  const l = layout(40);
  assert.equal(l.compact, false);
  assert.equal(l.chartRows, 3);
  assert.equal(l.tableRows, 40 - 7 - 11 - 3);
  assert.ok(layout(80).tableRows > 40);
});

test("layout: charts grow on tall panes up to 6 rows", () => {
  assert.equal(layout(34).chartRows, 3);
  assert.equal(layout(42).chartRows, 4);
  assert.equal(layout(58).chartRows, 6);
  assert.equal(layout(200).chartRows, 6);
});

test("scaleFor: integer columns per value, clamped", () => {
  assert.equal(scaleFor(30, 38), 1);
  assert.equal(scaleFor(30, 95), 3);
  assert.equal(scaleFor(24, 500), 4);
  assert.equal(scaleFor(30, 10), 1);
  assert.equal(scaleFor(0, 10), 1);
});

test("fitWidths: grows toward needed width round-robin, within spare", () => {
  assert.deepEqual(fitWidths([16, 18], [20, 30], 100), [20, 30]);
  assert.deepEqual(fitWidths([16, 18], [20, 30], 4), [18, 20]);
  // Content already fits: no growth, spare goes unused.
  assert.deepEqual(fitWidths([16, 18], [10, 5], 50), [16, 18]);
  assert.deepEqual(fitWidths([16], [30], -5), [16]);
});
