"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import { EmptyState } from "@/components/shared/empty-state";
import { formatIDR } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import {
  formatCompactIDR,
  type LocationBreakdownRow,
  type PortfolioSummary,
} from "@/lib/report-portfolio-utils";

interface PortfolioChartsProps {
  locationBreakdown: LocationBreakdownRow[];
  summary: PortfolioSummary;
}

export function PortfolioCharts({
  locationBreakdown,
  summary,
}: PortfolioChartsProps) {
  const prefersReducedMotion = usePrefersReducedMotion();

  const topLocations = React.useMemo(
    () =>
      locationBreakdown.slice(0, 8).map((loc) => ({
        name:
          loc.locationName.length > 18
            ? `${loc.locationName.slice(0, 16)}...`
            : loc.locationName,
        fullName: loc.locationName,
        AFCE: loc.afceValue,
        PO: loc.poValue,
        SPK: loc.spkValue,
        projects: loc.projectCount,
      })),
    [locationBreakdown]
  );

  const statusData = React.useMemo(
    () => [
      { name: "Berjalan", jumlah: summary.inProgressCount, color: "var(--status-info-dot)" },
      { name: "Selesai", jumlah: summary.completedCount, color: "var(--status-success-dot)" },
      { name: "Direncanakan", jumlah: summary.plannedCount, color: "var(--status-neutral-dot)" },
      { name: "Ditunda", jumlah: summary.onHoldCount, color: "var(--status-warning-dot)" },
      { name: "EWS / Terlambat", jumlah: summary.delayedCount, color: "var(--status-danger-dot)" },
    ],
    [summary]
  );

  return (
    <section
      aria-label="Visualisasi analitik portofolio"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 print-avoid-break"
    >
      {/* Grafik 1: Perbandingan AFCE vs PO & SPK per Kebun */}
      <div className="rounded-lg border border-line bg-surface p-4 lg:col-span-7">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-ink-primary">
            Perbandingan nilai AFCE terhadap komitmen PO dan SPK per kebun
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Menampilkan hingga 8 kebun dengan nilai plafon AFCE terbesar pada filter aktif.
          </p>
        </div>

        {topLocations.length === 0 ? (
          <EmptyState
            compact
            title="Belum ada data kebun untuk grafik"
            description="Ubah filter laporan atau tambahkan lokasi kebun pada proyek agar perbandingan anggaran tampil di sini."
            icon={<BarChart3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
            className="h-64 bg-sidebar/50"
          />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topLocations}
                margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border-subtle)"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  axisLine={{ stroke: "var(--border-default)" }}
                  tickLine={false}
                  interval={0}
                  angle={topLocations.length > 4 ? -15 : 0}
                  textAnchor={topLocations.length > 4 ? "end" : "middle"}
                  height={topLocations.length > 4 ? 46 : 30}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactIDR(Number(v))}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  axisLine={false}
                  tickLine={false}
                  width={74}
                />
                <Tooltip
                  cursor={{ fill: "var(--bg-surface-hover)", opacity: 0.7 }}
                  formatter={(value) => formatIDR(Number(value || 0))}
                  labelFormatter={(_, payload) => {
                    const item = payload?.[0]?.payload as
                      | { fullName?: string; projects?: number }
                      | undefined;
                    if (!item?.fullName) return "";
                    return `${item.fullName} (${item.projects ?? 0} proyek)`;
                  }}
                  contentStyle={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "6px", color: "var(--text-secondary)" }} />
                <Bar
                  dataKey="AFCE"
                  name="Plafon AFCE"
                  fill="var(--accent-primary)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={!prefersReducedMotion}
                />
                <Bar
                  dataKey="PO"
                  name="Komitmen PO (Barang)"
                  fill="var(--status-info-dot)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={!prefersReducedMotion}
                />
                <Bar
                  dataKey="SPK"
                  name="Komitmen SPK (Jasa)"
                  fill="var(--status-warning-dot)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={!prefersReducedMotion}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Grafik 2: Distribusi Status Proyek & EWS */}
      <div className="rounded-lg border border-line bg-surface p-4 lg:col-span-5">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-ink-primary">
            Distribusi status proyek dan peringatan jadwal (EWS)
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Jumlah proyek berdasarkan fase pelaksanaan saat ini dan kondisi keterlambatan jadwal.
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={statusData}
              layout="vertical"
              margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="var(--border-subtle)"
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={{ stroke: "var(--border-default)" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={108}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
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
                name="Jumlah Proyek"
                radius={[0, 4, 4, 0]}
                barSize={22}
                isAnimationActive={!prefersReducedMotion}
              >
                {statusData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
