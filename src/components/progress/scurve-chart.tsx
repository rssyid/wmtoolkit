"use client";

import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import type { AutoSCurvePoint } from "@/lib/work-item-progress-utils";

interface SCurveChartProps {
  data: AutoSCurvePoint[];
  prefersReducedMotion: boolean;
}

export function SCurveChart({ data, prefersReducedMotion }: SCurveChartProps) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
          <XAxis
            dataKey="week"
            tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
            axisLine={{ stroke: "var(--border-default)" }}
          />
          <YAxis
            unit="%"
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
            axisLine={{ stroke: "var(--border-default)" }}
          />
          <RechartsTooltip
            cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }}
            contentStyle={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
              fontSize: "12px",
              borderRadius: "6px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line
            type="monotone"
            dataKey="plan"
            name="Rencana Baseline (%)"
            stroke="var(--text-muted)"
            strokeDasharray="4 4"
            strokeWidth={2}
            dot={false}
            isAnimationActive={!prefersReducedMotion}
          />
          <Line
            type="monotone"
            dataKey="actual"
            name="Realisasi Aktual (%)"
            stroke="var(--accent-primary)"
            strokeWidth={2.5}
            dot={{ r: 3 }}
            isAnimationActive={!prefersReducedMotion}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
