"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import {
  MasterDataDeleteDialog,
  MasterDataFormField,
  MasterDataRowActions,
  MasterDataToolbar,
} from "@/components/master-data";
import {
  compareTextId,
  isDuplicateCode,
  matchesStatusFilter,
  toggleSortState,
  type LocationUsageCounts,
  type SortState,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn } from "@/lib/utils";
import type { Company, EstateLocation, Region } from "@/types";

type CompanySortKey =
  | "code"
  | "name"
  | "estateCount"
  | "totalHa"
  | "projects"
  | "status";

export interface LocationsCompaniesTabProps {
  companies: Company[];
  locations: EstateLocation[];
  regions: Region[];
  usageCounts: LocationUsageCounts;
  isLoading: boolean;
  loadError: string | null;
  tableDensity: "compact" | "comfortable";
  canManageSystem: boolean;
  onRetry: () => void;
  onAdd: (cmp: Omit<Company, "id" | "updatedAt">) => Promise<boolean>;
  onUpdate: (id: string, cmp: Partial<Company>) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  externalAddTrigger: number;
}

export function LocationsCompaniesTab({
  companies,
  locations,
  regions,
  usageCounts,
  isLoading,
  loadError,
  tableDensity,
  canManageSystem,
  onRetry,
  onAdd,
  onUpdate,
  onDelete,
  externalAddTrigger,
}: LocationsCompaniesTabProps) {
  const formId = useId();
  const codeId = useId();
  const nameId = useId();
  const npwpId = useId();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<CompanySortKey>>({
    key: "code",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [companyCode, setCompanyCode] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyNpwp, setCompanyNpwp] = useState("");
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({});

  const regionMap = useMemo(
    () => new Map(regions.map((r) => [r.id, r])),
    [regions]
  );

  const companyStats = useMemo(() => {
    const stats: Record<
      string,
      { estateCount: number; totalHa: number; regionIds: Set<string> }
    > = {};
    for (const c of companies) {
      stats[c.id] = { estateCount: 0, totalHa: 0, regionIds: new Set() };
    }
    for (const loc of locations) {
      if (stats[loc.companyId]) {
        stats[loc.companyId].estateCount += 1;
        stats[loc.companyId].totalHa += loc.hectares;
        if (loc.regionId) stats[loc.companyId].regionIds.add(loc.regionId);
      }
    }
    return stats;
  }, [companies, locations]);

  const statusCounts = useMemo(() => {
    const active = companies.filter((c) => c.status === "Active").length;
    return {
      all: companies.length,
      active,
      inactive: companies.length - active,
    };
  }, [companies]);

  const handleOpenAdd = () => {
    setEditingCompany(null);
    setCompanyCode(`CMP-${String(companies.length + 1).padStart(2, "0")}`);
    setCompanyName("");
    setCompanyNpwp("");
    setErrors({});
    setDrawerOpen(true);
  };

  const prevTriggerRef = useRef(externalAddTrigger);
  useEffect(() => {
    if (externalAddTrigger > prevTriggerRef.current) {
      prevTriggerRef.current = externalAddTrigger;
      handleOpenAdd();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAddTrigger]);

  const handleOpenEdit = (cmp: Company) => {
    setEditingCompany(cmp);
    setCompanyCode(cmp.code);
    setCompanyName(cmp.name);
    setCompanyNpwp(cmp.npwp || "");
    setErrors({});
    setDrawerOpen(true);
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = companies.filter((c) => {
      if (!matchesStatusFilter(c.status, statusFilter)) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.npwp && c.npwp.toLowerCase().includes(q))
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const sa = companyStats[a.id] ?? { estateCount: 0, totalHa: 0 };
      const sb = companyStats[b.id] ?? { estateCount: 0, totalHa: 0 };
      switch (sort.key) {
        case "code":
          return compareTextId(a.code, b.code) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "estateCount":
          return (sa.estateCount - sb.estateCount) * dir;
        case "totalHa":
          return (sa.totalHa - sb.totalHa) * dir;
        case "projects":
          return (
            ((usageCounts.projectsByCompany[a.id] || 0) -
              (usageCounts.projectsByCompany[b.id] || 0)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        default:
          return 0;
      }
    });
  }, [companies, search, statusFilter, sort, companyStats, usageCounts]);

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== "ALL";

  const handleToggleStatus = async (cmp: Company) => {
    setTogglingId(cmp.id);
    try {
      const nextStatus = cmp.status === "Active" ? "Inactive" : "Active";
      const ok = await onUpdate(cmp.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status perusahaan "${cmp.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const ok = await onDelete(deleteTarget.id);
      if (ok) {
        toast.success(`Perusahaan "${deleteTarget.name}" berhasil dihapus.`);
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
    await handleToggleStatus(target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { code?: string; name?: string } = {};
    const trimmedCode = companyCode.trim();
    const trimmedName = companyName.trim();

    if (!trimmedCode) {
      nextErrors.code = "Kode perusahaan wajib diisi.";
    } else if (
      isDuplicateCode(companies, (c) => c.code, trimmedCode, editingCompany?.id)
    ) {
      nextErrors.code = `Kode perusahaan "${trimmedCode}" sudah terdaftar.`;
    }
    if (!trimmedName) {
      nextErrors.name = "Nama perusahaan wajib diisi.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingCompany) {
        const ok = await onUpdate(editingCompany.id, {
          code: trimmedCode,
          name: trimmedName,
          npwp: companyNpwp.trim() || undefined,
        });
        if (ok) {
          toast.success("Data perusahaan berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await onAdd({
          code: trimmedCode,
          name: trimmedName,
          npwp: companyNpwp.trim() || undefined,
          status: "Active",
        });
        if (ok) {
          toast.success("Perusahaan baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: CompactColumn<Company>[] = [
    {
      key: "code",
      header: "Kode PT",
      width: "110px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (c) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {c.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Perusahaan / Entitas",
      width: "220px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (c) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">
          {c.name}
        </span>
      ),
    },
    {
      key: "npwp",
      header: "Nomor NPWP",
      width: "165px",
      accessor: (c) => (
        <span className="font-mono tabular-nums text-ink-secondary whitespace-nowrap">
          {c.npwp || "-"}
        </span>
      ),
    },
    {
      key: "coverage",
      header: "Cakupan Wilayah",
      accessor: (c) => {
        const stat = companyStats[c.id] || {
          estateCount: 0,
          totalHa: 0,
          regionIds: new Set(),
        };
        const regionIdsArr = Array.from(stat.regionIds);
        return (
          <div className="flex flex-wrap items-center gap-1 py-0.5">
            {regionIdsArr.length === 0 ? (
              <span className="text-ink-muted text-[11px] italic">
                Belum ada kebun terdaftar
              </span>
            ) : (
              regionIdsArr.map((regId) => {
                const r = regionMap.get(regId);
                return (
                  <span
                    key={regId}
                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-status-info-bg text-status-info-text border border-status-info-border"
                  >
                    {r ? r.name : regId}
                  </span>
                );
              })
            )}
            {regionIdsArr.length > 1 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                Multi-Region ({regionIdsArr.length})
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "estateCount",
      header: "Kebun",
      align: "center",
      numeric: true,
      width: "95px",
      sortable: true,
      sortActive: sort.key === "estateCount",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "estateCount", "desc")),
      accessor: (c) => {
        const stat = companyStats[c.id] || { estateCount: 0 };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.estateCount} Kebun
          </span>
        );
      },
    },
    {
      key: "totalHa",
      header: "Total Luas",
      align: "right",
      numeric: true,
      width: "115px",
      sortable: true,
      sortActive: sort.key === "totalHa",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "totalHa", "desc")),
      accessor: (c) => {
        const stat = companyStats[c.id] || { totalHa: 0 };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.totalHa.toLocaleString("id-ID")} Ha
          </span>
        );
      },
    },
    {
      key: "projects",
      header: "Proyek",
      align: "center",
      numeric: true,
      width: "95px",
      sortable: true,
      sortActive: sort.key === "projects",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "projects", "desc")),
      accessor: (c) => {
        const count = usageCounts.projectsByCompany[c.id] || 0;
        return (
          <span
            className={cn(
              "font-mono tabular-nums text-xs whitespace-nowrap",
              count > 0 ? "font-semibold text-ink-primary" : "text-ink-muted"
            )}
          >
            {count} proyek
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "95px",
      sortable: true,
      sortActive: sort.key === "status",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "status")),
      accessor: (c) => <StatusPill status={c.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (c) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={c.status === "Active"}
          entityName={`perusahaan ${c.name}`}
          onEdit={() => handleOpenEdit(c)}
          onToggleStatus={() => void handleToggleStatus(c)}
          onDelete={() => setDeleteTarget(c)}
          isToggling={togglingId === c.id}
        />
      ),
    },
  ];

  const deleteEstateCount = deleteTarget
    ? companyStats[deleteTarget.id]?.estateCount || 0
    : 0;
  const deleteProjectCount = deleteTarget
    ? usageCounts.projectsByCompany[deleteTarget.id] || 0
    : 0;
  const deleteWarning =
    deleteEstateCount > 0 || deleteProjectCount > 0
      ? `Perusahaan ini menaungi ${deleteEstateCount} kebun dan ${deleteProjectCount} proyek aktif. Penghapusan akan ditolak server selama masih memiliki kebun terkait.`
      : null;

  return (
    <div className="space-y-4">
      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode PT, nama perusahaan, atau NPWP..."
        searchAriaLabel="Cari kode atau nama perusahaan"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${companies.length} Perusahaan`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSearch("");
          setStatusFilter("ALL");
        }}
      />

      <CompactTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(c) => c.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={onRetry}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingCompany ? editingCompany.id : null}
        emptyState={{
          title: "Tidak ada perusahaan yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter status."
            : "Tambahkan entitas perusahaan (PT) baru.",
          actionLabel: hasActiveFilters ? "Reset Filter" : undefined,
          onAction: hasActiveFilters
            ? () => {
                setSearch("");
                setStatusFilter("ALL");
              }
            : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="sm"
        code={editingCompany?.code}
        status={editingCompany ? <StatusPill status={editingCompany.status} size="sm" /> : undefined}
        title={editingCompany ? "Ubah Perusahaan (PT)" : "Tambah Perusahaan Baru"}
        description="Entitas badan hukum pemilik aset kebun perkebunan dan pembatas akses data (scope PT)."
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
              {editingCompany ? "Simpan Perubahan" : "Simpan Perusahaan"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <MasterDataFormField
            id={codeId}
            label="Kode Perusahaan"
            required
            error={errors.code}
          >
            <Input
              id={codeId}
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value);
                if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
              }}
              placeholder="Contoh: PTPN4 / CMP-01"
              error={Boolean(errors.code)}
              aria-describedby={errors.code ? `${codeId}-error` : undefined}
              className="h-9 font-mono text-xs uppercase"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={nameId}
            label="Nama Perusahaan / PT"
            required
            error={errors.name}
          >
            <Input
              id={nameId}
              value={companyName}
              onChange={(e) => {
                setCompanyName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: PT Perkebunan Nusantara IV"
              error={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              className="h-9 text-xs"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={npwpId}
            label="Nomor Pokok Wajib Pajak (NPWP)"
            hint="Opsional, format standar 15/16 digit pajak."
          >
            <Input
              id={npwpId}
              value={companyNpwp}
              onChange={(e) => setCompanyNpwp(e.target.value)}
              placeholder="01.001.234.5-012.000"
              className="h-9 font-mono text-xs"
            />
          </MasterDataFormField>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus Data Perusahaan"
        entityLabel="perusahaan"
        entityName={deleteTarget?.name}
        entityCode={deleteTarget?.code}
        usageWarning={deleteWarning}
        isDeleting={isDeleting}
        onConfirm={() => void handleDelete()}
        onDeactivateInstead={
          deleteTarget?.status === "Active" && Boolean(deleteWarning)
            ? () => void handleDeactivateInstead()
            : undefined
        }
        confirmLabel="Hapus Perusahaan"
      />
    </div>
  );
}
