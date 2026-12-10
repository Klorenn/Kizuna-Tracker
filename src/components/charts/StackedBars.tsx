"use client";

import { getISOWeek } from "date-fns";
import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis } from "recharts";
import { habitColorVar, type HabitColor } from "@/domain/habit-colors";
import { monthTick, topSegmentId } from "@/lib/chart-labels";
import { EMPTY_CHART, hasChartValues } from "./empty";

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

type Row = { bucket: string; total: number } & Record<string, number | string>;
type Series = { id: string; name: string; color: HabitColor };

function Tick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  return (
    <text x={x} y={(y ?? 0) + 14} textAnchor="middle" className="fill-muted font-mono text-[13px] uppercase">
      {payload?.value}
    </text>
  );
}

/**
 * All habits at once: one stacked bar per week (`bucket` = Monday) or month (`YYYY-MM`), each
 * segment in its habit color, the total on top. Segments are split by a surface-colored hairline.
 */
export function StackedBars({ rows, series, kind }: { rows: Row[]; series: Series[]; kind: "week" | "month" }) {
  const ids = series.map((s) => s.id);
  const data = rows.map((r) => {
    const name = kind === "week" ? `S${getISOWeek(new Date(`${r.bucket}T12:00:00Z`))}` : MONTHS[Number(r.bucket.slice(5, 7)) - 1];
    // the total sits on the highest drawn segment: the last habit may have 0 that period
    return { ...r, name, label: kind === "week" ? name : monthTick(r.bucket, rows.length), top: topSegmentId(r, ids) };
  });
  const what = kind === "week" ? "semana" : "mes";
  if (!hasChartValues(data.map((r) => r.total))) {
    return <p className="py-6 text-center text-small text-muted">{EMPTY_CHART}</p>;
  }
  return (
    <div
      className="h-[140px] w-full"
      role="img"
      aria-label={`Check-ins por ${what}, todos los hábitos: ${data.map((r) => `${r.name} ${r.total}`).join(", ")}`}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} margin={{ top: 16, right: 0, bottom: 0, left: 0 }} barCategoryGap={data.length > 6 ? "20%" : 8}>
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={<Tick />} interval={0} />
          {series.map((s) => (
            <Bar
              key={s.id}
              dataKey={s.id}
              name={s.name}
              stackId="all"
              fill={habitColorVar(s.color)}
              stroke="var(--color-surface)"
              strokeWidth={1}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="total"
                content={(p) => {
                  const row = typeof p.index === "number" ? data[p.index] : undefined;
                  if (!row || row.top !== s.id) return null;
                  const x = Number(p.x ?? 0) + Number(p.width ?? 0) / 2;
                  return (
                    <text x={x} y={Number(p.y ?? 0) - 6} textAnchor="middle" className="fill-muted font-mono text-[13px]">
                      {row.total}
                    </text>
                  );
                }}
              />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
