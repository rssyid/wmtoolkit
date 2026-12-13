"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Circle,
  Loader2,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { CurrencyText } from "@/components/shared/currency-text";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import {
  MasterDataDeleteDialog,
  MasterDataFormField,
  MasterDataPageHeader,
  MasterDataRowActions,
  MasterDataToolbar,
} from "@/components/master-data";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  findMatchingApprovalTier,
  getActiveLevelsFromTier,
} from "@/lib/approval-matrix-utils";
import {
  analyzeApprovalMatrixCoverage,
  checkTierRangeOverlap,
  matchesStatusFilter,
  UNLIMITED_APPROVAL_MAX,
  UNLIMITED_APPROVAL_THRESHOLD,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn, formatIDR } from "@/lib/utils";
import {
  APPROVAL_LEVEL_LABELS,
  APPROVAL_LEVEL_ORDER,
  type ApprovalLevel,
  type ApprovalMatrixRule,
} from "@/types";

interface LevelCellProps {
  tierId: string;
  levelIndex: number;
  isActive: boolean;
  isUpdating: boolean;
  roleName: string;
  disabled?: boolean;
  onToggle: (tierId: string, levelIndex: number) => void;
}

function LevelCell({
  tierId,
  levelIndex,
  isActive,
  isUpdating,
  roleName,
  disabled = false,
  onToggle,
}: LevelCellProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          disabled={disabled || isUpdating}
          aria-pressed={isActive}
          onClick={() => onToggle(tierId, levelIndex)}
          className={cn(
            "flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-md transition-colors duration-150 mx-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60 disabled:cursor-not-allowed",
            isActive
              ? "bg-status-success-bg text-status-success-text hover:bg-brand-subtle ring-1 ring-[var(--status-success-border)]"
              : "bg-sidebar text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
          )}
          aria-label={`${isActive ? "Nonaktifkan" : "Aktifkan"} Level ${levelIndex + 1}: ${roleName}`}
        >
          {isUpdating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : isActive ? (
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Circle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {isActive ? (
          <span>
            <strong>
              Level {levelIndex + 1}: {roleName}
            </strong>{" "}
            aktif, klik untuk nonaktifkan
          </span>
        ) : (
          <span>
            Klik untuk aktifkan{" "}
            <strong>
              Level {levelIndex + 1}: {roleName}
            </strong>
          </span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

const SIMULATOR_PRESETS = [
  { label: "Rp50 juta", value: 50_000_000 },
  { label: "Rp250 juta", value: 250_000_000 },
  { label: "Rp1 miliar", value: 1_000_000_000 },
  { label: "Rp5 miliar", value: 5_000_000_000 },
];

export default function MasterDataApprovalMatrixPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    approvalMatrix,
    refreshMasterDataSlice,
    toggleApprovalLevel,
    updateApprovalMatrixRule,
    addApprovalMatrixRule,
    deleteApprovalMatrixRule,
  } = useMasterDataState();
  const { afces, refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

  const formId = useId();
  const tierNameId = useId();
  const minValId = useId();
  const maxValId = useId();
  const unlimitedId = useId();
  const simInputId = useId();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [simInput, setSimInput] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<ApprovalMatrixRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApprovalMatrixRule | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [togglingTierId, setTogglingTierId] = useState<string | null>(null);

  const [tierName, setTierName] = useState("");
  const [minValue, setMinValue] = useState<string>("0");
  const [maxValue, setMaxValue] = useState<string>("100000000");
  const [isUnlimitedMax, setIsUnlimitedMax] = useState(false);
  const [errors, setErrors] = useState<{
    tierName?: string;
    minValue?: string;
    maxValue?: string;
  }>({});

  const statusCounts = useMemo(() => {
    const active = approvalMatrix.filter((t) => t.active).length;
    return {
      all: approvalMatrix.length,
      active,
      inactive: approvalMatrix.length - active,
    };
  }, [approvalMatrix]);

  const activeAfcesCount = useMemo(
    () => (afces || []).filter((a) => !a.deletedAt).length,
    [afces]
  );

  const maxCeilingLabel = useMemo(() => {
    const active = approvalMatrix.filter((t) => t.active);
    if (active.length === 0) return "-";
    const maxVal = Math.max(...active.map((t) => Number(t.maxValue) || 0));
    return maxVal > UNLIMITED_APPROVAL_THRESHOLD
      ? "Tak terbatas"
      : formatIDR(maxVal);
  }, [approvalMatrix]);

  const coverageIssues = useMemo(
    () => analyzeApprovalMatrixCoverage(approvalMatrix),
    [approvalMatrix]
  );

  const simNumericValue = useMemo(() => {
    const cleaned = simInput.replace(/[^\d]/g, "");
    if (!cleaned) return null;
    const val = Number(cleaned);
    return Number.isFinite(val) && val > 0 ? val : null;
  }, [simInput]);

  const simulatedMatch = useMemo(() => {
    if (simNumericValue === null) return null;
    const activeOnly = approvalMatrix.filter((t) => t.active);
    const tier = findMatchingApprovalTier(simNumericValue, activeOnly);
    if (!tier) return { tier: null, levels: [] as ApprovalLevel[] };
    const matchesRange =
      simNumericValue >= tier.minValue && simNumericValue <= tier.maxValue;
    if (!matchesRange) {
      return { tier: null, levels: [] as ApprovalLevel[] };
    }
    return {
      tier,
      levels: getActiveLevelsFromTier(tier),
    };
  }, [simNumericValue, approvalMatrix]);

  const filteredMatrix = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvalMatrix.filter((tier) => {
      if (!matchesStatusFilter(tier.active, statusFilter)) return false;
      if (!q) return true;
      return tier.tierName.toLowerCase().includes(q);
    });
  }, [approvalMatrix, search, statusFilter]);

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== "ALL";

  const handleOpenAdd = () => {
    setEditingTier(null);
    setTierName(`Tier Khusus ${approvalMatrix.length + 1}`);
    setMinValue("500000000");
    setMaxValue("1000000000");
    setIsUnlimitedMax(false);
    setErrors({});
    setDrawerOpen(true);
  };

  const handleOpenEdit = (tier: ApprovalMatrixRule) => {
    const unlimited = tier.maxValue > UNLIMITED_APPROVAL_THRESHOLD;
    setEditingTier(tier);
    setTierName(tier.tierName);
    setMinValue(String(tier.minValue));
    setMaxValue(unlimited ? String(UNLIMITED_APPROVAL_MAX) : String(tier.maxValue));
    setIsUnlimitedMax(unlimited);
    setErrors({});
    setDrawerOpen(true);
  };

  const handleToggleTierStatus = async (tier: ApprovalMatrixRule) => {
    setTogglingTierId(tier.id);
    try {
      const nextActive = !tier.active;
      const ok = await updateApprovalMatrixRule(tier.id, { active: nextActive });
      if (ok) {
        toast.success(
          `Tier "${tier.tierName}" diubah menjadi ${nextActive ? "Aktif" : "Nonaktif"}.`
        );
      }
    } finally {
      setTogglingTierId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const ok = await deleteApprovalMatrixRule(deleteTarget.id);
      if (ok) {
        toast.success(`Tingkatan "${deleteTarget.tierName}" berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeactivateInstead = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await handleToggleTierStatus(target);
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

  const parsedMin = Number(minValue);
  const parsedMax = isUnlimitedMax ? UNLIMITED_APPROVAL_MAX : Number(maxValue);

  const liveOverlapTiers = useMemo(() => {
    if (!drawerOpen) return [];
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) return [];
    if (parsedMin < 0 || parsedMax < parsedMin) return [];
    return checkTierRangeOverlap(
      { minValue: parsedMin, maxValue: parsedMax },
      approvalMatrix,
      editingTier?.id
    );
  }, [drawerOpen, parsedMin, parsedMax, approvalMatrix, editingTier]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    const trimmedName = tierName.trim();

    if (!trimmedName) {
      nextErrors.tierName = "Nama tingkatan wajib diisi.";
    }
    if (Number.isNaN(parsedMin) || parsedMin < 0) {
      nextErrors.minValue = "Nilai minimum harus 0 atau lebih.";
    }
    if (!isUnlimitedMax && (Number.isNaN(parsedMax) || parsedMax < parsedMin)) {
      nextErrors.maxValue =
        "Nilai maksimum harus sama dengan atau lebih besar dari nilai minimum.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingTier) {
        const ok = await updateApprovalMatrixRule(editingTier.id, {
          tierName: trimmedName,
          minValue: parsedMin,
          maxValue: parsedMax,
        });
        if (ok) {
          toast.success("Parameter tier berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await addApprovalMatrixRule({
          tierName: trimmedName,
          minValue: parsedMin,
          maxValue: parsedMax,
          levels: Array(9).fill(null) as (ApprovalLevel | null)[],
          active: true,
        });
        if (ok) {
          toast.success(
            "Tingkatan baru ditambahkan. Aktifkan pejabat penyetuju lewat tombol level di tabel."
          );
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const matrixColumns: CompactColumn<ApprovalMatrixRule>[] = [
    {
      key: "tierName",
      header: "Tingkatan (tier)",
      width: "195px",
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
            <span
              className={cn(
                "text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border",
                activeCount > 0
                  ? "text-brand-subtle-text bg-brand-subtle border-brand-border"
                  : "text-status-warning-text bg-status-warning-bg border-status-warning-border"
              )}
            >
              {activeCount} level
            </span>
          </div>
        );
      },
    },
    {
      key: "minValue",
      header: "Batas minimum",
      align: "right",
      numeric: true,
      width: "130px",
      accessor: (tier) => (
        <CurrencyText
          value={tier.minValue}
          className="font-mono text-ink-secondary whitespace-nowrap"
        />
      ),
    },
    {
      key: "maxValue",
      header: "Batas maksimum",
      align: "right",
      numeric: true,
      width: "135px",
      accessor: (tier) =>
        tier.maxValue > UNLIMITED_APPROVAL_THRESHOLD ? (
          <span className="font-mono text-ink-primary font-medium whitespace-nowrap">
            Tak terbatas
          </span>
        ) : (
          <CurrencyText
            value={tier.maxValue}
            className="font-mono font-medium text-ink-primary whitespace-nowrap"
          />
        ),
    },
    ...APPROVAL_LEVEL_ORDER.map(
      (role, levelIndex): CompactColumn<ApprovalMatrixRule> => ({
        key: `level-${role}`,
        header: `L${levelIndex + 1} ${role}`,
        align: "center",
        width: "60px",
        accessor: (tier) => {
          const isActive = (tier.levels?.[levelIndex] ?? null) !== null;
          return (
            <LevelCell
              tierId={tier.id}
              levelIndex={levelIndex}
              isActive={isActive}
              isUpdating={togglingKey === `${tier.id}-${levelIndex}`}
              roleName={APPROVAL_LEVEL_LABELS[role]}
              disabled={!canManageSystem}
              onToggle={(id, idx) => void handleToggleLevel(id, idx)}
            />
          );
        },
      })
    ),
    {
      key: "status",
      header: "Status",
      align: "center",
      width: "90px",
      accessor: (tier) => (
        <StatusPill status={tier.active ? "Active" : "Inactive"} size="sm" />
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (tier) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={tier.active}
          entityName={`tier ${tier.tierName}`}
          onEdit={() => handleOpenEdit(tier)}
          onToggleStatus={() => void handleToggleTierStatus(tier)}
          onDelete={() => setDeleteTarget(tier)}
          isToggling={togglingTierId === tier.id}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Konfigurasi matriks persetujuan AFCE"
        description="Aturan batas wewenang persetujuan anggaran belanja modal teknik perkebunan."
        icon={ShieldCheck}
        canManageSystem={canManageSystem}
        readOnlyMessage="Mode baca aktif. Hanya Admin yang dapat mengubah konfigurasi matriks persetujuan AFCE."
        actions={
          canManageSystem ? (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenAdd}
              className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tambah tingkatan baru</span>
            </Button>
          ) : undefined
        }
        summaryItems={[
          {
            label: "Tier aktif",
            value: `${statusCounts.active}/${statusCounts.all}`,
            tone: statusCounts.active > 0 ? "success" : "danger",
            hint: `${statusCounts.inactive} nonaktif`,
          },
          {
            label: "Pagu tertinggi aktif",
            value: maxCeilingLabel,
            hint: "Batas atas tier berlaku",
          },
          {
            label: "Hierarki pejabat",
            value: "9 level",
            hint: "WM hingga Chairman",
          },
          {
            label: "Dokumen AFCE",
            value: activeAfcesCount,
            hint: "Mengacu pada matriks ini",
          },
        ]}
      />

      {/* Panel Kesehatan Cakupan Rentang */}
      {coverageIssues.length > 0 ? (
        <section
          role="alert"
          aria-label="Peringatan kesehatan cakupan matriks"
          className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-status-warning-text">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Ditemukan {coverageIssues.length} catatan pada cakupan rentang pagu matriks persetujuan:
            </span>
          </div>
          <ul className="space-y-1 text-xs text-ink-primary pl-6 list-disc">
            {coverageIssues.map((issue, idx) => (
              <li
                key={`${issue.type}-${idx}`}
                className={cn(
                  "leading-relaxed",
                  issue.severity === "danger"
                    ? "text-status-danger-text font-medium"
                    : "text-ink-secondary"
                )}
              >
                {issue.message}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div
          role="status"
          className="rounded-lg border border-status-success-border bg-status-success-bg px-3.5 py-2.5 flex items-center gap-2 text-xs text-status-success-text"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Cakupan rentang pagu aktif terverifikasi berkesinambungan tanpa celah atau tumpang tindih.
          </span>
        </div>
      )}

      {/* Simulator Pagu AFCE Interaktif */}
      <section
        aria-labelledby="afce-simulator-heading"
        className="rounded-lg border border-line bg-surface p-3.5 space-y-3"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="size-8 rounded-md border border-line bg-sidebar text-brand flex items-center justify-center shrink-0 mt-0.5">
              <Calculator className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="afce-simulator-heading"
                className="text-xs font-semibold text-ink-primary"
              >
                Simulator pagu AFCE
              </h2>
              <p className="text-[11px] text-ink-secondary">
                Masukkan nominal usulan AFCE untuk menguji tier yang cocok dan urutan pejabat penyetujunya.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <label htmlFor={simInputId} className="sr-only">
                Nominal simulasi pagu AFCE dalam Rupiah
              </label>
              <Input
                id={simInputId}
                type="number"
                min={0}
                placeholder="Contoh: 250000000"
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                className="h-10 sm:h-8 font-mono tabular-nums text-xs"
              />
            </div>

            {SIMULATOR_PRESETS.map((preset) => (
              <Button
                key={preset.value}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSimInput(String(preset.value))}
                className={cn(
                  "min-h-[40px] sm:min-h-0 sm:h-8 text-xs font-mono tabular-nums",
                  simNumericValue === preset.value &&
                    "border-brand-border bg-brand-subtle text-brand-subtle-text"
                )}
              >
                {preset.label}
              </Button>
            ))}

            {simInput && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSimInput("")}
                className="min-h-[40px] sm:min-h-0 sm:h-8 text-xs"
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {simulatedMatch && simNumericValue !== null && (
          <div className="rounded-md border border-line-subtle bg-sidebar px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            {simulatedMatch.tier ? (
              <>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-ink-secondary">
                      Nominal{" "}
                      <strong className="font-mono tabular-nums text-ink-primary">
                        {formatIDR(simNumericValue)}
                      </strong>{" "}
                      masuk ke:
                    </span>
                    <span className="font-semibold text-brand-subtle-text">
                      {simulatedMatch.tier.tierName}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {simulatedMatch.levels.map((lvl, idx) => (
                    <React.Fragment key={lvl}>
                      <span className="px-2 py-0.5 rounded border border-brand-border bg-brand-subtle text-brand-subtle-text font-mono text-[11px] font-semibold">
                        {lvl}
                      </span>
                      {idx < simulatedMatch.levels.length - 1 && (
                        <span className="text-ink-muted text-[11px]" aria-hidden="true">
                          &gt;
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-status-danger-text font-medium">
                Tidak ada tier aktif yang mencakup nominal{" "}
                <span className="font-mono tabular-nums">
                  {formatIDR(simNumericValue)}
                </span>
                . Periksa rentang tier di tabel.
              </p>
            )}
          </div>
        )}
      </section>

      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama tingkatan (tier)..."
        searchAriaLabel="Cari nama tingkatan matriks persetujuan"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredMatrix.length} dari ${approvalMatrix.length} tingkatan`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSearch("");
          setStatusFilter("ALL");
        }}
        filters={
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary pl-1">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="w-3.5 h-3.5 text-status-success-text"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Level aktif</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Circle
                className="w-3.5 h-3.5 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Nonaktif</span>
            </span>
          </div>
        }
      />

      <TooltipProvider delayDuration={200}>
        <CompactTable
          columns={matrixColumns}
          data={filteredMatrix}
          keyExtractor={(tier) => tier.id}
          density={tableDensity}
          isLoading={isLoading}
          error={loadError}
          onRetry={() => void handleRetryLoad()}
          selectedRowKey={
            drawerOpen && editingTier
              ? editingTier.id
              : simulatedMatch?.tier?.id ?? null
          }
          emptyState={{
            title: hasActiveFilters
              ? "Tidak ada tingkatan yang cocok"
              : "Belum ada tingkatan persetujuan",
            description: hasActiveFilters
              ? "Ubah kata kunci pencarian atau reset filter status."
              : 'Pilih "Tambah tingkatan baru" untuk membuat aturan matriks SOP.',
            actionLabel: hasActiveFilters ? "Reset filter" : undefined,
            onAction: hasActiveFilters
              ? () => {
                  setSearch("");
                  setStatusFilter("ALL");
                }
              : undefined,
          }}
        />
      </TooltipProvider>

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="sm"
        status={
          editingTier ? (
            <StatusPill
              status={editingTier.active ? "Active" : "Inactive"}
              size="sm"
            />
          ) : undefined
        }
        title={editingTier ? "Ubah parameter tier" : "Tambah tingkatan baru"}
        description={
          editingTier
            ? "Sesuaikan nama tingkatan dan rentang batas pagu anggaran AFCE."
            : "Tentukan nama dan rentang nominal. Level pejabat penyetuju dapat diaktifkan di tabel setelah disimpan."
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDrawerOpen(false)}
              disabled={isSubmitting}
              className="min-h-[44px] sm:min-h-0"
            >
              Batal
            </Button>
            <Button
              type="submit"
              form={formId}
              size="sm"
              isLoading={isSubmitting}
              className="min-h-[44px] sm:min-h-0"
            >
              {editingTier ? "Simpan perubahan" : "Simpan tier"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <MasterDataFormField
            id={tierNameId}
            label="Nama tingkatan (tier)"
            required
            error={errors.tierName}
          >
            <Input
              id={tierNameId}
              value={tierName}
              onChange={(e) => {
                setTierName(e.target.value);
                if (errors.tierName)
                  setErrors((prev) => ({ ...prev, tierName: undefined }));
              }}
              placeholder="Contoh: Belanja Modal Skala Mega"
              error={Boolean(errors.tierName)}
              aria-describedby={errors.tierName ? `${tierNameId}-error` : undefined}
              className="h-9 text-xs"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={minValId}
            label="Nilai minimum (Rp)"
            error={errors.minValue}
          >
            <Input
              id={minValId}
              type="number"
              min={0}
              value={minValue}
              onChange={(e) => {
                setMinValue(e.target.value);
                if (errors.minValue)
                  setErrors((prev) => ({ ...prev, minValue: undefined }));
              }}
              error={Boolean(errors.minValue)}
              aria-describedby={errors.minValue ? `${minValId}-error` : undefined}
              className="h-9 font-mono tabular-nums text-xs"
            />
          </MasterDataFormField>

          <div className="space-y-2">
            <label
              htmlFor={unlimitedId}
              className="inline-flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer"
            >
              <input
                id={unlimitedId}
                type="checkbox"
                checked={isUnlimitedMax}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsUnlimitedMax(checked);
                  if (checked) {
                    setMaxValue(String(UNLIMITED_APPROVAL_MAX));
                    setErrors((prev) => ({ ...prev, maxValue: undefined }));
                  } else if (Number(maxValue) > UNLIMITED_APPROVAL_THRESHOLD) {
                    setMaxValue(String(Math.max(parsedMin || 0, 1_000_000_000)));
                  }
                }}
                className="h-4 w-4 rounded-xs border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
              <span>Tanpa batas atas (tak terbatas)</span>
            </label>

            <MasterDataFormField
              id={maxValId}
              label="Nilai maksimum (Rp)"
              error={errors.maxValue}
            >
              <Input
                id={maxValId}
                type="number"
                min={0}
                disabled={isUnlimitedMax}
                value={isUnlimitedMax ? String(UNLIMITED_APPROVAL_MAX) : maxValue}
                onChange={(e) => {
                  setMaxValue(e.target.value);
                  if (errors.maxValue)
                    setErrors((prev) => ({ ...prev, maxValue: undefined }));
                }}
                error={Boolean(errors.maxValue)}
                aria-describedby={errors.maxValue ? `${maxValId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>
          </div>

          {!Number.isNaN(parsedMin) &&
            !Number.isNaN(parsedMax) &&
            parsedMin >= 0 &&
            parsedMax >= parsedMin && (
              <div className="rounded-md bg-sidebar border border-line-subtle px-3 py-2 text-xs space-y-1">
                <p className="text-ink-muted">Pratinjau rentang tier</p>
                <p className="font-mono tabular-nums font-semibold text-ink-primary">
                  {formatIDR(parsedMin)} sampai{" "}
                  {isUnlimitedMax || parsedMax > UNLIMITED_APPROVAL_THRESHOLD
                    ? "Tak terbatas"
                    : formatIDR(parsedMax)}
                </p>
              </div>
            )}

          {liveOverlapTiers.length > 0 && (
            <div
              role="note"
              className="rounded-md border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs text-status-warning-text space-y-1"
            >
              <p className="font-semibold">Rentang berpotensi tumpang tindih</p>
              <p className="leading-relaxed">
                Rentang ini beririsan dengan{" "}
                {liveOverlapTiers.map((t) => `"${t.tierName}"`).join(", ")}.
              </p>
            </div>
          )}
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus tingkatan persetujuan"
        entityLabel="tingkatan persetujuan"
        entityName={deleteTarget?.tierName}
        usageWarning={
          deleteTarget?.active
            ? "Tingkatan ini sedang aktif. Sebaiknya nonaktifkan saja jika masih dipakai sebagai referensi historis AFCE."
            : null
        }
        isDeleting={isDeleting}
        onConfirm={() => void handleDelete()}
        onDeactivateInstead={
          deleteTarget?.active ? () => void handleDeactivateInstead() : undefined
        }
        confirmLabel="Hapus tingkatan"
      />
    </div>
  );
}
