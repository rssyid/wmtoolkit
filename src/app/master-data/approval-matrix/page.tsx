"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  ChevronLeft,
  Info,
  Plus,
  Edit2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { CurrencyText } from "@/components/shared/currency-text";
import { useAppState } from "@/context/app-state-context";
import {
  ApprovalMatrixRule,
  ApprovalLevel,
  APPROVAL_LEVEL_LABELS,
  APPROVAL_LEVEL_ORDER,
} from "@/types";
import { formatIDR, cn } from "@/lib/utils";
import { toast } from "sonner";

// Level Toggle Cell
interface LevelCellProps {
  tierId: string;
  levelIndex: number;
  isActive: boolean;
  roleName: string;
  disabled?: boolean;
  onToggle: (tierId: string, levelIndex: number) => void;
}

function LevelCell({ tierId, levelIndex, isActive, roleName, disabled = false, onToggle }: LevelCellProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={isActive}
          onClick={() => onToggle(tierId, levelIndex)}
          className={cn(
            "flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-150 mx-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60 disabled:cursor-not-allowed",
            isActive
              ? "bg-status-success-bg text-status-success-text hover:bg-brand-subtle ring-1 ring-[var(--status-success-border)]"
              : "bg-sidebar text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
          )}
          aria-label={`${isActive ? "Nonaktifkan" : "Aktifkan"} Level ${levelIndex + 1}: ${roleName}`}
        >
          {isActive ? (
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Circle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {isActive ? (
          <span>
            <strong>Level {levelIndex + 1}: {roleName}</strong> aktif - klik untuk nonaktifkan
          </span>
        ) : (
          <span>Klik untuk aktifkan <strong>Level {levelIndex + 1}: {roleName}</strong></span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

// Main Page
export default function MasterDataApprovalMatrixPage() {
  const {
    approvalMatrix,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    toggleApprovalLevel,
    updateApprovalMatrixRule,
    addApprovalMatrixRule,
    deleteApprovalMatrixRule,
  } = useAppState();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<ApprovalMatrixRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApprovalMatrixRule | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  // Dialog form states (only name + range)
  const [tierName, setTierName] = useState("");
  const [minValue, setMinValue] = useState<number>(0);
  const [maxValue, setMaxValue] = useState<number>(100000000);

  const handleOpenAdd = () => {
    setEditingTier(null);
    setTierName(`Tier Khusus ${approvalMatrix.length + 1}`);
    setMinValue(500000000);
    setMaxValue(1000000000);
    setDialogOpen(true);
  };

  const handleOpenEdit = (tier: ApprovalMatrixRule) => {
    setEditingTier(tier);
    setTierName(tier.tierName);
    setMinValue(tier.minValue);
    setMaxValue(tier.maxValue);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const ok = await deleteApprovalMatrixRule(deleteTarget.id);
      if (ok) {
        toast.success(`Tingkatan ${deleteTarget.tierName} berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!tierName.trim()) {
      toast.error("Nama tingkatan wajib diisi");
      return;
    }
    if (minValue < 0 || maxValue < minValue) {
      toast.error("Batas Max harus lebih besar atau sama dengan Batas Min (min >= 0)");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingTier) {
        const ok = await updateApprovalMatrixRule(editingTier.id, {
          tierName: tierName.trim(),
          minValue,
          maxValue,
        });
        if (ok) {
          toast.success("Parameter tier berhasil diperbarui!");
          setDialogOpen(false);
        }
      } else {
        const ok = await addApprovalMatrixRule({
          tierName: tierName.trim(),
          minValue,
          maxValue,
          levels: Array(9).fill(null) as (ApprovalLevel | null)[],
          active: true,
        });
        if (ok) {
          toast.success("Tingkatan persetujuan baru ditambahkan! Aktifkan level via toggle di tabel.");
          setDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleLevel = async (tierId: string, levelIndex: number) => {
    const key = `${tierId}-${levelIndex}`;
    setTogglingKey(key);
    try {
      await Promise.resolve(toggleApprovalLevel(tierId, levelIndex));
    } finally {
      setTogglingKey(null);
    }
  };

  // Count active tiers
  const activeTierCount = approvalMatrix.filter((t) => t.active).length;

  const matrixColumns: CompactColumn<ApprovalMatrixRule>[] = [
    {
      key: "tierName",
      header: "Tingkatan (Tier)",
      width: "190px",
      headerClassName: "sm:sticky sm:left-0 z-10 bg-sidebar border-r border-line",
      cellClassName: "sm:sticky sm:left-0 z-10 bg-surface border-r border-line",
      accessor: (tier) => {
        const activeCount = Array(9)
          .fill(null)
          .map((_, i) => tier.levels?.[i] ?? null)
          .filter(Boolean).length;
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-semibold text-ink-primary">{tier.tierName}</span>
            {activeCount > 0 && (
              <span className="text-[10px] text-brand-subtle-text font-mono tabular-nums bg-brand-subtle border border-brand-border px-1.5 py-0.5 rounded">
                {activeCount} level
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "minValue",
      header: "Batas Min",
      align: "right",
      numeric: true,
      width: "125px",
      accessor: (tier) => (
        <CurrencyText value={tier.minValue} className="font-mono text-ink-secondary whitespace-nowrap" />
      ),
    },
    {
      key: "maxValue",
      header: "Batas Max",
      align: "right",
      numeric: true,
      width: "130px",
      accessor: (tier) =>
        tier.maxValue > 10000000000 ? (
          <span className="font-mono text-ink-primary font-medium whitespace-nowrap">Tak Terbatas</span>
        ) : (
          <CurrencyText value={tier.maxValue} className="font-mono font-medium text-ink-primary whitespace-nowrap" />
        ),
    },
    ...APPROVAL_LEVEL_ORDER.map(
      (role, levelIndex): CompactColumn<ApprovalMatrixRule> => ({
        key: `level-${role}`,
        header: `L${levelIndex + 1} ${role}`,
        align: "center",
        width: "58px",
        accessor: (tier) => {
          const isActive = (tier.levels?.[levelIndex] ?? null) !== null;
          return (
            <LevelCell
              tierId={tier.id}
              levelIndex={levelIndex}
              isActive={isActive}
              roleName={APPROVAL_LEVEL_LABELS[role]}
              disabled={!canManageSystem || togglingKey === `${tier.id}-${levelIndex}`}
              onToggle={handleToggleLevel}
            />
          );
        },
      })
    ),
    {
      key: "status",
      header: "Status",
      align: "center",
      width: "85px",
      accessor: (tier) => (
        <StatusPill status={tier.active ? "Active" : "Inactive"} size="sm" />
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "110px",
      accessor: (tier) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEdit(tier)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus tier ${tier.tierName}`}
            onClick={() => setDeleteTarget(tier)}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <span className="text-[11px] text-ink-muted">Hanya baca</span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/master-data"
            className="text-xs text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1 mb-1 transition-colors duration-150 rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kembali ke Master Data
          </Link>
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Konfigurasi Matriks Persetujuan AFCE
          </h1>
          <p className="text-xs text-ink-secondary">
            Standar Operasional Prosedur (SOP) batasan wewenang otorisasi anggaran belanja modal
            teknik perkebunan.
          </p>
        </div>

        {canManageSystem && (
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Tingkatan Baru
          </Button>
        )}
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat mengubah konfigurasi Matriks Persetujuan AFCE.
        </div>
      )}

      {/* Info Card */}
      <div className="p-3.5 rounded-lg border border-brand-border bg-brand-subtle text-xs text-brand-subtle-text flex items-start gap-2.5">
        <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">Cara Penggunaan Matriks Persetujuan:</p>
          <p className="text-ink-secondary leading-relaxed">
            Klik ikon centang atau lingkaran pada setiap kolom level untuk mengaktifkan atau menonaktifkan pejabat
            penyetuju per tier nilai. Level dapat diaktifkan secara bebas tanpa harus berurutan -
            misalnya Tier tertentu bisa mengharuskan persetujuan WM, GEM, dan CFO saja. Terdapat{" "}
            <strong className="text-ink-primary">9 level hierarki</strong>:{" "}
            {"WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman."}
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-ink-secondary px-0.5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="flex items-center justify-center w-6 h-6 rounded bg-status-success-bg ring-1 ring-[var(--status-success-border)]">
              <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>Level aktif (wajib approve)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="flex items-center justify-center w-6 h-6 rounded bg-sidebar border border-line-subtle">
              <Circle className="w-3 h-3 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>Tidak aktif (klik untuk aktifkan)</span>
          </div>
        </div>
        <span className="text-xs text-ink-muted font-mono tabular-nums">
          {activeTierCount} Tingkatan Aktif
        </span>
      </div>

      {/* Table */}
      <TooltipProvider delayDuration={200}>
        <CompactTable
          columns={matrixColumns}
          data={approvalMatrix}
          keyExtractor={(tier) => tier.id}
          density={tableDensity}
          isLoading={isLoading}
          error={loadError}
          onRetry={() => void refreshFromDatabase()}
          emptyState={{
            title: "Belum ada tingkatan persetujuan",
            description: 'Klik "+ Tambah Tingkatan Baru" untuk membuat aturan matriks SOP.',
          }}
        />
      </TooltipProvider>

      {/* Add / Edit Tier Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingTier ? "Ubah Parameter Tier" : "Tambah Tingkatan Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingTier
                ? "Sesuaikan nama dan batasan nilai nominal tier ini."
                : "Isi nama dan rentang nilai. Level penyetuju dapat diatur via toggle di tabel setelah tier tersimpan."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1 text-xs">
            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nama Tingkatan (Tier) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder="Contoh: Belanja Modal Skala Mega"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-ink-primary block mb-1">Nilai Min (Rp)</label>
                <Input
                  type="number"
                  value={minValue}
                  onChange={(e) => setMinValue(Number(e.target.value))}
                  className="font-mono tabular-nums text-xs"
                  min={0}
                />
              </div>
              <div>
                <label className="font-semibold text-ink-primary block mb-1">Nilai Max (Rp)</label>
                <Input
                  type="number"
                  value={maxValue}
                  onChange={(e) => setMaxValue(Number(e.target.value))}
                  className="font-mono tabular-nums text-xs"
                  min={0}
                />
              </div>
            </div>

            {minValue > 0 && maxValue > 0 && (
              <div className="rounded bg-sidebar border border-line-subtle px-3 py-2 text-ink-secondary font-mono tabular-nums text-[11px]">
                {formatIDR(minValue)} - {maxValue > 10000000000 ? "Tak Terbatas" : formatIDR(maxValue)}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialogOpen(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Menyimpan..." : editingTier ? "Simpan Perubahan" : "Simpan Tier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base text-status-danger-text">Hapus Tingkatan Persetujuan</DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus tingkatan{" "}
              <strong className="text-ink-primary">{deleteTarget?.tierName}</strong> dari database?
              Aturan otorisasi untuk rentang nilai ini akan dihapus.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0 mt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Menghapus..." : "Hapus Tingkatan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
