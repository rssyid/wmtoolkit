"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatProgressPercent,
  type WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";

interface WeeklyAttentionTableProps {
  rows: WeeklyOutlookRow[];
  canEdit: boolean;
  canEditRow?: (row: WeeklyOutlookRow) => boolean;
  onEditRow: (row: WeeklyOutlookRow) => void;
}

export const WeeklyAttentionTable = React.memo(function WeeklyAttentionTable({
  rows,
  canEdit,
  canEditRow,
  onEditRow,
}: WeeklyAttentionTableProps) {
  return (
    <section
      aria-label="Proyek yang perlu perhatian khusus"
      className="overflow-hidden rounded-lg border border-status-danger-border bg-surface print:border print:rounded-none print-avoid-break"
    >
      <div className="flex items-center justify-between gap-2 border-b border-status-danger-border bg-status-danger-bg px-4 py-2.5 text-status-danger-text print:hidden">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-xs font-bold tracking-wide">
            Proyek yang perlu perhatian khusus
          </h3>
        </div>
        <span className="rounded-xs border border-status-danger-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-status-danger-text tabular-nums">
          {rows.length} proyek
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 p-6 text-center print:hidden">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-status-success-bg text-status-success-text">
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="max-w-md space-y-1">
            <p className="text-xs font-semibold text-ink-primary">
              Tidak ada proyek yang perlu perhatian khusus
            </p>
            <p className="text-xs text-ink-secondary">
              Belum ada proyek berstatus Potensi Carry Forward atau ditandai khusus. Admin dan PIC dapat menandai proyek serta mencatat kendala melalui tombol Sunting di tabel detail.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet */}
          <div className="relative hidden overflow-x-auto md:block print:hidden">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Daftar proyek yang perlu perhatian khusus beserta kendala dan tindakan perbaikan
              </caption>
              <thead>
                <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-primary">
                  <th scope="col" className="w-10 border-r border-line-subtle px-2.5 py-2 text-center">
                    No
                  </th>
                  <th scope="col" className="min-w-[200px] border-r border-line-subtle px-3 py-2">
                    Proyek
                  </th>
                  <th scope="col" className="w-24 border-r border-line-subtle px-2.5 py-2 text-center">
                    Target
                  </th>
                  <th scope="col" className="w-24 border-r border-line-subtle px-2.5 py-2 text-center">
                    Progres
                  </th>
                  <th scope="col" className="w-36 border-r border-line-subtle px-2.5 py-2 text-center">
                    Outlook
                  </th>
                  <th scope="col" className="min-w-[220px] border-r border-line-subtle px-3 py-2">
                    Kendala
                  </th>
                  <th scope="col" className="min-w-[280px] border-r border-line-subtle px-3 py-2">
                    Tindakan perbaikan
                  </th>
                  {canEdit && (
                    <th scope="col" className="w-14 px-2 py-2 text-center">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const editable = canEdit && (!canEditRow || canEditRow(row));
                  return (
                    <tr
                      key={`att-${row.projectId}`}
                      className="min-h-[40px] border-b border-line-subtle transition-colors hover:bg-surface-hover"
                    >
                      <td className="border-r border-line-subtle px-2.5 py-2.5 text-center text-ink-secondary tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border-r border-line-subtle px-3 py-2.5">
                        <Link
                          href={`/workspace/${row.projectId}`}
                          className="font-semibold text-ink-primary hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                        >
                          {row.projectName}
                        </Link>
                        <div className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                          {row.projectCode} - {row.companyName}
                        </div>
                      </td>
                      <td className="border-r border-line-subtle px-2.5 py-2.5 text-center font-mono text-ink-primary tabular-nums whitespace-nowrap">
                        {row.targetCompletionLabel}
                      </td>
                      <td className="border-r border-line-subtle px-2.5 py-2.5 text-center font-mono font-semibold text-ink-primary tabular-nums whitespace-nowrap">
                        {formatProgressPercent(row.thisWeekProgress)}
                      </td>
                      <td className="border-r border-line-subtle px-2.5 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-xs border px-2 py-0.5 text-[11px] font-medium",
                            row.outlook === "Selesai" &&
                              "border-status-success-border bg-status-success-bg text-status-success-text",
                            row.outlook === "On Target" &&
                              "border-status-warning-border bg-status-warning-bg text-status-warning-text",
                            row.outlook === "Potensi Carry Forward" &&
                              "border-status-danger-border bg-status-danger-bg text-status-danger-text"
                          )}
                        >
                          {row.outlook}
                        </span>
                      </td>
                      <td className="border-r border-line-subtle px-3 py-2.5 text-xs leading-relaxed">
                        <span
                          className={
                            row.isIssueMissing
                              ? "italic text-ink-muted"
                              : "text-ink-primary"
                          }
                        >
                          {row.issueText}
                        </span>
                      </td>
                      <td className="border-r border-line-subtle px-3 py-2.5 text-xs leading-relaxed text-ink-secondary">
                        {row.correctiveActionItems.length > 0 ? (
                          <ul className="list-disc space-y-1 pl-4">
                            {row.correctiveActionItems.map((item, i) => (
                              <li key={`${row.projectId}-ca-${i}`}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="italic text-ink-muted">
                            Belum ada rencana tindak lanjut tercatat.
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-2 py-2 text-center">
                          {editable ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => onEditRow(row)}
                              aria-label={`Sunting kendala dan tindakan perbaikan ${row.projectName}`}
                              title="Sunting kendala dan tindakan perbaikan"
                              className="min-h-11 min-w-11 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                          ) : (
                            <span className="text-[11px] text-ink-muted">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          <div className="divide-y divide-line-subtle md:hidden print:hidden">
            {rows.map((row, idx) => {
              const editable = canEdit && (!canEditRow || canEditRow(row));
              return (
                <div key={`att-mob-${row.projectId}`} className="space-y-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        #{idx + 1} - {row.projectCode}
                      </span>
                      <Link
                        href={`/workspace/${row.projectId}`}
                        className="block rounded-xs text-sm font-semibold text-ink-primary hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        {row.projectName}
                      </Link>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-ink-primary tabular-nums">
                      {formatProgressPercent(row.thisWeekProgress)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary tabular-nums">
                    <span>Target: {row.targetCompletionLabel}</span>
                    <span>-</span>
                    <span className="font-semibold text-ink-primary">{row.outlook}</span>
                  </div>

                  <div className="space-y-1 rounded-md border border-line-subtle bg-sidebar/50 p-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-ink-primary">Kendala: </span>
                      <span className={row.isIssueMissing ? "italic text-ink-muted" : "text-ink-secondary"}>
                        {row.issueText}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-ink-primary">Tindakan perbaikan: </span>
                      {row.correctiveActionItems.length > 0 ? (
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-secondary">
                          {row.correctiveActionItems.map((item, i) => (
                            <li key={`${row.projectId}-mob-ca-${i}`}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="italic text-ink-muted">
                          Belum ada rencana tindak lanjut tercatat.
                        </span>
                      )}
                    </div>
                  </div>

                  {editable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditRow(row)}
                      className="min-h-[44px] w-full gap-1.5 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Sunting kendala dan tindakan perbaikan</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Blok Print A4 Landscape */}
          <div className="hidden print:block mt-3">
            <div className="print-weekly-attention-header px-2 py-1 text-[10px] font-bold">
              Proyek yang perlu perhatian khusus ({rows.length} proyek)
            </div>
            <table className="print-wm-table w-full border-collapse text-left text-[9.5px]">
              <thead>
                <tr className="bg-sidebar">
                  <th className="px-1.5 py-1 text-center">No</th>
                  <th className="px-2 py-1">Proyek</th>
                  <th className="px-1.5 py-1 text-center">Target</th>
                  <th className="px-1.5 py-1 text-center">Progres</th>
                  <th className="px-1.5 py-1 text-center">Outlook</th>
                  <th className="px-2 py-1">Kendala</th>
                  <th className="px-2 py-1">Tindakan perbaikan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={`print-att-${row.projectId}`}>
                    <td className="px-1.5 py-1 text-center tabular-nums">{idx + 1}</td>
                    <td className="px-2 py-1 font-medium">{row.projectName}</td>
                    <td className="px-1.5 py-1 text-center tabular-nums whitespace-nowrap">
                      {row.targetCompletionLabel}
                    </td>
                    <td className="px-1.5 py-1 text-center tabular-nums">
                      {formatProgressPercent(row.thisWeekProgress)}
                    </td>
                    <td className="px-1.5 py-1 text-center whitespace-nowrap">
                      {row.outlook}
                    </td>
                    <td className="px-2 py-1">{row.issueText}</td>
                    <td className="px-2 py-1">
                      {row.correctiveActionItems.length > 0
                        ? row.correctiveActionItems.map((c) => `- ${c}`).join("\n")
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
});
