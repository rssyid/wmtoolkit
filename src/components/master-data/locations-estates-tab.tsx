"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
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
import { cn, formatIDDate } from "@/lib/utils";
import type { Company, EstateLocation, Region } from "@/types";

type EstateSortKey =
  | "code"
  | "name"
  | "hectares"
  | "blocks"
  | "projects"
  | "status"
  | "updatedAt";

export interface LocationsEstatesTabProps {
  locations: EstateLocation[];
  companies: Company[];
  regions: Region[];
  usageCounts: LocationUsageCounts;
  isLoading: boolean;
  loadError: string | null;
  tableDensity: "compact" | "comfortable";
  canManageSystem: boolean;
  onRetry: () => void;
  onAdd: (loc: Omit<EstateLocation, "id" | "updatedAt">) => Promise<boolean>;
  onUpdate: (id: string, loc: Partial<EstateLocation>) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onInspectEstateBlocks: (estateId: string) => void;
  externalAddTrigger: number;
}

export function LocationsEstatesTab({
  locations,
  companies,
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
  onInspectEstateBlocks,
  externalAddTrigger,
}: LocationsEstatesTabProps) {
  const formId = useId();
  const codeId = useId();
  const haId = useId();
  const nameId = useId();
  const districtId = useId();
  const companyFieldId = useId();
  const regionFieldId = useId();

  const [search, setSearch] = useState("");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<EstateSortKey>>({
    key: "code",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEstate, setEditingEstate] = useState<EstateLocation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EstateLocation | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [estateCode, setEstateCode] = useState("");
  const [estateName, setEstateName] = useState("");
  const [estateCompanyId, setEstateCompanyId] = useState("");
  const [estateRegionId, setEstateRegionId] = useState("");
  const [estateDistrict, setEstateDistrict] = useState("");
  const [estateHectares, setEstateHectares] = useState<string>("3000");
  const [errors, setErrors] = useState<{
    code?: string;
    name?: string;
    companyId?: string;
    regionId?: string;
    hectares?: string;
  }>({});

  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies]
  );
  const regionMap = useMemo(
    () => new Map(regions.map((r) => [r.id, r])),
    [regions]
  );

  const statusCounts = useMemo(() => {
    const active = locations.filter((l) => l.status === "Active").length;
    return {
      all: locations.length,
      active,
      inactive: locations.length - active,
    };
  }, [locations]);

  const handleOpenAdd = () => {
    setEditingEstate(null);
    setEstateCode(`KBN-${String(locations.length + 1).padStart(2, "0")}`);
    setEstateName("");
    setEstateCompanyId(companies[0]?.id || "");
    setEstateRegionId(regions[0]?.id || "");
    setEstateDistrict("Asahan");
    setEstateHectares("3500");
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

  const handleOpenEdit = (loc: EstateLocation) => {
    setEditingEstate(loc);
    setEstateCode(loc.code);
    setEstateName(loc.name);
    setEstateCompanyId(loc.companyId || companies[0]?.id || "");
    setEstateRegionId(loc.regionId || regions[0]?.id || "");
    setEstateDistrict(loc.district || "");
    setEstateHectares(String(loc.hectares ?? 0));
    setErrors({});
    setDrawerOpen(true);
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = locations.filter((loc) => {
      if (!matchesStatusFilter(loc.status, statusFilter)) return false;
      if (regionFilter !== "ALL" && loc.regionId !== regionFilter) return false;
      if (companyFilter !== "ALL" && loc.companyId !== companyFilter) return false;
      if (!q) return true;

      const comp = companyMap.get(loc.companyId);
      const reg = regionMap.get(loc.regionId);
      return (
        loc.code.toLowerCase().includes(q) ||
        loc.name.toLowerCase().includes(q) ||
        (loc.district || "").toLowerCase().includes(q) ||
        (comp?.name || "").toLowerCase().includes(q) ||
        (comp?.code || "").toLowerCase().includes(q) ||
        (reg?.name || loc.region || "").toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "code":
          return compareTextId(a.code, b.code) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "hectares":
          return (a.hectares - b.hectares) * dir;
        case "blocks":
          return (
            ((usageCounts.blocksByEstate[a.id] || 0) -
              (usageCounts.blocksByEstate[b.id] || 0)) *
            dir
          );
        case "projects":
          return (
            ((usageCounts.projectsByLocation[a.id] || 0) -
              (usageCounts.projectsByLocation[b.id] || 0)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        case "updatedAt":
          return compareTextId(a.updatedAt, b.updatedAt) * dir;
        default:
          return 0;
      }
    });
  }, [
    locations,
    search,
    statusFilter,
    regionFilter,
    companyFilter,
    sort,
    companyMap,
    regionMap,
    usageCounts,
  ]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    regionFilter !== "ALL" ||
    companyFilter !== "ALL" ||
    statusFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setRegionFilter("ALL");
    setCompanyFilter("ALL");
    setStatusFilter("ALL");
  };

  const handleToggleStatus = async (loc: EstateLocation) => {
    setTogglingId(loc.id);
    try {
      const nextStatus = loc.status === "Active" ? "Inactive" : "Active";
      const ok = await onUpdate(loc.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status kebun "${loc.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
        toast.success(`Kebun "${deleteTarget.name}" berhasil dihapus.`);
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
    const nextErrors: typeof errors = {};
    const trimmedCode = estateCode.trim();
    const trimmedName = estateName.trim();
    const parsedHa = Number(estateHectares);

    if (!trimmedCode) {
      nextErrors.code = "Kode kebun wajib diisi.";
    } else if (
      isDuplicateCode(locations, (l) => l.code, trimmedCode, editingEstate?.id)
    ) {
      nextErrors.code = `Kode kebun "${trimmedCode}" sudah terdaftar.`;
    }

    if (!trimmedName) {
      nextErrors.name = "Nama kebun wajib diisi.";
    }
    if (!estateCompanyId) {
      nextErrors.companyId = "Perusahaan (PT) wajib dipilih.";
    }
    if (!estateRegionId) {
      nextErrors.regionId = "Wilayah operasional wajib dipilih.";
    }
    if (Number.isNaN(parsedHa) || parsedHa < 0) {
      nextErrors.hectares = "Luas hektar tidak boleh bernilai negatif.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const reg = regionMap.get(estateRegionId);
    setIsSubmitting(true);
    try {
      if (editingEstate) {
        const ok = await onUpdate(editingEstate.id, {
          code: trimmedCode,
          name: trimmedName,
          companyId: estateCompanyId,
          regionId: estateRegionId,
          district: estateDistrict.trim(),
          region: reg?.name || "Sumatera Utara",
          hectares: parsedHa,
        });
        if (ok) {
          toast.success("Data kebun berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await onAdd({
          code: trimmedCode,
          name: trimmedName,
          companyId: estateCompanyId,
          regionId: estateRegionId,
          district: estateDistrict.trim(),
          region: reg?.name || "Sumatera Utara",
          hectares: parsedHa,
          status: "Active",
        });
        if (ok) {
          toast.success("Kebun baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: CompactColumn<EstateLocation>[] = [
    {
      key: "code",
      header: "Kode Kebun",
      width: "105px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (loc) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {loc.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Kebun",
      width: "180px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (loc) => (
        <div>
          <span className="font-semibold text-ink-primary whitespace-nowrap block">
            {loc.name}
          </span>
          {loc.district && (
            <span className="text-[11px] text-ink-muted whitespace-nowrap">
              Distrik {loc.district}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "company",
      header: "Perusahaan (PT)",
      width: "180px",
      accessor: (loc) => {
        const comp = companyMap.get(loc.companyId);
        return (
          <span className="font-medium text-ink-primary whitespace-nowrap">
            {comp ? comp.name : "-"}
          </span>
        );
      },
    },
    {
      key: "region",
      header: "Wilayah",
      width: "155px",
      accessor: (loc) => {
        const reg = regionMap.get(loc.regionId);
        return (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-brand-subtle text-brand-subtle-text border border-brand-border whitespace-nowrap">
            {reg ? reg.name : loc.region || "-"}
          </span>
        );
      },
    },
    {
      key: "hectares",
      header: "Luas (Ha)",
      align: "right",
      numeric: true,
      width: "105px",
      sortable: true,
      sortActive: sort.key === "hectares",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "hectares", "desc")),
      accessor: (loc) => (
        <span className="font-mono tabular-nums font-medium text-ink-primary whitespace-nowrap">
          {loc.hectares.toLocaleString("id-ID")} Ha
        </span>
      ),
    },
    {
      key: "blocks",
      header: "Blok HGU",
      align: "center",
      numeric: true,
      width: "95px",
      sortable: true,
      sortActive: sort.key === "blocks",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "blocks", "desc")),
      accessor: (loc) => {
        const count = usageCounts.blocksByEstate[loc.id] || 0;
        return (
          <button
            type="button"
            onClick={() => onInspectEstateBlocks(loc.id)}
            title={`Lihat ${count} blok di ${loc.name}`}
            className="inline-flex items-center justify-center min-h-[36px] sm:min-h-0 px-2 py-0.5 rounded border border-line bg-sidebar font-mono tabular-nums text-[11px] font-medium text-ink-primary hover:border-brand-border hover:bg-brand-subtle hover:text-brand-subtle-text transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            {count} Blok
          </button>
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
      accessor: (loc) => {
        const count = usageCounts.projectsByLocation[loc.id] || 0;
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
      accessor: (loc) => <StatusPill status={loc.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "105px",
      sortable: true,
      sortActive: sort.key === "updatedAt",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "updatedAt", "desc")),
      accessor: (loc) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(loc.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (loc) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={loc.status === "Active"}
          entityName={`kebun ${loc.name}`}
          onEdit={() => handleOpenEdit(loc)}
          onToggleStatus={() => void handleToggleStatus(loc)}
          onDelete={() => setDeleteTarget(loc)}
          isToggling={togglingId === loc.id}
        />
      ),
    },
  ];

  const deleteBlockCount = deleteTarget
    ? usageCounts.blocksByEstate[deleteTarget.id] || 0
    : 0;
  const deleteProjectCount = deleteTarget
    ? usageCounts.projectsByLocation[deleteTarget.id] || 0
    : 0;
  const deleteWarning =
    deleteBlockCount > 0 || deleteProjectCount > 0
      ? `Kebun ini masih terhubung dengan ${deleteBlockCount} blok HGU dan ${deleteProjectCount} proyek aktif. Penghapusan akan ditolak server selama masih memiliki relasi.`
      : null;

  return (
    <div className="space-y-4">
      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode, nama kebun, distrik, atau PT..."
        searchAriaLabel="Cari kebun, kode, atau perusahaan"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${locations.length} Kebun`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={
          <>
            <SearchableSelect
              value={regionFilter}
              onValueChange={setRegionFilter}
              placeholder="Semua Wilayah"
              searchPlaceholder="Cari wilayah..."
              triggerClassName="h-11 sm:h-8 text-xs w-full sm:w-[170px]"
              options={[
                { value: "ALL", label: "Semua Wilayah" },
                ...regions.map((r) => ({ value: r.id, label: r.name, subLabel: r.code })),
              ]}
            />
            <SearchableSelect
              value={companyFilter}
              onValueChange={setCompanyFilter}
              placeholder="Semua Perusahaan"
              searchPlaceholder="Cari perusahaan..."
              triggerClassName="h-11 sm:h-8 text-xs w-full sm:w-[195px]"
              options={[
                { value: "ALL", label: "Semua Perusahaan" },
                ...companies.map((c) => ({ value: c.id, label: c.name, subLabel: c.code })),
              ]}
            />
          </>
        }
      />

      <CompactTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(loc) => loc.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={onRetry}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingEstate ? editingEstate.id : null}
        emptyState={{
          title: "Tidak ada kebun yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter wilayah/perusahaan/status."
            : "Tambahkan kebun baru sebagai lokasi operasional proyek.",
          actionLabel: hasActiveFilters ? "Reset Filter" : undefined,
          onAction: hasActiveFilters ? resetFilters : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="md"
        code={editingEstate?.code}
        status={editingEstate ? <StatusPill status={editingEstate.status} size="sm" /> : undefined}
        title={editingEstate ? "Ubah Data Kebun (Estate)" : "Tambah Kebun Baru"}
        description="Masukkan identitas kebun, luas areal, perusahaan pemilik (PT), dan wilayah operasional."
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
              {editingEstate ? "Simpan Perubahan" : "Simpan Data Kebun"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={codeId}
              label="Kode Kebun"
              required
              error={errors.code}
            >
              <Input
                id={codeId}
                value={estateCode}
                onChange={(e) => {
                  setEstateCode(e.target.value);
                  if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="Contoh: KBN-01"
                error={Boolean(errors.code)}
                aria-describedby={errors.code ? `${codeId}-error` : undefined}
                className="h-9 font-mono text-xs uppercase"
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={haId}
              label="Luas Hektar (Ha)"
              error={errors.hectares}
            >
              <Input
                id={haId}
                type="number"
                min={0}
                value={estateHectares}
                onChange={(e) => {
                  setEstateHectares(e.target.value);
                  if (errors.hectares) setErrors((prev) => ({ ...prev, hectares: undefined }));
                }}
                error={Boolean(errors.hectares)}
                aria-describedby={errors.hectares ? `${haId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={nameId}
              label="Nama Kebun (Estate)"
              required
              error={errors.name}
            >
              <Input
                id={nameId}
                value={estateName}
                onChange={(e) => {
                  setEstateName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Contoh: Kebun Sei Silau"
                error={Boolean(errors.name)}
                aria-describedby={errors.name ? `${nameId}-error` : undefined}
                className="h-9 text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField id={districtId} label="Kabupaten / Distrik">
              <Input
                id={districtId}
                value={estateDistrict}
                onChange={(e) => setEstateDistrict(e.target.value)}
                placeholder="Contoh: Asahan"
                className="h-9 text-xs"
              />
            </MasterDataFormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={companyFieldId}
              label="Perusahaan (PT)"
              required
              error={errors.companyId}
            >
              <SearchableSelect
                id={companyFieldId}
                value={estateCompanyId}
                onValueChange={(val) => {
                  setEstateCompanyId(val);
                  if (errors.companyId) setErrors((prev) => ({ ...prev, companyId: undefined }));
                }}
                placeholder="Pilih PT..."
                searchPlaceholder="Cari perusahaan..."
                triggerClassName="h-9 text-xs"
                options={companies.map((c) => ({
                  value: c.id,
                  label: c.name,
                  subLabel: c.code,
                }))}
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={regionFieldId}
              label="Wilayah (Region)"
              required
              error={errors.regionId}
            >
              <SearchableSelect
                id={regionFieldId}
                value={estateRegionId}
                onValueChange={(val) => {
                  setEstateRegionId(val);
                  if (errors.regionId) setErrors((prev) => ({ ...prev, regionId: undefined }));
                }}
                placeholder="Pilih Region..."
                searchPlaceholder="Cari wilayah..."
                triggerClassName="h-9 text-xs"
                options={regions.map((r) => ({
                  value: r.id,
                  label: r.name,
                  subLabel: r.code,
                }))}
              />
            </MasterDataFormField>
          </div>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus Data Kebun"
        entityLabel="kebun"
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
        confirmLabel="Hapus Kebun"
      />
    </div>
  );
}
