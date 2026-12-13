"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { History, Search, ArrowUpDown, Eye } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import {
  AuditLogDetailDialog,
  getAuditActionTone,
} from "@/components/dashboard/audit-log-detail-dialog";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { getAuditLogsPageAction } from "@/server/actions/state-slices";
import type { AuditEntityType, AuditLog } from "@/types";

const WIB_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const ENTITY_FILTER_OPTIONS: Array<{ value: "ALL" | AuditEntityType; label: string }> = [
  { value: "ALL", label: "Semua entitas" },
  { value: "PROJECT", label: "Proyek" },
  { value: "AFCE", label: "AFCE" },
  { value: "PR", label: "PR" },
  { value: "PO", label: "PO, GR, dan BAST" },
  { value: "USPK", label: "USPK, SPK, dan BAST jasa" },
  { value: "PROGRESS_LOG", label: "Progres fisik" },
  { value: "WORK_ITEM", label: "WBS dan BOQ" },
  { value: "COMMENT", label: "Diskusi dan lampiran" },
];

function mapEntityFilterToTypes(filter: string): AuditEntityType[] | undefined {
  if (filter === "ALL") return undefined;
  if (filter === "PO") {
    return ["PO", "GR", "GOODS_HANDOVER", "VENDOR_EVALUATION"];
  }
  if (filter === "USPK") {
    return ["USPK", "SPK", "TECHNICAL_EVALUATION", "SERVICE_HANDOVER"];
  }
  if (filter === "WORK_ITEM") {
    return ["WORK_ITEM", "BOQ_ITEM", "SCHEDULE_REVISION"];
  }
  if (filter === "COMMENT") {
    return ["COMMENT", "ATTACHMENT"];
  }
  return [filter as AuditEntityType];
}

export default function HistoryTab() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const { projects } = useProjectsWorkflowState();
  const { isLoading: isBootstrapLoading, canManageSystem } = useUserUiState();

  const [entityFilter, setEntityFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const reqSeqRef = useRef(0);

  const project = projects.find((p) => p.id === projectId);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [entityFilter, debouncedSearch, sortOrder]);

  const fetchHistoryPage = useCallback(async () => {
    if (!projectId || !canManageSystem) {
      setIsFetching(false);
      return;
    }
    const seq = ++reqSeqRef.current;
    setIsFetching(true);
    setFetchError(null);
    try {
      const entityTypes = mapEntityFilterToTypes(entityFilter);
      const res = await getAuditLogsPageAction({
        projectId,
        entityTypes,
        search: debouncedSearch || undefined,
        sortOrder,
        page,
        pageSize: PAGE_SIZE,
      });
      if (seq !== reqSeqRef.current) return;
      if (res.success && res.data) {
        setLogs(res.data.items);
        setTotalCount(res.data.totalCount);
        if (res.data.page !== page) {
          setPage(res.data.page);
        }
      } else if (!res.success) {
        setFetchError(res.error || "Gagal memuat riwayat audit proyek.");
      }
    } catch {
      if (seq === reqSeqRef.current) {
        setFetchError("Gagal menghubungi server untuk riwayat audit proyek.");
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setIsFetching(false);
      }
    }
  }, [projectId, canManageSystem, entityFilter, debouncedSearch, sortOrder, page]);

  useEffect(() => {
    if (!isBootstrapLoading) {
      void fetchHistoryPage();
    }
  }, [isBootstrapLoading, fetchHistoryPage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  if (!project) return null;

  const columns: CompactColumn<AuditLog>[] = [
    {
      key: "createdAt",
      header: "Waktu (WIB)",
      numeric: true,
      accessor: (log) => (
        <span className="font-mono tabular-nums whitespace-nowrap text-xs text-ink-secondary">
          {WIB_FORMATTER.format(new Date(log.createdAt))} WIB
        </span>
      ),
    },
    {
      key: "action",
      header: "Aksi",
      accessor: (log) => (
        <StatusPill status={log.action} tone={getAuditActionTone(log.action)} size="sm" />
      ),
    },
    {
      key: "entity",
      header: "Entitas",
      accessor: (log) => (
        <div>
          <div className="font-semibold text-xs text-ink-primary">{log.entityTitle}</div>
          <div className="text-[11px] text-ink-muted font-mono">{log.entityType}</div>
        </div>
      ),
    },
    {
      key: "actor",
      header: "Pelaku",
      accessor: (log) => (
        <div>
          <div className="font-medium text-xs text-ink-primary">{log.userName}</div>
          <div className="text-[11px] text-ink-muted">{log.userJabatan || log.userRole}</div>
        </div>
      ),
    },
    {
      key: "notes",
      header: "Keterangan",
      accessor: (log) => (
        <span className="max-w-xs truncate block text-xs text-ink-secondary">
          {log.notes || "-"}
        </span>
      ),
    },
    {
      key: "detail",
      header: "Detail",
      align: "right",
      accessor: (log) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setSelectedLog(log);
            setDetailOpen(true);
          }}
          className="h-8 text-xs gap-1"
        >
          <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Detail
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card className="border-line bg-surface overflow-hidden">
        <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold text-ink-primary flex items-center gap-2">
              <History className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
              Riwayat audit dan aktivitas proyek ({totalCount})
            </CardTitle>
            <p className="text-xs text-ink-secondary mt-0.5">
              Catatan perubahan data proyek{" "}
              <span className="font-mono tabular-nums">{project.code}</span> dari basis data.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSortOrder((s) => (s === "desc" ? "asc" : "desc"))}
            className="h-9 text-xs gap-1.5 self-start sm:self-auto"
          >
            <ArrowUpDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {sortOrder === "desc" ? "Terbaru dahulu" : "Terlama dahulu"}
          </Button>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          {!canManageSystem ? (
            <div className="rounded-lg border border-line bg-sidebar p-4 text-xs text-ink-secondary">
              Riwayat audit lengkap hanya tersedia untuk akun Admin.
            </div>
          ) : (
            <>
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {ENTITY_FILTER_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      size="sm"
                      variant={entityFilter === opt.value ? "default" : "outline"}
                      onClick={() => setEntityFilter(opt.value)}
                      className="h-8 text-xs"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-2.5" strokeWidth={1.75} aria-hidden="true" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari aktor, entitas, catatan..."
                    aria-label="Cari riwayat audit proyek"
                    className="pl-8 h-9 text-xs"
                  />
                </div>
              </div>

              <CompactTable
                columns={columns}
                data={logs}
                keyExtractor={(log) => log.id}
                isLoading={isBootstrapLoading || isFetching}
                loadingMessage="Memuat riwayat audit proyek..."
                error={fetchError}
                emptyState={{
                  title: "Belum ada catatan audit yang cocok",
                  description: "Setiap perubahan proyek, AFCE, pengadaan, jadwal, dan progres tercatat otomatis pada tabel ini.",
                }}
              />

              {totalCount > PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-ink-secondary">
                  <span className="tabular-nums">
                    Menampilkan {(safePage - 1) * PAGE_SIZE + 1}-
                    {Math.min(safePage * PAGE_SIZE, totalCount)} dari {totalCount} catatan
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage <= 1 || isFetching}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 text-xs"
                    >
                      Sebelumnya
                    </Button>
                    <span className="px-2 font-mono tabular-nums text-ink-primary">
                      {safePage} / {totalPages}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage >= totalPages || isFetching}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="h-8 text-xs"
                    >
                      Berikutnya
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AuditLogDetailDialog
        log={selectedLog}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
}
