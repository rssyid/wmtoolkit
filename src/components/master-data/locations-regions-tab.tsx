"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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

type RegionSortKey =
  | "code"
  | "name"
  | "estateCount"
  | "totalHa"
  | "projects"
  | "status";

export interface LocationsRegionsTabProps {
  regions: Region[];
  locations: EstateLocation[];
  companies: Company[];
  usageCounts: LocationUsageCounts;
  isLoading: boolean;
  loadError: string | null;
  tableDensity: "compact" | "comfortable";
  canManageSystem: boolean;
  onRetry: () => void;
  onAdd: (reg: Omit<Region, "id" | "updatedAt">) => Promise<boolean>;
  onUpdate: (id: string, reg: Partial<Region>) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  externalAddTrigger: number;
}

export function LocationsRegionsTab({
  regions,
  locations,
  companies,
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
}: LocationsRegionsTabProps) {
  const formId = useId();
  const codeId = useId();
  const nameId = useId();
  const descId = useId();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<RegionSortKey>>({
    key: "code",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRegion, setEditingRegion] = useState<Region | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Region | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [regionCode, setRegionCode] = useState("");
  const [regionName, setRegionName] = useState("");
  const [regionDesc, setRegionDesc] = useState("");
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({});

  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies]
  );

  const regionStats = useMemo(() => {
    const stats: Record<
      string,
      { estateCount: number; totalHa: number; companyIds: Set<string> }
    > = {};
    for (const r of regions) {
      stats[r.id] = { estateCount: 0, totalHa: 0, companyIds: new Set() };
    }
    for (const loc of locations) {
      if (stats[loc.regionId]) {
        stats[loc.regionId].estateCount += 1;
        stats[loc.regionId].totalHa += loc.hectares;
        if (loc.companyId) stats[loc.regionId].companyIds.add(loc.companyId);
      }
    }
    return stats;
  }, [regions, locations]);

  const statusCounts = useMemo(() => {
    const active = regions.filter((r) => r.status === "Active").length;
    return {
      all: regions.length,
      active,
      inactive: regions.length - active,
    };
  }, [regions]);

  const handleOpenAdd = () => {
    setEditingRegion(null);
    setRegionCode(`REG-${String(regions.length + 1).padStart(2, "0")}`);
    setRegionName("");
    setRegionDesc("");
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

  const handleOpenEdit = (reg: Region) => {
    setEditingRegion(reg);
    setRegionCode(reg.code);
    setRegionName(reg.name);
    setRegionDesc(reg.description || "");
    setErrors({});
    setDrawerOpen(true);
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = regions.filter((r) => {
      if (!matchesStatusFilter(r.status, statusFilter)) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q))
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const sa = regionStats[a.id] ?? { estateCount: 0, totalHa: 0 };
      const sb = regionStats[b.id] ?? { estateCount: 0, totalHa: 0 };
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
            ((usageCounts.projectsByRegion[a.id] || 0) -
              (usageCounts.projectsByRegion[b.id] || 0)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        default:
          return 0;
      }
    });
  }, [regions, search, statusFilter, sort, regionStats, usageCounts]);

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== "ALL";

  const handleToggleStatus = async (reg: Region) => {
    setTogglingId(reg.id);
    try {
      const nextStatus = reg.status === "Active" ? "Inactive" : "Active";
      const ok = await onUpdate(reg.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status wilayah "${reg.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
        toast.success(`Wilayah "${deleteTarget.name}" berhasil dihapus.`);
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
    const trimmedCode = regionCode.trim();
    const trimmedName = regionName.trim();

    if (!trimmedCode) {
      nextErrors.code = "Kode wilayah wajib diisi.";
    } else if (
      isDuplicateCode(regions, (r) => r.code, trimmedCode, editingRegion?.id)
    ) {
      nextErrors.code = `Kode wilayah "${trimmedCode}" sudah terdaftar.`;
    }
    if (!trimmedName) {
      nextErrors.name = "Nama wilayah wajib diisi.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingRegion) {
        const ok = await onUpdate(editingRegion.id, {
          code: trimmedCode,
          name: trimmedName,
          description: regionDesc.trim() || undefined,
        });
        if (ok) {
          toast.success("Data wilayah berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await onAdd({
          code: trimmedCode,
          name: trimmedName,
          description: regionDesc.trim() || undefined,
          status: "Active",
        });
        if (ok) {
          toast.success("Wilayah baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: CompactColumn<Region>[] = [
    {
      key: "code",
      header: "Kode Wilayah",
      width: "115px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (r) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {r.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Wilayah (Region)",
      width: "200px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (r) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">
          {r.name}
        </span>
      ),
    },
    {
      key: "description",
      header: "Deskripsi / Cakupan Operasional",
      accessor: (r) => (
        <span className="text-ink-secondary line-clamp-2">
          {r.description || "-"}
        </span>
      ),
    },
    {
      key: "companies",
      header: "Perusahaan Aktif",
      width: "175px",
      accessor: (r) => {
        const stat = regionStats[r.id] || { companyIds: new Set() };
        const compIdsArr = Array.from(stat.companyIds);
        return (
          <div className="flex flex-wrap items-center gap-1 py-0.5">
            {compIdsArr.length === 0 ? (
              <span className="text-ink-muted text-[11px] italic">Belum ada PT</span>
            ) : (
              compIdsArr.map((cid) => {
                const c = companyMap.get(cid);
                return (
                  <span
                    key={cid}
                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-medium bg-brand-subtle text-brand-subtle-text border border-brand-border"
                  >
                    {c ? c.code : cid}
                  </span>
                );
              })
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
      accessor: (r) => {
        const stat = regionStats[r.id] || { estateCount: 0 };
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
      accessor: (r) => {
        const stat = regionStats[r.id] || { totalHa: 0 };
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
      accessor: (r) => {
        const count = usageCounts.projectsByRegion[r.id] || 0;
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
      accessor: (r) => <StatusPill status={r.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (r) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={r.status === "Active"}
          entityName={`wilayah ${r.name}`}
          onEdit={() => handleOpenEdit(r)}
          onToggleStatus={() => void handleToggleStatus(r)}
          onDelete={() => setDeleteTarget(r)}
          isToggling={togglingId === r.id}
        />
      ),
    },
  ];

  const deleteEstateCount = deleteTarget
    ? regionStats[deleteTarget.id]?.estateCount || 0
    : 0;
  const deleteProjectCount = deleteTarget
    ? usageCounts.projectsByRegion[deleteTarget.id] || 0
    : 0;
  const deleteWarning =
    deleteEstateCount > 0 || deleteProjectCount > 0
      ? `Wilayah ini masih membawahi ${deleteEstateCount} kebun dan ${deleteProjectCount} proyek aktif. Penghapusan akan ditolak server selama masih memiliki kebun terkait.`
      : null;

  return (
    <div className="space-y-4">
      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode, nama wilayah, atau cakupan..."
        searchAriaLabel="Cari kode atau nama wilayah"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${regions.length} Wilayah`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSearch("");
          setStatusFilter("ALL");
        }}
      />

      <CompactTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(r) => r.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={onRetry}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingRegion ? editingRegion.id : null}
        emptyState={{
          title: "Tidak ada wilayah yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter status."
            : "Tambahkan wilayah operasional perkebunan baru.",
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
        code={editingRegion?.code}
        status={editingRegion ? <StatusPill status={editingRegion.status} size="sm" /> : undefined}
        title={editingRegion ? "Ubah Wilayah (Region)" : "Tambah Wilayah Baru"}
        description="Divisi operasional wilayah geografis perkebunan tempat kebun berada."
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
              {editingRegion ? "Simpan Perubahan" : "Simpan Wilayah"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <MasterDataFormField
            id={codeId}
            label="Kode Wilayah"
            required
            error={errors.code}
          >
            <Input
              id={codeId}
              value={regionCode}
              onChange={(e) => {
                setRegionCode(e.target.value);
                if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
              }}
              placeholder="Contoh: REG-01"
              error={Boolean(errors.code)}
              aria-describedby={errors.code ? `${codeId}-error` : undefined}
              className="h-9 font-mono text-xs uppercase"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={nameId}
            label="Nama Wilayah (Region)"
            required
            error={errors.name}
          >
            <Input
              id={nameId}
              value={regionName}
              onChange={(e) => {
                setRegionName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: Region 1 - Sumatera Utara"
              error={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              className="h-9 text-xs"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={descId}
            label="Deskripsi / Cakupan Operasional"
          >
            <Textarea
              id={descId}
              rows={3}
              value={regionDesc}
              onChange={(e) => setRegionDesc(e.target.value)}
              placeholder="Wilayah operasional perkebunan Sumatera Utara dan Aceh"
              className="border-line-strong text-xs"
            />
          </MasterDataFormField>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus Data Wilayah"
        entityLabel="wilayah"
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
        confirmLabel="Hapus Wilayah"
      />
    </div>
  );
}
