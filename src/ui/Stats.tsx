import { Box, Text } from "ink";
import { fmtPct, fmtUsd } from "../format.js";
import type { UsageStats } from "../stats.js";
import { heatColor } from "./Spark.js";

interface Props {
  title: string;
  stats: UsageStats;
  /** Cost by weekday (Monday first) and hour, from `costByWeekdayHour`. */
  grid: number[][];
  width: number;
  /** Lines available for the stat columns, between the title and the token mix line. */
  height: number;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LABEL = 12;
/** Heatmap block: axis row + 7 weekdays; the text columns need 6 rows. */
const HEAT_ROWS = 8;
/** App padding + border + box padding + two text columns + heatmap + gaps. */
const HEAT_MIN_WIDTH = 100;
/** Each extra column per hour costs 24 terminal columns. */
const HOURS = 24;
const HEAT_MAX_SCALE = 3;

/** Hour axis for `scale` columns per hour, labels at 0, 6, 12, 18. */
function hourAxis(scale: number): string {
  return [0, 6, 12, 18].map((h) => String(h).padEnd(6 * scale)).join("");
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function fmtDay(day: number): string {
  const d = new Date(day);
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Text wrap="truncate">
      <Text dimColor>{label.padEnd(LABEL)}</Text>
      <Text color={color}>{value}</Text>
    </Text>
  );
}

function Heatmap({ grid, scale }: { grid: number[][]; scale: number }) {
  const max = Math.max(...grid.flat(), 0);
  return (
    <Box flexDirection="column" flexShrink={0}>
      <Text dimColor>
        {"    "}
        {hourAxis(scale)}
      </Text>
      {grid.map((hours, i) => (
        <Text key={i}>
          <Text dimColor>{WEEKDAYS[i]} </Text>
          {hours.map((v, h) => (
            <Text key={h} color={heatColor(v, max)}>
              {v > 0 ? "█".repeat(scale) : "·".padEnd(scale)}
            </Text>
          ))}
        </Text>
      ))}
    </Box>
  );
}

/**
 * Summary statistics for the current range and source filter, shown in place
 * of the charts and the table. The weekday x hour heatmap is dropped when the
 * pane is too narrow or too short for it.
 */
export function Stats({ title, stats: s, grid, width, height }: Props) {
  const heat = width >= HEAT_MIN_WIDTH && height >= HEAT_ROWS;
  const heatScale = Math.min(HEAT_MAX_SCALE, 1 + Math.floor((width - HEAT_MIN_WIDTH) / HOURS));
  const unpriced = s.totals.unpriced > 0 ? "?" : "";
  const usd = (n: number) => `${unpriced}${fmtUsd(n)}`;
  const m = s.mix;

  return (
    <Box
      flexDirection="column"
      marginTop={1}
      borderStyle="single"
      borderColor="#5f5f87"
      paddingX={1}
      // Fill the pane, so the footer stays at the bottom like in the table views.
      minHeight={height + 4}
    >
      <Text bold color="#ff5fd7" wrap="truncate">
        {title}
      </Text>
      <Box gap={3}>
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          <Row label="avg/day" value={usd(s.avgPerDay)} color="#ffd75f" />
          <Row label="avg/active" value={usd(s.avgPerActiveDay)} color="#ffaf5f" />
          <Row label="month proj." value={`${usd(s.monthProjection)} (mtd ${usd(s.monthToDate)})`} color="#ff875f" />
          <Row label="per session" value={usd(s.perSession)} />
          <Row label="per msg" value={usd(s.perMessage)} />
          <Row label="cache saved" value={`≈ ${s.cacheSaved < 0 ? "-" : ""}${usd(Math.abs(s.cacheSaved))}`} color="#87d787" />
        </Box>
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          <Row label="active days" value={`${s.activeDays} / ${s.days}`} color="#d7afff" />
          <Row label="streak" value={`${s.streak}d (best ${s.bestStreak}d)`} color="#afff87" />
          <Row label="peak day" value={s.peakDay ? `${usd(s.peakDay.cost)} ${fmtDay(s.peakDay.day)}` : "-"} color="#ff5f87" />
          <Row label="peak hour" value={s.peakHour === undefined ? "-" : `${pad2(s.peakHour)}:00`} color="#5fd7ff" />
          <Row label="sessions" value={String(s.sessions)} />
          <Row label="msgs" value={String(s.totals.messages)} />
        </Box>
        {heat && <Heatmap grid={grid} scale={heatScale} />}
      </Box>
      <Box flexGrow={1} />
      <Text dimColor wrap="truncate">
        tokens  in {fmtPct(m.input)} · out {fmtPct(m.output)} · cache read {fmtPct(m.cacheRead)} · cache write{" "}
        {fmtPct(m.cacheWrite)}
      </Text>
    </Box>
  );
}
