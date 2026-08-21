"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Chart primitives for the command centre.
 *
 * Colour rules applied here:
 *  - Categorical hues are taken in fixed slot order (blue, orange, aqua) and were
 *    validated against this dark surface (#111827) for CVD separation, contrast
 *    and lightness band before use. Never cycled, never rank-ordered.
 *  - Risk and inspection outcomes use the reserved status colours, but their
 *    identity is carried by the axis label and the value label — green/amber sit
 *    too close under protanopia to be the sole encoding.
 *  - One y-axis per chart, always. Grid and axes stay recessive.
 */

export const SERIES = {
  s1: "#3987e5", // blue   — slot 1
  s2: "#d95926", // orange — slot 2
  s3: "#199e70", // aqua   — slot 3
} as const;

export const STATUS = {
  ok: "#22c55e",
  warn: "#f59e0b",
  crit: "#ef4444",
  idle: "#64748b",
} as const;

const AXIS = "#6b7c96";
const GRID = "#253148";
const SURFACE = "#111827";

const axisProps = {
  stroke: AXIS,
  tick: { fill: AXIS, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: GRID },
} as const;

function ChartTooltip() {
  return (
    <Tooltip
      cursor={{ fill: "rgba(255,255,255,0.04)" }}
      contentStyle={{
        background: "#172032",
        border: "1px solid #35455f",
        borderRadius: 4,
        fontSize: 12,
        color: "#e8edf6",
        boxShadow: "0 12px 32px rgba(0,0,0,0.55)",
      }}
      labelStyle={{ color: "#93a2bb", fontSize: 11, marginBottom: 2 }}
      itemStyle={{ color: "#e8edf6" }}
    />
  );
}

const legendProps = {
  wrapperStyle: { fontSize: 11, color: AXIS, paddingTop: 4 },
  iconType: "plainline" as const,
  iconSize: 10,
};

/* -------------------------------------------------------------------------- */

/** Horizontal bar — for ranked categories with long labels. */
export function RankedBar({
  data,
  dataKey,
  labelKey,
  height = 260,
  colour = SERIES.s1,
  unit = "",
}: {
  data: Array<Record<string, string | number>>;
  dataKey: string;
  labelKey: string;
  height?: number;
  colour?: string;
  unit?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 36, bottom: 4, left: 4 }}
        barCategoryGap="22%"
      >
        <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="2 4" />
        <XAxis type="number" {...axisProps} />
        <YAxis
          type="category"
          dataKey={labelKey}
          width={140}
          {...axisProps}
          tick={{ fill: "#93a2bb", fontSize: 11 }}
        />
        <ChartTooltip />
        <Bar dataKey={dataKey} fill={colour} radius={[0, 4, 4, 0]} maxBarSize={16}>
          <LabelList
            dataKey={dataKey}
            position="right"
            formatter={(value: unknown) => `${value ?? ""}${unit}`}
            style={{ fill: "#93a2bb", fontSize: 11 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Vertical bar where each mark carries its own status colour plus a label. */
export function StatusBar({
  data,
  dataKey,
  labelKey,
  colours,
  height = 220,
  unit = "",
}: {
  data: Array<Record<string, string | number>>;
  dataKey: string;
  labelKey: string;
  colours: string[];
  height?: number;
  unit?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        margin={{ top: 20, right: 8, bottom: 4, left: -12 }}
        barCategoryGap="28%"
      >
        <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="2 4" />
        <XAxis dataKey={labelKey} {...axisProps} />
        <YAxis {...axisProps} allowDecimals={false} />
        <ChartTooltip />
        <Bar dataKey={dataKey} radius={[4, 4, 0, 0]} maxBarSize={54}>
          {data.map((entry, index) => (
            <Cell
              key={String(entry[labelKey])}
              fill={colours[index % colours.length]}
              stroke={SURFACE}
              strokeWidth={2}
            />
          ))}
          <LabelList
            dataKey={dataKey}
            position="top"
            formatter={(value: unknown) => `${value ?? ""}${unit}`}
            style={{ fill: "#e8edf6", fontSize: 11, fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Two-series stacked bar. A 2px surface gap separates the segments. */
export function StackedBar({
  data,
  labelKey,
  series,
  height = 260,
}: {
  data: Array<Record<string, string | number>>;
  labelKey: string;
  series: Array<{ key: string; name: string; colour: string }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        margin={{ top: 8, right: 8, bottom: 4, left: -12 }}
        barCategoryGap="26%"
      >
        <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="2 4" />
        <XAxis
          dataKey={labelKey}
          {...axisProps}
          interval={0}
          angle={-30}
          textAnchor="end"
          height={64}
        />
        <YAxis {...axisProps} allowDecimals={false} />
        <ChartTooltip />
        <Legend {...legendProps} iconType="square" />
        {series.map((entry, index) => (
          <Bar
            key={entry.key}
            dataKey={entry.key}
            name={entry.name}
            stackId="a"
            fill={entry.colour}
            stroke={SURFACE}
            strokeWidth={2}
            maxBarSize={34}
            radius={index === series.length - 1 ? [4, 4, 0, 0] : undefined}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Multi-series line with a crosshair tooltip. */
export function TrendLine({
  data,
  labelKey,
  series,
  height = 250,
}: {
  data: Array<Record<string, string | number>>;
  labelKey: string;
  series: Array<{ key: string; name: string; colour: string }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="2 4" />
        <XAxis dataKey={labelKey} {...axisProps} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: "#35455f", strokeWidth: 1 }}
          contentStyle={{
            background: "#172032",
            border: "1px solid #35455f",
            borderRadius: 4,
            fontSize: 12,
            color: "#e8edf6",
          }}
          labelStyle={{ color: "#93a2bb", fontSize: 11 }}
        />
        {series.length > 1 ? <Legend {...legendProps} /> : null}
        {series.map((entry) => (
          <Line
            key={entry.key}
            type="monotone"
            dataKey={entry.key}
            name={entry.name}
            stroke={entry.colour}
            strokeWidth={2}
            dot={{ r: 0 }}
            activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Single-series area — used for the hour-of-day profile. */
export function ProfileArea({
  data,
  labelKey,
  dataKey,
  name,
  height = 220,
  colour = SERIES.s1,
}: {
  data: Array<Record<string, string | number>>;
  labelKey: string;
  dataKey: string;
  name: string;
  height?: number;
  colour?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <defs>
          <linearGradient id={`fill-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity={0.45} />
            <stop offset="100%" stopColor={colour} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="2 4" />
        <XAxis dataKey={labelKey} {...axisProps} interval={2} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: "#35455f", strokeWidth: 1 }}
          contentStyle={{
            background: "#172032",
            border: "1px solid #35455f",
            borderRadius: 4,
            fontSize: 12,
            color: "#e8edf6",
          }}
          labelStyle={{ color: "#93a2bb", fontSize: 11 }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={name}
          stroke={colour}
          strokeWidth={2}
          fill={`url(#fill-${dataKey})`}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
