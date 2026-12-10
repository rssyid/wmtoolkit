"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  AlertTriangle,
  FileClock,
  Check,
  CheckCheck,
  Trash2,
  Search,
  Settings,
  Clock,
  ShieldAlert,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/shared/status-pill";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useNotificationsState,
  useUserUiState,
} from "@/context/app-state-context";
import { NotificationItem, NotificationType } from "@/types";
import { formatIDDate, cn, type StatusTone } from "@/lib/utils";
import { toast } from "sonner";

function getTypeMeta(type: NotificationType): {
  label: string;
  tone: StatusTone;
} {
  switch (type) {
    case "LATE_PROJECT":
      return { label: "Proyek terlambat", tone: "danger" };
    case "PENDING_APPROVAL":
      return { label: "Persetujuan AFCE", tone: "warning" };
    case "NEW_TASK":
      return { label: "Tugas baru", tone: "info" };
    case "DEADLINE_REMINDER":
      return { label: "Pengingat tenggat", tone: "neutral" };
  }
}

export function NotificationCenter() {
  const router = useRouter();
  const { isLoading, loadError, isAdmin } = useUserUiState();
  const {
    notifications,
    unreadNotificationCount,
    hasMoreNotifications,
    isLoadingMoreNotifications,
    loadMoreNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    clearAllNotifications,
    runCronDeadlineCheck,
  } = useNotificationsState();

  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [runningCron, setRunningCron] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const handleRunCron = async () => {
    setRunningCron(true);
    try {
      const res = await runCronDeadlineCheck();
      if (res.success) {
        toast.success(
          res.message || `Pemeriksaan EWS selesai (${res.generatedCount} notifikasi baru).`
        );
      } else {
        toast.error(res.message || "Gagal menjalankan pemeriksaan tenggat EWS.");
      }
    } finally {
      setRunningCron(false);
    }
  };

  const formatRelativeTime = (isoString: string) => {
    try {
      const now = new Date();
      const date = new Date(isoString);
      const diffMs = now.getTime() - date.getTime();
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMinutes < 1) return "Baru saja";
      if (diffMinutes < 60) return `${diffMinutes} menit yang lalu`;
      if (diffHours < 24) return `${diffHours} jam yang lalu`;
      if (diffDays === 1) return "Kemarin";
      if (diffDays < 7) return `${diffDays} hari yang lalu`;
      return formatIDDate(isoString, false);
    } catch {
      return formatIDDate(isoString, false);
    }
  };

  const lateCount = useMemo(
    () => notifications.filter((n) => n.type === "LATE_PROJECT").length,
    [notifications]
  );
  const pendingCount = useMemo(
    () => notifications.filter((n) => n.type === "PENDING_APPROVAL").length,
    [notifications]
  );
  const taskCount = useMemo(
    () => notifications.filter((n) => n.type === "NEW_TASK").length,
    [notifications]
  );
  const deadlineCount = useMemo(
    () => notifications.filter((n) => n.type === "DEADLINE_REMINDER").length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (activeTab === "unread" && n.isRead) return false;
      if (
        activeTab !== "all" &&
        activeTab !== "unread" &&
        n.type !== activeTab
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = n.title.toLowerCase().includes(query);
        const matchMsg = n.message.toLowerCase().includes(query);
        const matchProject =
          n.projectName?.toLowerCase().includes(query) ||
          n.projectCode?.toLowerCase().includes(query);
        return matchTitle || matchMsg || matchProject;
      }

      return true;
    });
  }, [notifications, activeTab, searchQuery]);

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.isRead) {
      markNotificationAsRead(item.id);
    }
    if (item.linkUrl) {
      router.push(item.linkUrl);
    }
  };

  const hasFilter = searchQuery.trim().length > 0 || activeTab !== "all";

  const columns: CompactColumn<NotificationItem>[] = [
    {
      key: "type",
      header: "Jenis",
      accessor: (item) => {
        const meta = getTypeMeta(item.type);
        return (
          <div className="py-1 whitespace-nowrap">
            <StatusPill tone={meta.tone} label={meta.label} size="sm" showDot={false} />
          </div>
        );
      },
    },
    {
      key: "content",
      header: "Pemberitahuan dan proyek",
      accessor: (item) => (
        <div className="min-w-[260px] space-y-0.5 py-1.5">
          <div className="flex items-center gap-2">
            {!item.isRead && (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-brand"
                title="Belum dibaca"
              >
                <span className="sr-only">Belum dibaca</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => handleNotificationClick(item)}
              className={cn(
                "text-left text-xs transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs",
                !item.isRead
                  ? "font-semibold text-ink-primary"
                  : "font-medium text-ink-secondary"
              )}
            >
              {item.title}
            </button>
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
            {item.message}
          </p>
          {item.projectName && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-ink-muted">
              {item.projectCode && (
                <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-primary tabular-nums">
                  {item.projectCode}
                </span>
              )}
              <span className="max-w-sm truncate font-medium text-ink-secondary">
                {item.projectName}
              </span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Waktu",
      numeric: true,
      accessor: (item) => (
        <span className="whitespace-nowrap text-xs text-ink-muted tabular-nums">
          {formatRelativeTime(item.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Tindakan",
      align: "right",
      accessor: (item) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
          {item.linkUrl && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="gap-1 text-brand hover:bg-brand-subtle hover:text-brand-subtle-text"
              onClick={() => handleNotificationClick(item)}
              title="Buka halaman kerja alur proyek"
            >
              <span>Tinjau</span>
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              if (!item.isRead) {
                markNotificationAsRead(item.id);
              }
            }}
            aria-label={item.isRead ? "Sudah dibaca" : "Tandai sudah dibaca"}
            title={item.isRead ? "Sudah dibaca" : "Tandai sudah dibaca"}
            disabled={item.isRead}
            className="h-11 w-11 sm:h-7 sm:w-7 text-ink-muted hover:text-ink-primary"
          >
            <Check
              className={cn("h-3.5 w-3.5", item.isRead && "text-brand")}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => deleteNotification(item.id)}
            aria-label="Hapus pemberitahuan ini"
            title="Hapus pemberitahuan ini"
            className="h-11 w-11 sm:h-7 sm:w-7 text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-text"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Page Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-line pb-3 md:flex-row md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
              Pusat notifikasi dan pengingat EWS
            </h1>
            {unreadNotificationCount > 0 && (
              <StatusPill
                tone="danger"
                label={`${unreadNotificationCount} baru`}
                size="sm"
                showDot={false}
                className="tabular-nums"
              />
            )}
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Pantau peringatan EWS keterlambatan jadwal, persetujuan AFCE, tugas lapangan, dan pengingat tenggat kebun.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={runningCron}
              onClick={handleRunCron}
              className="gap-1.5 text-xs"
              title="Jalankan pemeriksaan EWS keterlambatan dan tenggat waktu di server"
            >
              {!runningCron && (
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{runningCron ? "Memeriksa EWS..." : "Periksa tenggat EWS"}</span>
            </Button>
          )}

          {unreadNotificationCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => markAllNotificationsAsRead()}
              className="gap-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <span>Tandai semua dibaca</span>
            </Button>
          )}

          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            title="Atur preferensi sakelar notifikasi"
          >
            <Link href="/settings?tab=notifications">
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Pengaturan</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Compact 1-Row KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Total notifikasi</p>
              <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xl font-bold text-ink-primary">
                  {notifications.length}
                </span>
                <span className="text-[11px] text-ink-muted">pemberitahuan</span>
              </div>
            </div>
            <div className="rounded-md bg-brand-subtle p-2 text-brand-subtle-text">
              <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Belum dibaca</p>
              <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xl font-bold text-status-danger-text">
                  {unreadNotificationCount}
                </span>
                <span className="text-[11px] text-ink-muted">perlu ditinjau</span>
              </div>
            </div>
            <div className="rounded-md bg-status-danger-bg p-2 text-status-danger-text">
              <Clock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Peringatan terlambat</p>
              <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xl font-bold text-status-warning-text">
                  {lateCount}
                </span>
                <span className="text-[11px] text-ink-muted">kritis EWS</span>
              </div>
            </div>
            <div className="rounded-md bg-status-warning-bg p-2 text-status-warning-text">
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="flex items-center justify-between gap-2 p-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Tindakan tertunda</p>
              <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xl font-bold text-status-info-text">
                  {pendingCount + taskCount}
                </span>
                <span className="text-[11px] text-ink-muted">persetujuan dan tugas</span>
              </div>
            </div>
            <div className="rounded-md bg-status-info-bg p-2 text-status-info-text">
              <FileClock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar: 44px View-Switcher Tabs + Search */}
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="flex flex-col justify-between gap-2 border-b border-line lg:flex-row lg:items-center lg:pr-3">
          <div
            role="group"
            aria-label="Filter notifikasi"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2 py-1.5"
          >
            {[
              { id: "all", label: `Semua (${notifications.length})` },
              { id: "unread", label: `Belum dibaca (${unreadNotificationCount})` },
              { id: "LATE_PROJECT", label: `Terlambat (${lateCount})` },
              { id: "PENDING_APPROVAL", label: `Persetujuan AFCE (${pendingCount})` },
              { id: "NEW_TASK", label: `Tugas baru (${taskCount})` },
              { id: "DEADLINE_REMINDER", label: `Pengingat tenggat (${deadlineCount})` },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "relative inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors tabular-nums cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isActive
                      ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                      : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative px-3 pb-2.5 lg:w-72 lg:px-0 lg:pb-0">
            <Search
              className="pointer-events-none absolute left-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted lg:left-2.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Cari notifikasi"
              placeholder="Contoh: judul, nama proyek, atau kode"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        {/* Notifications CompactTable */}
        <CompactTable
          columns={columns}
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          density="comfortable"
          isLoading={isLoading}
          loadingMessage="Memuat daftar notifikasi dan peringatan EWS..."
          error={loadError}
          className="rounded-none border-0"
          caption="Daftar notifikasi dan peringatan EWS"
          emptyState={{
            title: searchQuery
              ? "Tidak ada notifikasi yang cocok"
              : "Tidak ada notifikasi di kategori ini",
            description: searchQuery
              ? `Tidak ditemukan notifikasi dengan kata kunci "${searchQuery}". Coba gunakan kata kunci lain.`
              : activeTab === "unread"
              ? "Semua notifikasi sudah dibaca. Tidak ada tindakan persetujuan yang terlewat."
              : "Belum ada catatan notifikasi pada kategori yang dipilih.",
            actionLabel: hasFilter ? "Reset filter" : undefined,
            onAction: hasFilter
              ? () => {
                  setSearchQuery("");
                  setActiveTab("all");
                }
              : undefined,
          }}
        />

        {hasMoreNotifications && (
          <div className="flex items-center justify-center border-t border-line bg-sidebar p-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isLoadingMoreNotifications}
              disabled={isLoadingMoreNotifications}
              onClick={() => void loadMoreNotifications()}
              className="h-8 gap-1.5 text-xs"
            >
              <span>
                {isLoadingMoreNotifications
                  ? "Memuat notifikasi..."
                  : "Muat lebih banyak"}
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* Footer Info Box */}
      {notifications.length > 0 && (
        <div className="flex flex-col justify-between gap-2 rounded-lg border border-line bg-sidebar p-3 text-xs text-ink-secondary sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>
              Sistem EWS memantau deviasi Kurva-S harian dan dokumen AFCE yang menunggu persetujuan.
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setClearConfirmOpen(true)}
            className="min-h-[44px] sm:min-h-0 sm:h-7 self-end text-xs text-status-danger-text hover:bg-status-danger-bg hover:text-status-danger-text sm:self-auto tabular-nums"
          >
            Hapus semua notifikasi ({notifications.length})
          </Button>
        </div>
      )}

      <Dialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus semua notifikasi?</DialogTitle>
            <DialogDescription className="text-xs">
              Seluruh {notifications.length} notifikasi pada pusat pemberitahuan akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setClearConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                void clearAllNotifications();
                setClearConfirmOpen(false);
              }}
            >
              Hapus semua notifikasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
