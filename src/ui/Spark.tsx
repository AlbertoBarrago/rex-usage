import { Box, Text } from "ink";
import { fmtTokens, fmtUsd, sparkRows } from "../format.js";
import { scaleFor } from "./layout.js";

interface Props {
  daily: number[];
  hourly: number[];
  /** Terminal width; each chart gets half of it. */
  width: number;
  /** Rows per chart: 3+ in the full layout, 1 in compact panes. */
  height: number;
}

/** App paddingX on both sides. */
const CHROME = 2;
const GAP = 2;

/** Column colors from cool to hot by the column's value relative to the max. */
const HEAT = ["#5f5f87", "#5f87af", "#5fafd7", "#5fd7d7", "#87d787", "#d7d75f", "#ffaf5f", "#ff5f87"];

export function heatColor(v: number, max: number): string {
  if (max === 0 || v <= 0) return HEAT[0]!;
  return HEAT[Math.min(HEAT.length - 1, Math.ceil((v / max) * (HEAT.length - 1)))]!;
}

/**
 * Sparkline with each value drawn `scale` columns wide. From 3 columns up the
 * last one is left blank, so neighbouring bars stay distinguishable.
 */
export function Chart({ values, height, scale = 1 }: { values: number[]; height: number; scale?: number }) {
  const max = Math.max(...values, 0);
  const colors = values.map((v) => heatColor(v, max));
  const gap = scale >= 3 ? 1 : 0;
  return (
    <Box flexDirection="column">
      {sparkRows(values, height).map((row, r) => (
        <Text key={r}>
          {[...row].map((ch, i) => (
            <Text key={i} color={colors[i]}>
              {ch.repeat(scale - gap)}
              {" ".repeat(gap)}
            </Text>
          ))}
        </Text>
      ))}
    </Box>
  );
}

export function Spark({ daily, hourly, width, height }: Props) {
  const peakDay = Math.max(...daily, 0);
  const peakHour = Math.max(...hourly, 0);
  const nowHour = new Date().getHours();
  // Two equal halves; each chart stretches its bars to fill its half.
  const half = Math.floor((width - CHROME - GAP) / 2);
  const dayScale = scaleFor(daily.length, half);
  const hourScale = scaleFor(hourly.length, half);
  return (
    <Box marginTop={1} gap={GAP}>
      <Box flexDirection="column" width={half} flexShrink={0}>
        <Text dimColor wrap="truncate">
          cost / day · last {daily.length}d · peak {fmtUsd(peakDay)}
        </Text>
        <Chart values={daily} height={height} scale={dayScale} />
      </Box>
      <Box flexDirection="column" width={half} flexShrink={0}>
        <Text dimColor wrap="truncate">
          out tokens / hour · today · peak {fmtTokens(peakHour)}
        </Text>
        <Chart values={hourly} height={height} scale={hourScale} />
        <Text dimColor>{"".padEnd(nowHour * hourScale + Math.floor((hourScale - (hourScale >= 3 ? 1 : 0) - 1) / 2))}^</Text>
      </Box>
    </Box>
  );
}
