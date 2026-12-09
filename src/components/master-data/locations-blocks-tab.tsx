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
import { cn } from "@/lib/utils";
import type { EstateBlock, EstateLocation } from "@/types";

type BlockSortKey =
  | "code"
  | "name"
  | "afdeling"
  | "plantingYear"
  | "hectares"
  | "projects"
  | "status";

export interface LocationsBlocksTabProps {
  blocks: EstateBlock[];
  locations: EstateLocation[];
  usageCounts: LocationUsageCounts;
  initialEstateFilter?: string;
  isLoading: boolean;
  loadError: string | null;
  tableDensity: "compact" | "comfortable";
  canManageSystem: boolean;
  onRetry: () => void;
  onAdd: (blk: Omit<EstateBlock, "id" | "updatedAt">) => Promise<boolean>;
  onUpdate: (id: string, blk: Partial<EstateBlock>) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  externalAddTrigger: number;
}

export function LocationsBlocksTab({
  blocks,
  locations,
  usageCounts,
  initialEstateFilter,
  isLoading,
  loadError,
  tableDensity,
  canManageSystem,
  onRetry,
  onAdd,
  onUpdate,
  onDelete,
  externalAddTrigger,
}: LocationsBlocksTabProps) {
  const formId = useId();
  const estateFieldId = useId();
  const afdelingId = useId();
  const codeId = useId();
  const nameId = useId();
  const cropId = useId();
  const yearId = useId();
  const haId = useId();

  const [search, setSearch] = useState("");
  const [estateFilter, setEstateFilter] = useState(initialEstateFilter || "ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<BlockSortKey>>({
    key: "code",
    direction: "asc",
  });

  useEffect(() => {
    if (initialEstateFilter) {
      setEstateFilter(initialEstateFilter);
    }
  }, [initialEstateFilter]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<EstateBlock | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EstateBlock | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [blockEstateId, setBlockEstateId] = useState("");
  const [blockCode, setBlockCode] = useState("");
  const [blockName, setBlockName] = useState("");
  const [blockAfdeling, setBlockAfdeling] = useState("Afdeling I");
  const [blockCropType, setBlockCropType] = useState("Kelapa Sawit");
  const [blockPlantingYear, setBlockPlantingYear] = useState("2018");
  const [blockHectares, setBlockHectares] = useState("35");
  const [errors, setErrors] = useState<{
    estateId?: string;
    afdeling?: string;
    code?: string;
    name?: string;
    plantingYear?: string;
    hectares?: string;
  }>({});

  const estateMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l])),
    [locations]
  );

  const statusCounts = useMemo(() => {
    const active = blocks.filter((b) => b.status === "Active").length;
    return {
      all: blocks.length,
      active,
      inactive: blocks.length - active,
    };
  }, [blocks]);

  const handleOpenAdd = () => {
    setEditingBlock(null);
    setBlockEstateId(
      estateFilter !== "ALL" ? estateFilter : locations[0]?.id || ""
    );
    setBlockCode(`BLK-${String(blocks.length + 1).padStart(3, "0")}`);
    setBlockName("");
    setBlockAfdeling("Afdeling I");
    setBlockCropType("Kelapa Sawit");
    setBlockPlantingYear("2018");
    setBlockHectares("35");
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

  const handleOpenEdit = (blk: EstateBlock) => {
    setEditingBlock(blk);
    setBlockEstateId(blk.estateId);
    setBlockCode(blk.code);
    setBlockName(blk.name);
    setBlockAfdeling(blk.afdeling);
    setBlockCropType(blk.cropType || "Kelapa Sawit");
    setBlockPlantingYear(String(blk.plantingYear));
    setBlockHectares(String(blk.hectares));
    setErrors({});
    setDrawerOpen(true);
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = blocks.filter((b) => {
      if (!matchesStatusFilter(b.status, statusFilter)) return false;
      if (estateFilter !== "ALL" && b.estateId !== estateFilter) return false;
      if (!q) return true;
      const est = estateMap.get(b.estateId);
      return (
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.afdeling.toLowerCase().includes(q) ||
        (b.cropType || "").toLowerCase().includes(q) ||
        (est?.name || "").toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "code":
          return compareTextId(a.code, b.code) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "afdeling":
          return compareTextId(a.afdeling, b.afdeling) * dir;
        case "plantingYear":
          return (a.plantingYear - b.plantingYear) * dir;
        case "hectares":
          return (a.hectares - b.hectares) * dir;
        case "projects":
          return (
            ((usageCounts.projectsByBlock[a.id] || 0) -
              (usageCounts.projectsByBlock[b.id] || 0)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        default:
          return 0;
      }
    });
  }, [blocks, search, statusFilter, estateFilter, sort, estateMap, usageCounts]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    estateFilter !== "ALL" ||
    statusFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setEstateFilter("ALL");
    setStatusFilter("ALL");
  };

  const handleToggleStatus = async (blk: EstateBlock) => {
    setTogglingId(blk.id);
    try {
      const nextStatus = blk.status === "Active" ? "Inactive" : "Active";
      const ok = await onUpdate(blk.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status blok "${blk.code}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
        toast.success(`Blok kebun "${deleteTarget.name}" berhasil dihapus.`);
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
    const trimmedCode = blockCode.trim();
    const trimmedName = blockName.trim();
    const trimmedAfdeling = blockAfdeling.trim();
    const parsedYear = Number(blockPlantingYear);
    const parsedHa = Number(blockHectares);

    if (!blockEstateId) {
      nextErrors.estateId = "Kebun induk wajib dipilih.";
    }
    if (!trimmedAfdeling) {
      nextErrors.afdeling = "Afdeling wajib diisi.";
    }
    if (!trimmedCode) {
      nextErrors.code = "Kode blok wajib diisi.";
    } else if (
      isDuplicateCode(blocks, (b) => b.code, trimmedCode, editingBlock?.id)
    ) {
      nextErrors.code = `Kode blok "${trimmedCode}" sudah terdaftar.`;
    }
    if (!trimmedName) {
      nextErrors.name = "Nama / keterangan petak wajib diisi.";
    }
    if (Number.isNaN(parsedYear) || parsedYear < 1950 || parsedYear > 2100) {
      nextErrors.plantingYear = "Tahun tanam harus di antara 1950 hingga 2100.";
    }
    if (Number.isNaN(parsedHa) || parsedHa < 0) {
      nextErrors.hectares = "Luas hektar tidak boleh bernilai negatif.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingBlock) {
        const ok = await onUpdate(editingBlock.id, {
          estateId: blockEstateId,
          code: trimmedCode,
          name: trimmedName,
          afdeling: trimmedAfdeling,
          cropType: blockCropType.trim() || "Kelapa Sawit",
          plantingYear: parsedYear,
          hectares: parsedHa,
        });
        if (ok) {
          toast.success("Data blok kebun berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await onAdd({
          estateId: blockEstateId,
          code: trimmedCode,
          name: trimmedName,
          afdeling: trimmedAfdeling,
          cropType: blockCropType.trim() || "Kelapa Sawit",
          plantingYear: parsedYear,
          hectares: parsedHa,
          status: "Active",
        });
        if (ok) {
          toast.success("Blok kebun baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: CompactColumn<EstateBlock>[] = [
    {
      key: "code",
      header: "Kode Blok",
      width: "120px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (blk) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {blk.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama / Petak",
      width: "170px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (blk) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">
          {blk.name}
        </span>
      ),
    },
    {
      key: "estate",
      header: "Kebun Induk (Estate)",
      width: "170px",
      accessor: (blk) => {
        const est = estateMap.get(blk.estateId);
        return (
          <span className="font-medium text-ink-primary whitespace-nowrap">
            {est ? est.name : "-"}
          </span>
        );
      },
    },
    {
      key: "afdeling",
      header: "Afdeling",
      width: "110px",
      sortable: true,
      sortActive: sort.key === "afdeling",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "afdeling")),
      accessor: (blk) => (
        <span className="text-ink-secondary font-medium whitespace-nowrap">
          {blk.afdeling}
        </span>
      ),
    },
    {
      key: "cropType",
      header: "Komoditas",
      width: "110px",
      accessor: (blk) => (
        <span className="text-ink-secondary whitespace-nowrap">
          {blk.cropType}
        </span>
      ),
    },
    {
      key: "plantingYear",
      header: "Thn Tanam",
      align: "center",
      numeric: true,
      width: "100px",
      sortable: true,
      sortActive: sort.key === "plantingYear",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "plantingYear", "desc")),
      accessor: (blk) => (
        <span className="font-mono tabular-nums text-ink-primary whitespace-nowrap">
          {blk.plantingYear}
        </span>
      ),
    },
    {
      key: "hectares",
      header: "Luas (Ha)",
      align: "right",
      numeric: true,
      width: "100px",
      sortable: true,
      sortActive: sort.key === "hectares",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "hectares", "desc")),
      accessor: (blk) => (
        <span className="font-mono tabular-nums font-medium text-ink-primary whitespace-nowrap">
          {blk.hectares.toLocaleString("id-ID")} Ha
        </span>
      ),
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
      accessor: (blk) => {
        const count = usageCounts.projectsByBlock[blk.id] || 0;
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
      accessor: (blk) => <StatusPill status={blk.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (blk) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={blk.status === "Active"}
          entityName={`blok ${blk.name}`}
          onEdit={() => handleOpenEdit(blk)}
          onToggleStatus={() => void handleToggleStatus(blk)}
          onDelete={() => setDeleteTarget(blk)}
          isToggling={togglingId === blk.id}
        />
      ),
    },
  ];

  const deleteProjectCount = deleteTarget
    ? usageCounts.projectsByBlock[deleteTarget.id] || 0
    : 0;
  const deleteWarning =
    deleteProjectCount > 0
      ? `Blok kebun ini masih dipakai oleh ${deleteProjectCount} proyek aktif. Anda dapat menonaktifkannya saja agar tetap tercatat di riwayat proyek.`
      : null;

  return (
    <div className="space-y-4">
      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode blok, petak, afdeling, atau kebun..."
        searchAriaLabel="Cari kode blok, nama, atau afdeling"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${blocks.length} Blok Kebun`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={
          <SearchableSelect
            value={estateFilter}
            onValueChange={setEstateFilter}
            placeholder="Semua Kebun Induk"
            searchPlaceholder="Cari kebun..."
            triggerClassName="h-11 sm:h-8 text-xs w-full sm:w-[205px]"
            options={[
              { value: "ALL", label: "Semua Kebun Induk" },
              ...locations.map((loc) => ({
                value: loc.id,
                label: loc.name,
                subLabel: loc.code,
              })),
            ]}
          />
        }
      />

      <CompactTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(blk) => blk.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={onRetry}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingBlock ? editingBlock.id : null}
        emptyState={{
          title: "Tidak ada blok yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter kebun induk/status."
            : "Tambahkan blok petak tanam HGU baru.",
          actionLabel: hasActiveFilters ? "Reset Filter" : undefined,
          onAction: hasActiveFilters ? resetFilters : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="md"
        code={editingBlock?.code}
        status={editingBlock ? <StatusPill status={editingBlock.status} size="sm" /> : undefined}
        title={editingBlock ? "Ubah Blok Kebun" : "Tambah Blok Kebun Baru"}
        description="Petak tanam HGU unit kebun terkecil beserta afdeling, komoditas, dan tahun tanam."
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
              {editingBlock ? "Simpan Perubahan" : "Simpan Blok Kebun"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <MasterDataFormField
            id={estateFieldId}
            label="Kebun Induk (Estate)"
            required
            error={errors.estateId}
          >
            <SearchableSelect
              id={estateFieldId}
              value={blockEstateId}
              onValueChange={(val) => {
                setBlockEstateId(val);
                if (errors.estateId) setErrors((prev) => ({ ...prev, estateId: undefined }));
              }}
              placeholder="Pilih Kebun..."
              searchPlaceholder="Cari kebun..."
              triggerClassName="h-9 text-xs"
              options={locations.map((loc) => ({
                value: loc.id,
                label: loc.name,
                subLabel: loc.code,
              }))}
            />
          </MasterDataFormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={afdelingId}
              label="Afdeling"
              required
              error={errors.afdeling}
            >
              <Input
                id={afdelingId}
                value={blockAfdeling}
                onChange={(e) => {
                  setBlockAfdeling(e.target.value);
                  if (errors.afdeling) setErrors((prev) => ({ ...prev, afdeling: undefined }));
                }}
                placeholder="Afdeling I"
                error={Boolean(errors.afdeling)}
                aria-describedby={errors.afdeling ? `${afdelingId}-error` : undefined}
                className="h-9 text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={codeId}
              label="Kode Blok"
              required
              error={errors.code}
            >
              <Input
                id={codeId}
                value={blockCode}
                onChange={(e) => {
                  setBlockCode(e.target.value);
                  if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="Contoh: BLK-SIL-A01"
                error={Boolean(errors.code)}
                aria-describedby={errors.code ? `${codeId}-error` : undefined}
                className="h-9 font-mono text-xs uppercase"
              />
            </MasterDataFormField>
          </div>

          <MasterDataFormField
            id={nameId}
            label="Nama / Keterangan Petak"
            required
            error={errors.name}
          >
            <Input
              id={nameId}
              value={blockName}
              onChange={(e) => {
                setBlockName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: Blok A-01 / TM-2015"
              error={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              className="h-9 text-xs"
            />
          </MasterDataFormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <MasterDataFormField id={cropId} label="Komoditas">
              <Input
                id={cropId}
                value={blockCropType}
                onChange={(e) => setBlockCropType(e.target.value)}
                placeholder="Kelapa Sawit"
                className="h-9 text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={yearId}
              label="Tahun Tanam"
              error={errors.plantingYear}
            >
              <Input
                id={yearId}
                type="number"
                min={1950}
                max={2100}
                value={blockPlantingYear}
                onChange={(e) => {
                  setBlockPlantingYear(e.target.value);
                  if (errors.plantingYear)
                    setErrors((prev) => ({ ...prev, plantingYear: undefined }));
                }}
                error={Boolean(errors.plantingYear)}
                aria-describedby={errors.plantingYear ? `${yearId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={haId}
              label="Luas (Ha)"
              error={errors.hectares}
            >
              <Input
                id={haId}
                type="number"
                min={0}
                value={blockHectares}
                onChange={(e) => {
                  setBlockHectares(e.target.value);
                  if (errors.hectares) setErrors((prev) => ({ ...prev, hectares: undefined }));
                }}
                error={Boolean(errors.hectares)}
                aria-describedby={errors.hectares ? `${haId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>
          </div>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus Blok Kebun"
        entityLabel="blok kebun"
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
        confirmLabel="Hapus Blok"
      />
    </div>
  );
}
