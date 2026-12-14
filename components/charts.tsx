"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type ChartDatum = { label: string; value: number };

const FOREST = "#1c6b45";
const FOREST_LIGHT = "#7fb79a";
const INK = "#4a5670";
const GRID = "#e2e5df";

const tooltipStyle = {
  border: "1px solid #cfd4cc",
  borderRadius: 2,
  background: "#ffffff",
  fontSize: 12,
  color: "#0b1220",
  padding: "6px 10px",
  boxShadow: "0 1px 2px rgba(11,18,32,0.06)",
} as const;

export function EmptyChart() {
  return (
    <div className="flex h-[240px] items-center justify-center border border-dashed border-line px-4">
      <p className="max-w-xs text-center text-sm text-ink-500">No survey responses have been collected yet.</p>
    </div>
  );
}

/**
 * Horizontal bar chart used for category distributions. `highlight` can mark
 * a specific bar (for example the largest group) with the darker accent.
 */
export function CategoryBarChart({
  data,
  height = 240,
  highlight,
  valueSuffix = "",
}: {
  data: ChartDatum[];
  height?: number;
  highlight?: string;
  valueSuffix?: string;
}) {
  if (data.length === 0 || data.every((d) => d.value === 0)) return <EmptyChart />;
  const minHeight = Math.max(height, data.length * 34 + 24);
  return (
    <div style={{ height: minHeight }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis
            type="number"
            allowDecimals={false}
            stroke={INK}
            tick={{ fontSize: 11, fill: INK }}
            tickLine={false}
            axisLine={{ stroke: GRID }}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={150}
            stroke={INK}
            tick={{ fontSize: 12, fill: "#2b3853" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ fill: "#f6f7f4" }}
            formatter={(value) => [`${value ?? 0}${valueSuffix}`, "Responses"]}
          />
          <Bar dataKey="value" radius={0} isAnimationActive={false} maxBarSize={22}>
            <LabelList dataKey="value" position="right" style={{ fontSize: 11, fill: INK }} />
            {data.map((entry) => (
              <Cell key={entry.label} fill={highlight && entry.label === highlight ? FOREST : FOREST_LIGHT} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VerticalBarChart({
  data,
  height = 240,
  xLabelWidth = 70,
}: {
  data: ChartDatum[];
  height?: number;
  xLabelWidth?: number;
}) {
  if (data.length === 0 || data.every((d) => d.value === 0)) return <EmptyChart />;
  const rotate = data.some((d) => d.label.length > 12) || data.length > 4;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: rotate ? 30 : 8, left: -12 }} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="label"
            stroke={INK}
            tick={{ fontSize: 11, fill: INK }}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            interval={0}
            angle={rotate ? -30 : 0}
            textAnchor={rotate ? "end" : "middle"}
            height={rotate ? 52 : 28}
            tickFormatter={(value: string) => (rotate && value.length > 14 ? `${value.slice(0, 13)}…` : value)}
          />
          <YAxis type="number" allowDecimals={false} width={xLabelWidth} stroke={INK} tick={{ fontSize: 11, fill: INK }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#f6f7f4" }} formatter={(value) => [`${value ?? 0}`, "Responses"]} />
          <Bar dataKey="value" fill={FOREST} isAnimationActive={false} maxBarSize={44}>
            <LabelList dataKey="value" position="top" style={{ fontSize: 11, fill: INK }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StackedPriorityChart({
  rows,
  scaleLabels,
}: {
  rows: { label: string; values: number[] }[];
  scaleLabels: string[];
}) {
  if (rows.length === 0) return <EmptyChart />;
  const data = rows.map((row) => {
    const entry: Record<string, string | number> = { label: row.label };
    row.values.forEach((value, index) => {
      entry[`v${index}`] = value;
    });
    return entry;
  });
  return (
    <div style={{ height: Math.max(240, rows.length * 38 + 40) }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, bottom: 4, left: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" allowDecimals={false} stroke={INK} tick={{ fontSize: 11, fill: INK }} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis type="category" dataKey="label" width={140} stroke={INK} tick={{ fontSize: 12, fill: "#2b3853" }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`${value ?? 0}`, String(name ?? "")]} />
          {scaleLabels.map((label, index) => (
            <Bar
              key={label}
              dataKey={`v${index}`}
              name={label}
              stackId="priority"
              fill={["#d7e6dc", "#b3d2c0", "#7fb79a", "#3f8a63", FOREST][index]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-ink-500">
        {scaleLabels.map((label, index) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2"
              style={{ background: ["#d7e6dc", "#b3d2c0", "#7fb79a", "#3f8a63", FOREST][index] }}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
