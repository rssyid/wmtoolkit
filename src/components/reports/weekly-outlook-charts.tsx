"use client";

import React from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import type { WeeklyOutlookSummary } from "@/lib/report-weekly-outlook-utils";

interface WeeklyOutlookChartsProps {
  summary: WeeklyOutlookSummary;
}

export function WeeklyOutlookCharts({ summary }: WeeklyOutlookChartsProps) {
  const prefersReducedMotion = usePrefersReducedMotion();

  const chartData = React.useMemo(
    () => [
      {
        name: "Selesai",
        shortName: "Selesai",
        jumlah: summary.selesaiCount,
        persen: summary.selesaiPercent,
        color: "var(--status-success-dot)",
      },
      {
        name: "On Target",
        shortName: "On Target",
        jumlah: summary.onTargetCount,
        persen: summary.onTargetPercent,
        color: "var(--status-warning-dot)",
      },
      {
        name: "Potensi Carry Forward",
        shortName: "Carry Forward",
        jumlah: summary.carryForwardCount,
        persen: summary.carryForwardPercent,
        color: "var(--status-danger-dot)",
      },
    ],
    [summary]
  );

  const nonZeroPieData = React.useMemo(
    () => chartData.filter((d) => d.jumlah > 0),
    [chartData]
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {/* Donut Proporsi Outlook */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface p-3.5">
        <div className="mb-2">
          <h3 className="text-xs font-semibold text-ink-primary">
            Proporsi Outlook Proyek
          </h3>
          <p className="text-[11px] text-ink-secondary tabular-nums">
            Distribusi persentase dari total {summary.totalProjects} proyek
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <div className="h-36 w-36 shrink-0">
            {nonZeroPieData.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center rounded-full border border-dashed border-line text-[11px] text-ink-muted">
                0 proyek
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroPieData}
                    dataKey="jumlah"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={34}
                    outerRadius={58}
                    paddingAngle={2}
                    stroke="var(--bg-surface)"
                    strokeWidth={2}
                    isAnimationActive={!prefersReducedMotion}
                  >
                    {nonZeroPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, _name, item) => {
                      const pct = item?.payload?.persen ?? 0;
                      return [`${value} proyek (${pct}%)`, item?.payload?.name || "Outlook"];
                    }}
                    contentStyle={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <ul className="w-full min-w-0 space-y-2 text-xs">
            {chartData.map((item) => (
              <li
                key={item.name}
                className="flex items-center justify-between gap-2 rounded-sm px-1.5 py-1 hover:bg-surface-hover"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-ink-primary">{item.shortName}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-primary tabular-nums">
                  {item.jumlah} ({item.persen}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bar Chart Jumlah Proyek per Status Outlook */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface p-3.5">
        <div className="mb-2">
          <h3 className="text-xs font-semibold text-ink-primary">
            Jumlah Proyek per Status Outlook
          </h3>
          <p className="text-[11px] text-ink-secondary tabular-nums">
            Total {summary.totalProjects} proyek pada periode &amp; PT terpilih
          </p>
        </div>

        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 18, right: 12, left: -16, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border-subtle)"
              />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-default)" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--bg-surface-hover)", opacity: 0.7 }}
                formatter={(value) => [`${value} proyek`, "Jumlah"]}
                contentStyle={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Bar
                dataKey="jumlah"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
                isAnimationActive={!prefersReducedMotion}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="jumlah"
                  position="top"
                  style={{
                    fill: "var(--text-primary)",
                    fontSize: "11px",
                    fontWeight: 600,
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
