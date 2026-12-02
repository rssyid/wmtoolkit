"use client";

import React, { useMemo, useState } from "react";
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
import { useAppState } from "@/context/app-state-context";
import { AuditEntityType, AuditLog } from "@/types";

const WIB_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const ENTITY_FILTER_OPTIONS: Array<{ value: "ALL" | AuditEntityType; label: string }> = [
  { value: "ALL", label: "Semua Entitas" },
  { value: "PROJECT", label: "Proyek" },
  { value: "AFCE", label: "AFCE" },
  { value: "PR", label: "PR" },
  { value: "PO", label: "PO / GR / BAST" },
  { value: "USPK", label: "USPK / SPK / BAST Jasa" },
  { value: "PROGRESS_LOG", label: "Progres Fisik" },
  { value: "WORK_ITEM", label: "WBS & BOQ" },
  { value: "COMMENT", label: "Diskusi & Lampiran" },
];

export default function HistoryTab() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const { projects, auditLogs } = useAppState();

  const [entityFilter, setEntityFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const project = projects.find((p) => p.id === projectId);

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return auditLogs
      .filter((log) => log.projectId === projectId)
      .filter((log) => {
        if (entityFilter === "ALL") return true;
        if (entityFilter === "PO") {
          return (
            log.entityType === "PO" ||
            log.entityType === "GR" ||
            log.entityType === "GOODS_HANDOVER" ||
            log.entityType === "VENDOR_EVALUATION"
          );
        }
        if (entityFilter === "USPK") {
          return (
            log.entityType === "USPK" ||
            log.entityType === "SPK" ||
            log.entityType === "TECHNICAL_EVALUATION" ||
            log.entityType === "SERVICE_HANDOVER"
          );
        }
        if (entityFilter === "WORK_ITEM") {
          return (
            log.entityType === "WORK_ITEM" ||
            log.entityType === "BOQ_ITEM" ||
            log.entityType === "SCHEDULE_REVISION"
          );
        }
        if (entityFilter === "COMMENT") {
          return log.entityType === "COMMENT" || log.entityType === "ATTACHMENT";
        }
        return log.entityType === entityFilter;
      })
      .filter((log) => {
        if (!query) return true;
        return (
          (log.entityTitle || "").toLowerCase().includes(query) ||
          (log.userName || "").toLowerCase().includes(query) ||
          (log.notes || "").toLowerCase().includes(query) ||
          log.action.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return sortOrder === "desc" ? tb - ta : ta - tb;
      });
  }, [auditLogs, projectId, entityFilter, searchQuery, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedLogs = useMemo(
    () => filteredLogs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredLogs, safePage]
  );

  React.useEffect(() => {
    setPage(1);
  }, [entityFilter, searchQuery, sortOrder]);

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
              Jejak Audit &amp; Riwayat Aktivitas Proyek ({filteredLogs.length})
            </CardTitle>
            <p className="text-xs text-ink-secondary mt-0.5">
              Rekaman audit aktual dari basis data untuk seluruh perubahan proyek{" "}
              <span className="font-mono tabular-nums">{project.code}</span>.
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
            {sortOrder === "desc" ? "Terbaru Dahulu" : "Terlama Dahulu"}
          </Button>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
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
            data={paginatedLogs}
            keyExtractor={(log) => log.id}
            emptyState={{
              title: "Belum ada log audit yang cocok",
              description: "Setiap perubahan proyek, AFCE, pengadaan, jadwal, dan progres tercatat otomatis pada tabel ini.",
            }}
          />

          {filteredLogs.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-ink-secondary">
              <span className="tabular-nums">
                Menampilkan {(safePage - 1) * PAGE_SIZE + 1}-
                {Math.min(safePage * PAGE_SIZE, filteredLogs.length)} dari {filteredLogs.length} catatan
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safePage <= 1}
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
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 text-xs"
                >
                  Berikutnya
                </Button>
              </div>
            </div>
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
