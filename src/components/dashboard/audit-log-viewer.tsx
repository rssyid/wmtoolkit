"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Search,
  Filter,
  Download,
  FileCode,
  Globe,
  ArrowUpDown,
  Layers,
  Activity,
  CheckCircle2,
  FileText,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { StatusPill } from "@/components/shared/status-pill";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { useUserUiState } from "@/context/app-state-context";
import {
  exportAuditLogsCsvDataAction,
  getAuditLogsPageAction,
} from "@/server/actions/state-slices";
import type { AuditLog, AuditLogAction } from "@/types";
import { formatIDDate, formatWibTime, cn } from "@/lib/utils";
import { escapeCsvCell } from "@/lib/report-export-utils";
import { toast } from "sonner";
import {
  AuditLogDetailDialog,
  getAuditActionTone,
} from "@/components/dashboard/audit-log-detail-dialog";

const PAGE_SIZE = 20;

const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getJakartaDateStr(input: string | Date): string {
  const d = new Date(input);
  if (isNaN(d.getTime())) return "";
  return JAKARTA_DATE_FORMATTER.format(d);
}

type AuditCategoryFilter = "ALL" | "BARANG" | "JASA" | "AFCE" | "PROJECT" | "FISIK";

export function AuditLogViewer() {
  const { isLoading: isBootstrapLoading, loadError: bootstrapError, isAdmin } =
    useUserUiState();

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<AuditCategoryFilter>("ALL");
  const [selectedAction, setSelectedAction] = useState<"ALL" | AuditLogAction>("ALL");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [currentPage, setCurrentPage] = useState(1);

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [summary, setSummary] = useState({
    totalLogs: 0,
    logsToday: 0,
    uniqueEntities: 0,
    approvalAndReleaseCount: 0,
  });
  const [isFetching, setIsFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  const [activeLogForDiff, setActiveLogForDiff] = useState<AuditLog | null>(null);
  const [diffDialogOpen, setDiffDialogOpen] = useState(false);

  const reqSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchAuditPage = useCallback(async () => {
    if (!isAdmin) {
      setIsFetching(false);
      return;
    }
    const seq = ++reqSeqRef.current;
    setIsFetching(true);
    setFetchError(null);
    try {
      const res = await getAuditLogsPageAction({
        category: selectedCategory,
        action: selectedAction,
        search: debouncedSearch || undefined,
        sortOrder,
        page: currentPage,
        pageSize: PAGE_SIZE,
      });
      if (seq !== reqSeqRef.current) return;
      if (res.success && res.data) {
        setLogs(res.data.items);
        setTotalCount(res.data.totalCount);
        setSummary(res.data.summary);
        if (res.data.page !== currentPage) {
          setCurrentPage(res.data.page);
        }
      } else if (!res.success) {
        setFetchError(res.error || "Gagal memuat riwayat audit dari server.");
      }
    } catch {
      if (seq === reqSeqRef.current) {
        setFetchError("Gagal menghubungi server untuk memuat log audit.");
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setIsFetching(false);
      }
    }
  }, [isAdmin, selectedCategory, selectedAction, debouncedSearch, sortOrder, currentPage]);

  useEffect(() => {
    if (!isBootstrapLoading) {
      void fetchAuditPage();
    }
  }, [isBootstrapLoading, fetchAuditPage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const hasActiveFilter =
    selectedCategory !== "ALL" || selectedAction !== "ALL" || searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedCategory("ALL");
    setSelectedAction("ALL");
    setSearchQuery("");
    setDebouncedSearch("");
    setCurrentPage(1);
  };

  const handleExportCSV = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      const res = await exportAuditLogsCsvDataAction({
        category: selectedCategory,
        action: selectedAction,
        search: debouncedSearch || undefined,
        sortOrder,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal mengekspor data log audit.");
        return;
      }

      const headers = [
        "ID Audit",
        "Waktu (WIB)",
        "Pelaku",
        "Jabatan",
        "IP Address",
        "Aksi",
        "Tipe Entitas",
        "ID Entitas",
        "Judul / Rincian",
        "Catatan",
      ];

      const rows = res.items.map((l) => [
        escapeCsvCell(l.id),
        escapeCsvCell(`${getJakartaDateStr(l.createdAt)} ${formatWibTime(l.createdAt, true)} WIB`),
        escapeCsvCell(l.userName),
        escapeCsvCell(l.userJabatan || l.userRole || ""),
        escapeCsvCell(l.ipAddress),
        escapeCsvCell(l.action),
        escapeCsvCell(l.entityType),
        escapeCsvCell(l.entityId),
        escapeCsvCell(l.entityTitle || ""),
        escapeCsvCell(l.notes || ""),
      ]);

      const csvText = [
        headers.map(escapeCsvCell).join(","),
        ...rows.map((r) => r.join(",")),
      ].join("\n");
      const blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Audit_Log_WM_Toolkit_${getJakartaDateStr(new Date())}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      toast.success("Log audit berhasil diekspor ke format CSV", {
        description: res.truncated
          ? `Menampilkan ${res.items.length} baris terbaru sesuai batas ekspor CSV.`
          : `${res.items.length} baris jejak audit tersimpan aman.`,
      });
    } catch {
      toast.error("Terjadi kesalahan saat mengekspor CSV audit log.");
    } finally {
      setIsExportingCsv(false);
    }
  };

  const columns: CompactColumn<AuditLog>[] = [
    {
      key: "time",
      header: "Waktu & IP",
      accessor: (log) => (
        <div className="space-y-0.5 whitespace-nowrap py-1 text-xs">
          <p className="font-semibold text-ink-primary tabular-nums">
            {formatIDDate(log.createdAt)}
          </p>
          <p className="font-mono text-[11px] text-ink-secondary tabular-nums">
            {formatWibTime(log.createdAt, true)} WIB
          </p>
          <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
            <Globe className="h-2.5 w-2.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{log.ipAddress}</span>
          </span>
        </div>
      ),
    },
    {
      key: "user",
      header: "Pengguna / Pelaku",
      accessor: (log) => (
        <div className="flex items-center gap-2 py-1 text-xs">
          <Avatar className="h-7 w-7 shrink-0 border border-line text-[10px] font-semibold">
            <AvatarFallback className="bg-brand-subtle text-brand-subtle-text">
              {log.userName
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="max-w-[170px] truncate font-semibold text-ink-primary">
              {log.userName}
            </p>
            <p className="max-w-[170px] truncate text-[11px] text-ink-secondary">
              {log.userJabatan || log.userRole || "User"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Aksi & Entitas",
      accessor: (log) => (
        <div className="flex flex-col items-start gap-1 py-1">
          <StatusPill
            tone={getAuditActionTone(log.action)}
            label={log.action}
            size="sm"
            showDot={false}
          />
          <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
            {log.entityType}
          </span>
        </div>
      ),
    },
    {
      key: "detail",
      header: "Rincian Dokumen & Catatan",
      accessor: (log) => (
        <div className="min-w-[220px] space-y-1 py-1 text-xs">
          <p className="font-semibold text-ink-primary" title={log.entityTitle}>
            {log.entityTitle || log.entityId}
          </p>
          {log.projectName && (
            <p className="text-[11px] text-ink-secondary">
              Proyek: <span className="font-medium text-ink-primary">{log.projectName}</span>
            </p>
          )}
          {log.notes && (
            <p className="rounded-xs border border-line-subtle bg-sidebar px-2 py-1 text-[11px] italic text-ink-secondary">
              &ldquo;{log.notes}&rdquo;
            </p>
          )}
        </div>
      ),
    },
    {
      key: "diff",
      header: "Diff Snapshot",
      align: "right",
      accessor: (log) => (
        <Button
          size="xs"
          variant="outline"
          className="gap-1 whitespace-nowrap"
          onClick={() => {
            setActiveLogForDiff(log);
            setDiffDialogOpen(true);
          }}
        >
          <FileCode className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Diff Data</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Pusat Rekam Jejak Audit Sistem (Immutable Audit Trail)
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Pencatatan mutasi data proyek, AFCE, PR/PO/GR, dan SPK beserta snapshot perubahan sebelum dan sesudah.
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 self-start sm:self-auto"
          isLoading={isExportingCsv}
          onClick={() => void handleExportCSV()}
          disabled={totalCount === 0 || isExportingCsv}
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{isExportingCsv ? "Menyiapkan CSV..." : "Ekspor CSV"}</span>
        </Button>
      </div>

      {/* 4 Compact Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <span className="text-xs font-medium text-ink-secondary">Total Jejak Audit</span>
              <div className="mt-0.5 text-xl font-bold text-ink-primary tabular-nums">
                {summary.totalLogs}
              </div>
              <span className="text-[11px] font-medium text-brand-subtle-text">
                Immutable Record
              </span>
            </div>
            <div className="rounded-md bg-brand-subtle p-2 text-brand-subtle-text">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <span className="text-xs font-medium text-ink-secondary">Aktivitas Hari Ini</span>
              <div className="mt-0.5 text-xl font-bold text-ink-primary tabular-nums">
                {summary.logsToday}
              </div>
              <span className="text-[11px] font-medium text-status-info-text">
                Sesi Berjalan
              </span>
            </div>
            <div className="rounded-md bg-status-info-bg p-2 text-status-info-text">
              <Activity className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <span className="text-xs font-medium text-ink-secondary">Entitas Terpantau</span>
              <div className="mt-0.5 text-xl font-bold text-ink-primary tabular-nums">
                {summary.uniqueEntities}
              </div>
              <span className="text-[11px] font-medium text-ink-muted">
                AFCE, PR, PO, SPK, BAST
              </span>
            </div>
            <div className="rounded-md border border-line-subtle bg-sidebar p-2 text-ink-secondary">
              <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <span className="text-xs font-medium text-ink-secondary">Approval &amp; Rilis</span>
              <div className="mt-0.5 text-xl font-bold text-ink-primary tabular-nums">
                {summary.approvalAndReleaseCount}
              </div>
              <span className="text-[11px] font-medium text-status-success-text">
                Otoritas Bertingkat
              </span>
            </div>
            <div className="rounded-md bg-status-success-bg p-2 text-status-success-text">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="overflow-hidden border-line bg-surface">
        <CardHeader className="border-b border-line-subtle bg-sidebar p-3.5 space-y-3">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <CardTitle className="text-sm font-semibold text-ink-primary">
                Tabel Riwayat Mutasi Data Seluruh Sistem
              </CardTitle>
            </div>

            <div className="relative w-full md:w-80">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                aria-label="Cari log audit"
                placeholder="Cari user, entitas, ID dokumen, IP..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Filter Chips Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary">
                <Filter className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Kategori:</span>
              </span>
              {[
                { key: "ALL", label: "Semua" },
                { key: "PROJECT", label: "Proyek" },
                { key: "AFCE", label: "AFCE" },
                { key: "BARANG", label: "Jalur Barang (PR/PO/GR/BAST)" },
                { key: "JASA", label: "Jalur Jasa (USPK/SPK)" },
                { key: "FISIK", label: "Fisik & Addendum" },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  aria-pressed={selectedCategory === cat.key}
                  onClick={() => {
                    setSelectedCategory(cat.key as AuditCategoryFilter);
                    setCurrentPage(1);
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    selectedCategory === cat.key
                      ? "bg-brand font-semibold text-ink-on-accent"
                      : "border border-line-subtle bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Select
                value={selectedAction}
                onValueChange={(val) => {
                  setSelectedAction(val as "ALL" | AuditLogAction);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger aria-label="Filter Tipe Aksi" className="h-8 w-36 text-xs">
                  <SelectValue placeholder="Semua Aksi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Aksi</SelectItem>
                  <SelectItem value="CREATE">CREATE</SelectItem>
                  <SelectItem value="APPROVE">APPROVE</SelectItem>
                  <SelectItem value="RELEASE">RELEASE</SelectItem>
                  <SelectItem value="UPDATE">UPDATE</SelectItem>
                  <SelectItem value="REJECT">REJECT</SelectItem>
                  <SelectItem value="SUBMIT">SUBMIT</SelectItem>
                  <SelectItem value="CLOSE">CLOSE</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 px-2.5 text-xs"
                onClick={() => {
                  setSortOrder(sortOrder === "desc" ? "asc" : "desc");
                  setCurrentPage(1);
                }}
              >
                <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{sortOrder === "desc" ? "Terbaru" : "Terlama"}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <CompactTable
            columns={columns}
            data={logs}
            keyExtractor={(log) => log.id}
            density="comfortable"
            isLoading={isBootstrapLoading || isFetching}
            loadingMessage="Memuat riwayat audit sistem..."
            error={bootstrapError || fetchError}
            className="rounded-none border-0"
            caption="Tabel riwayat mutasi data seluruh sistem"
            emptyState={{
              title: hasActiveFilter
                ? "Tidak ditemukan riwayat audit yang cocok"
                : "Belum ada catatan jejak audit",
              description: hasActiveFilter
                ? "Sesuaikan filter kategori, tipe aksi, atau kata kunci pencarian."
                : "Setiap aktivitas perubahan data proyek dan pengadaan akan tercatat otomatis di sini.",
              actionLabel: hasActiveFilter ? "Reset Filter" : undefined,
              onAction: hasActiveFilter ? handleResetFilters : undefined,
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sidebar px-3.5 py-2.5 text-xs text-ink-secondary">
            <span className="tabular-nums">
              Menampilkan <strong className="text-ink-primary">{logs.length}</strong> dari{" "}
              <strong className="text-ink-primary">{totalCount}</strong> entri cocok (
              {summary.totalLogs} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                disabled={safePage <= 1 || isFetching}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Sebelumnya</span>
              </Button>
              <span className="font-mono text-[11px] font-medium text-ink-primary tabular-nums">
                Hal {safePage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                disabled={safePage >= totalPages || isFetching}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <AuditLogDetailDialog
        log={activeLogForDiff}
        open={diffDialogOpen}
        onOpenChange={setDiffDialogOpen}
      />
    </div>
  );
}
