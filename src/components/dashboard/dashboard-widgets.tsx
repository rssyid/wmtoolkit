"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  FileCheck2,
  FileSpreadsheet,
  TrendingUp,
  AlertOctagon,
  Hammer,
  ShieldCheck,
  Clock,
  Eye,
  AlertTriangle,
  ChevronRight,
  Boxes,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { StatusPill } from "@/components/shared/status-pill";
import { PriorityFlag } from "@/components/shared/priority-flag";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { CurrencyText } from "@/components/shared/currency-text";
import { EmptyState } from "@/components/shared/empty-state";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { formatIDDate, formatWibTime, isProjectDelayed } from "@/lib/utils";
import { AFCEDocument, AuditLog, Project } from "@/types";
import {
  AuditLogDetailDialog,
  getAuditActionTone,
} from "@/components/dashboard/audit-log-detail-dialog";

interface DashboardWidgetsProps {
  onViewAuditLog?: () => void;
  filteredProjectIds?: Set<string>;
}

export function DashboardWidgets({
  onViewAuditLog,
  filteredProjectIds,
}: DashboardWidgetsProps = {}) {
  const { isLoading, loadError } = useUserUiState();
  const {
    afces,
    prs,
    pos,
    projects,
    weeklyProgress,
    uspks,
    spkContracts,
    auditLogs,
  } = useProjectsWorkflowState();

  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);
  const [auditDialogOpen, setAuditDialogOpen] = useState(false);

  const {
    scopedLogs,
    pendingAfces,
    atRiskProjects,
    releasedPrs,
    activePos,
    recentWeekly,
    activeSpks,
    pendingUspks,
    recentLogs,
  } = useMemo(() => {
    const active = projects.filter(
      (p) => !p.deletedAt && (!filteredProjectIds || filteredProjectIds.has(p.id))
    );
    const scopeIds = new Set(active.map((p) => p.id));
    const scoped = filteredProjectIds
      ? auditLogs.filter((l) => !l.projectId || scopeIds.has(l.projectId))
      : auditLogs;

    return {
      scopedLogs: scoped,
      pendingAfces: afces.filter(
        (a) => !a.deletedAt && scopeIds.has(a.projectId) && a.status === "Pending Approval"
      ),
      atRiskProjects: active.filter((p) => isProjectDelayed(p)),
      releasedPrs: prs.filter(
        (p) => !p.deletedAt && scopeIds.has(p.projectId) && p.status === "Released"
      ),
      activePos: pos.filter((po) => !po.deletedAt && scopeIds.has(po.projectId)),
      recentWeekly: weeklyProgress.filter((w) => scopeIds.has(w.projectId)).slice(0, 4),
      activeSpks: spkContracts.filter(
        (s) => !s.deletedAt && scopeIds.has(s.projectId) && s.status === "ACTIVE"
      ),
      pendingUspks: uspks.filter(
        (u) =>
          !u.deletedAt &&
          scopeIds.has(u.projectId) &&
          (u.status === "SUBMITTED" || u.status === "DRAFT")
      ),
      recentLogs: scoped.slice(0, 5),
    };
  }, [projects, filteredProjectIds, afces, prs, pos, weeklyProgress, spkContracts, uspks, auditLogs]);

  const handleOpenAuditDetail = (log: AuditLog) => {
    setSelectedAuditLog(log);
    setAuditDialogOpen(true);
  };

  const afceColumns: CompactColumn<AFCEDocument>[] = [
    {
      key: "afceNumber",
      header: "No. AFCE",
      accessor: (a) => (
        <span className="font-mono text-xs font-medium text-ink-primary tabular-nums whitespace-nowrap">
          {a.afceNumber}
        </span>
      ),
    },
    {
      key: "project",
      header: "Proyek dan peninjau",
      accessor: (a) => (
        <div className="min-w-0">
          <p className="max-w-[240px] truncate text-xs font-semibold text-ink-primary">
            {a.projectName}
          </p>
          <p className="text-[11px] font-medium text-status-warning-text">
            Menunggu: {a.currentApproverRole}
          </p>
        </div>
      ),
    },
    {
      key: "value",
      header: "Nilai AFCE",
      align: "right",
      numeric: true,
      accessor: (a) => (
        <CurrencyText
          value={a.value}
          className="text-xs font-semibold text-ink-primary whitespace-nowrap"
        />
      ),
    },
    {
      key: "actions",
      header: "Tindakan",
      align: "right",
      accessor: (a) => (
        <Button asChild size="xs" variant="default">
          <Link href={`/workspace/${a.projectId}/afce`}>Catat persetujuan</Link>
        </Button>
      ),
    },
  ];

  const ewsColumns: CompactColumn<Project>[] = [
    {
      key: "project",
      header: "Kode dan proyek",
      accessor: (p) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-ink-primary tabular-nums shrink-0">
              {p.code}
            </span>
            <span className="max-w-[200px] truncate text-xs font-medium text-ink-primary">
              {p.name}
            </span>
          </div>
          <p className="truncate text-[11px] text-ink-muted">{p.locationName}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status dan urgensi",
      accessor: (p) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <StatusPill status={p.status} size="sm" />
          <PriorityFlag priority="urgent" size="sm" showLabel={false} />
        </div>
      ),
    },
    {
      key: "variance",
      header: "Target dan deviasi",
      numeric: true,
      accessor: (p) => (
        <div className="whitespace-nowrap text-xs tabular-nums">
          <div className="font-medium text-ink-primary">
            {formatIDDate(p.targetEndDate)}
          </div>
          <div className="text-[11px] font-semibold text-status-danger-text">
            +{p.scheduleVarianceDays} hari
          </div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Tindakan",
      align: "right",
      accessor: (p) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
          <Button asChild size="xs" variant="outline">
            <Link href={`/workspace/${p.id}/execution?tab=schedule`}>Revisi</Link>
          </Button>
          <Button asChild size="xs" variant="default">
            <Link href={`/workspace/${p.id}`}>Detail</Link>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* KOLOM KIRI (7/12): Fokus Tindakan Mendesak & Progres Fisik */}
      <div className="space-y-4 lg:col-span-7">
        {/* Modul A: Pusat Tindakan & Atensi Utama */}
        <Card className="overflow-hidden border-line bg-surface">
          <CardHeader className="border-b border-line-subtle bg-sidebar px-4 py-3">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <AlertOctagon
                  className="h-4 w-4 text-status-danger-text"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Pusat tindakan dan perhatian utama
                </CardTitle>
              </div>
              <span className="text-[11px] text-ink-muted">
                Daftar item yang perlu keputusan atau tindak lanjut segera.
              </span>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <Tabs defaultValue="afce" className="w-full">
              <TabsList variant="view-switcher">
                <TabsTrigger value="afce" className="gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Antrean AFCE</span>
                  <span className="rounded-xs border border-status-warning-border bg-status-warning-bg px-1.5 py-0 text-[11px] font-semibold text-status-warning-text tabular-nums">
                    {pendingAfces.length}
                  </span>
                </TabsTrigger>

                <TabsTrigger value="ews" className="gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Peringatan EWS kritis</span>
                  <span className="rounded-xs border border-status-danger-border bg-status-danger-bg px-1.5 py-0 text-[11px] font-semibold text-status-danger-text tabular-nums">
                    {atRiskProjects.length}
                  </span>
                </TabsTrigger>
              </TabsList>

              {/* Sub-Tab 1: AFCE Approval Queue */}
              <TabsContent value="afce" className="mt-0 space-y-3 p-3.5">
                <CompactTable
                  columns={afceColumns}
                  data={pendingAfces.slice(0, 6)}
                  keyExtractor={(a) => a.id}
                  density="compact"
                  isLoading={isLoading}
                  loadingMessage="Memuat antrean dokumen AFCE..."
                  error={loadError}
                  caption="Antrean otorisasi dokumen AFCE"
                  emptyState={{
                    title: "Tidak ada antrean persetujuan AFCE",
                    description:
                      "Semua dokumen AFCE pada cakupan filter ini telah diproses atau belum ada pengajuan baru.",
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-xs">
                  <span className="text-[11px] text-ink-muted">
                    Persetujuan dicatat manual berdasarkan bukti SAP.
                  </span>
                  <Link
                    href="/workspace?afceStatus=Pending+Approval"
                    className="inline-flex items-center gap-1 font-medium text-brand hover:underline tabular-nums"
                  >
                    <span>Buka seluruh antrean ({pendingAfces.length})</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </TabsContent>

              {/* Sub-Tab 2: Early Warning System (EWS) */}
              <TabsContent value="ews" className="mt-0 space-y-3 p-3.5">
                <CompactTable
                  columns={ewsColumns}
                  data={atRiskProjects.slice(0, 6)}
                  keyExtractor={(p) => p.id}
                  density="compact"
                  isLoading={isLoading}
                  loadingMessage="Memuat daftar peringatan EWS..."
                  error={loadError}
                  caption="Daftar proyek dengan deviasi jadwal kritis"
                  emptyState={{
                    title: "Tidak ada peringatan EWS kritis",
                    description:
                      "Seluruh proyek pada cakupan filter berjalan dalam batas toleransi jadwal (<= 7 hari).",
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-xs">
                  <span className="text-[11px] text-ink-muted">
                    EWS aktif jika deviasi &gt; 7 hari dari jadwal dasar.
                  </span>
                  <Link
                    href="/workspace?status=delayed"
                    className="inline-flex items-center gap-1 font-medium text-status-danger-text hover:underline tabular-nums"
                  >
                    <span>Filter proyek kritis ({atRiskProjects.length})</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Modul B: Realisasi Fisik & Kurva-S Lapangan */}
        <Card className="overflow-hidden border-line bg-surface">
          <CardHeader className="border-b border-line-subtle bg-sidebar px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="h-4 w-4 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Realisasi progres fisik dan Kurva-S mingguan
                </CardTitle>
              </div>
              <span className="text-[11px] font-medium text-ink-muted tabular-nums">
                {recentWeekly.length} catatan terbaru
              </span>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 p-4">
            {recentWeekly.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada catatan progres mingguan"
                description="Catat progres mingguan di halaman Pelaksanaan proyek agar realisasi Kurva-S tampil di sini."
                icon={<TrendingUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                className="bg-sidebar/50"
              />
            ) : (
              <div className="space-y-2.5">
                {recentWeekly.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-line-subtle bg-sidebar/60 p-3 transition-colors hover:border-line sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 sm:justify-start">
                        <p className="truncate text-xs font-semibold text-ink-primary">
                          {w.workItemName}
                        </p>
                        <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                          {w.period}
                        </span>
                      </div>

                      {/* Mini Dual Progress Bar */}
                      <div className="mt-2 space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-ink-secondary">
                            Rencana:{" "}
                            <strong className="font-semibold text-ink-primary">
                              {w.plannedProgress}%
                            </strong>
                          </span>
                          <span className="text-ink-secondary">
                            Realisasi:{" "}
                            <strong className="font-semibold text-brand-subtle-text">
                              {w.actualProgress}%
                            </strong>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-active">
                          <div
                            className="h-full bg-brand transition-[width] duration-150"
                            style={{ width: `${Math.min(w.actualProgress, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-1.5 sm:flex-col sm:items-end">
                      <StatusPill
                        tone={w.variance >= 0 ? "success" : "danger"}
                        label={`Deviasi: ${w.variance > 0 ? `+${w.variance}%` : `${w.variance}%`}`}
                        size="sm"
                        showDot={false}
                        className="tabular-nums"
                      />

                      <Button asChild size="xs" variant="ghost" className="text-brand">
                        <Link href={`/workspace/${w.projectId}/execution?tab=progress`}>
                          Lihat Kurva-S
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-xs">
              <span className="text-[11px] text-ink-muted tabular-nums">
                Toleransi deviasi progres: +/-5% dari kurva baseline
              </span>
              <Link
                href="/workspace"
                className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
              >
                <span>Buka seluruh progres proyek</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* KOLOM KANAN (5/12): Pelacakan Dua Jalur & Linimasa Aktivitas */}
      <div className="space-y-4 lg:col-span-5">
        {/* Modul C: Pelacakan Dua Jalur (Barang vs Jasa) */}
        <Card className="overflow-hidden border-line bg-surface">
          <CardHeader className="border-b border-line-subtle bg-sidebar px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Boxes
                  className="h-4 w-4 text-status-info-text"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Pelacakan dua jalur pengadaan
                </CardTitle>
              </div>
              <span className="text-[11px] text-ink-muted">Barang dan jasa</span>
            </div>
          </CardHeader>

          <CardContent className="p-3.5">
            <Tabs defaultValue="barang" className="w-full">
              <TabsList className="mb-3 grid w-full grid-cols-2">
                <TabsTrigger value="barang" className="gap-1.5 text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Jalur barang (PR/PO)</span>
                </TabsTrigger>

                <TabsTrigger value="jasa" className="gap-1.5 text-xs">
                  <Hammer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Jalur jasa (SPK)</span>
                </TabsTrigger>
              </TabsList>

              {/* Sub-Tab 1: Jalur Barang */}
              <TabsContent value="barang" className="mt-0 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                    <span>PR dirilis terbaru</span>
                    <span className="font-mono text-status-info-text tabular-nums">
                      {releasedPrs.length} dokumen
                    </span>
                  </div>

                  {releasedPrs.length === 0 ? (
                    <EmptyState
                      compact
                      title="Belum ada PR yang dirilis"
                      description="Catat dan rilis dokumen PR di modul Pengadaan proyek untuk memantaunya di sini."
                      icon={<FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                      className="bg-sidebar/40"
                    />
                  ) : (
                    releasedPrs.slice(0, 2).map((pr) => (
                      <div
                        key={pr.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-sidebar p-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink-primary">
                            {pr.description}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                            <span className="font-mono font-medium text-status-info-text tabular-nums">
                              {pr.prNumber}
                            </span>
                            <span>/</span>
                            <span className="font-mono tabular-nums">
                              SAP: {pr.sapPrNumber || "-"}
                            </span>
                          </div>
                        </div>
                        <Button asChild size="xs" variant="ghost">
                          <Link href={`/workspace/${pr.projectId}/procurement?track=barang`}>
                            Lihat
                          </Link>
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 border-t border-line-subtle pt-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                    <span>Status kedatangan material (PO)</span>
                    <span className="font-mono text-brand-subtle-text tabular-nums">
                      {activePos.length} terbit
                    </span>
                  </div>

                  {activePos.length === 0 ? (
                    <EmptyState
                      compact
                      title="Belum ada PO yang aktif"
                      description="Terbitkan PO pada jalur pengadaan barang agar status kedatangan material muncul di sini."
                      icon={<Boxes className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                      className="bg-sidebar/40"
                    />
                  ) : (
                    activePos.slice(0, 2).map((po) => (
                      <div
                        key={po.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-sidebar p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-ink-primary">
                              {po.supplierName}
                            </p>
                            <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                              {po.poNumber}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-active">
                              <div
                                className="h-full bg-brand transition-[width] duration-150"
                                style={{ width: `${po.receiptProgressPercent}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-[11px] font-medium text-ink-secondary tabular-nums">
                              {po.receiptProgressPercent}% masuk
                            </span>
                          </div>
                        </div>
                        <Button asChild size="xs" variant="outline" className="ml-1 shrink-0">
                          <Link href={`/workspace/${po.projectId}/procurement?track=barang`}>
                            GR
                          </Link>
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-line-subtle pt-2.5">
                  <Link
                    href="/workspace?procurement=released_pr"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                  >
                    <span>Buka modul logistik lengkap</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </TabsContent>

              {/* Sub-Tab 2: Jalur Jasa */}
              <TabsContent value="jasa" className="mt-0 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                    <span>Kontrak SPK aktif</span>
                    <span className="font-mono text-brand-subtle-text tabular-nums">
                      {activeSpks.length} rekanan
                    </span>
                  </div>

                  {activeSpks.length === 0 ? (
                    <EmptyState
                      compact
                      title="Belum ada kontrak SPK aktif"
                      description="Catat kontrak SPK pada jalur pengadaan jasa atau ubah filter dasbor untuk melihat proyek lain."
                      icon={<Hammer className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                      className="bg-sidebar/40"
                    />
                  ) : (
                    activeSpks.slice(0, 2).map((spk) => (
                      <div
                        key={spk.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-sidebar p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-ink-primary tabular-nums">
                              {spk.spkNumber}
                            </span>
                            <StatusPill tone="success" label="Aktif" size="sm" showDot={false} />
                          </div>
                          <p className="mt-0.5 truncate text-xs font-medium text-ink-primary">
                            {spk.vendorName}
                          </p>
                          <div className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                            Masa: {formatIDDate(spk.startDate)} sampai {formatIDDate(spk.endDate)}
                          </div>
                        </div>

                        <Button asChild size="xs" variant="outline">
                          <Link href={`/workspace/${spk.projectId}/procurement?track=jasa`}>
                            Kontrak
                          </Link>
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                {pendingUspks.length > 0 && (
                  <div className="space-y-2 border-t border-line-subtle pt-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                      <span>Usulan USPK (evaluasi teknis)</span>
                      <span className="font-mono text-status-warning-text tabular-nums">
                        {pendingUspks.length} draf
                      </span>
                    </div>

                    {pendingUspks.slice(0, 2).map((uspk) => (
                      <div
                        key={uspk.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-status-warning-border bg-status-warning-bg/50 p-2.5"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-status-warning-text tabular-nums">
                            {uspk.uspkNumber}
                          </span>
                          <p className="truncate text-xs font-medium text-ink-primary">
                            {uspk.vendorName} / {uspk.scope}
                          </p>
                        </div>
                        <Button asChild size="xs" variant="default">
                          <Link href={`/workspace/${uspk.projectId}/procurement?track=jasa`}>
                            Tinjau
                          </Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-line-subtle pt-2.5">
                  <Link
                    href="/workspace"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                  >
                    <span>Buka modul kontrak jasa lengkap</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Modul D: Linimasa Aktivitas Terkini */}
        <Card className="overflow-hidden border-line bg-surface">
          <CardHeader className="border-b border-line-subtle bg-sidebar px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Aktivitas operasional terbaru
                </CardTitle>
              </div>
              <span className="text-[11px] text-ink-muted tabular-nums">
                {scopedLogs.length} catatan
              </span>
            </div>
          </CardHeader>

          <CardContent className="p-4">
            {recentLogs.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada catatan aktivitas audit"
                description="Aktivitas pencatatan proyek dan pengadaan pada cakupan ini akan tampil otomatis di sini."
                icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                className="bg-sidebar/40"
              />
            ) : (
              <div className="space-y-3">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2.5">
                    <Avatar className="mt-0.5 h-6 w-6 shrink-0 border border-line text-[10px] font-semibold">
                      <AvatarFallback className="bg-brand-subtle text-brand-subtle-text">
                        {log.userName
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-ink-primary">
                          {log.userName}
                        </span>
                        <StatusPill
                          tone={getAuditActionTone(log.action)}
                          label={log.action}
                          size="sm"
                          showDot={false}
                        />
                        <span className="font-mono text-[11px] text-ink-muted">
                          {log.entityType}
                        </span>
                      </div>

                      <p
                        className="mt-0.5 truncate text-xs text-ink-secondary"
                        title={log.notes || log.entityTitle}
                      >
                        {log.notes || log.entityTitle || log.entityId}
                      </p>

                      <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-ink-muted tabular-nums">
                        <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>{formatIDDate(log.createdAt)}</span>
                        <span>/</span>
                        <span>{formatWibTime(log.createdAt)} WIB</span>
                      </div>
                    </div>

                    <Button
                      size="xs"
                      variant="ghost"
                      className="shrink-0 text-ink-secondary hover:text-ink-primary"
                      onClick={() => handleOpenAuditDetail(log)}
                    >
                      <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>Diff</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
              <span className="text-[11px] text-ink-muted tabular-nums">
                Tercatat {auditLogs.length} entri audit sistem
              </span>
              {onViewAuditLog && (
                <button
                  type="button"
                  onClick={onViewAuditLog}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                >
                  <span>Lihat semua jejak audit</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dialog Detail Diff Audit Log */}
      <AuditLogDetailDialog
        log={selectedAuditLog}
        open={auditDialogOpen}
        onOpenChange={setAuditDialogOpen}
      />
    </div>
  );
}
