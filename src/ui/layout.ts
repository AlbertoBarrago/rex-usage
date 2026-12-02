/**
 * Pure layout math: how the terminal's rows and columns are split between the
 * header, the charts and the table. Kept out of the components so it can be
 * tested without rendering.
 */

/** Below this terminal height the header collapses to one line. */
export const FULL_LAYOUT_MIN_ROWS = 34;
/** Chart height in the full layout, grown by one row every `CHART_STEP` rows above the threshold. */
const CHART_MIN = 3;
const CHART_MAX = 6;
const CHART_STEP = 8;
/** Table rows never drop below this, even in tiny panes. */
const TABLE_MIN = 3;

/**
 * Lines outside the charts and the table rows:
 * spark/detail (margin, label, axis) 3 + table (margin, border x2, title,
 * header, scroll hint) 6 + footer 1 + 1 spare line so Ink never scrolls.
 */
const FIXED_CHROME = 11;
/** Banner (2) + gap + KPI box (4) in the full layout; title line + KPI box compact. */
const HEADER_FULL = 7;
const HEADER_COMPACT = 5;

export interface Layout {
  compact: boolean;
  chartRows: number;
  tableRows: number;
}

/**
 * Splits the terminal height. The table gets every row the chrome does not
 * use; charts grow a little on tall panes but stay secondary to the table.
 */
export function layout(rows: number): Layout {
  const compact = rows < FULL_LAYOUT_MIN_ROWS;
  const chartRows = compact
    ? 1
    : Math.min(CHART_MAX, CHART_MIN + Math.floor((rows - FULL_LAYOUT_MIN_ROWS) / CHART_STEP));
  const header = compact ? HEADER_COMPACT : HEADER_FULL;
  const tableRows = Math.max(TABLE_MIN, rows - header - FIXED_CHROME - chartRows);
  return { compact, chartRows, tableRows };
}

/** Columns per value so `n` values fit `width` columns; at least 1, at most `max`. */
export function scaleFor(n: number, width: number, max = 4): number {
  if (n <= 0) return 1;
  return Math.max(1, Math.min(max, Math.floor(width / n)));
}

/**
 * Grows each column from its base width toward the width its content needs,
 * one character at a time round-robin, until `spare` runs out. Columns whose
 * content already fits keep their base width.
 */
export function fitWidths(base: number[], needed: number[], spare: number): number[] {
  const out = [...base];
  let left = Math.max(0, spare);
  let grew = true;
  while (left > 0 && grew) {
    grew = false;
    for (let i = 0; i < out.length && left > 0; i++) {
      if (out[i]! < (needed[i] ?? 0)) {
        out[i]!++;
        left--;
        grew = true;
      }
    }
  }
  return out;
}
