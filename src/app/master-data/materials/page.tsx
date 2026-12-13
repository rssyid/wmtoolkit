"use client";

import React, { useId, useMemo, useState } from "react";
import { Package, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  buildMaterialUsageCounts,
  compareTextId,
  getMaterialUsageCount,
  isDuplicateCode,
  matchesStatusFilter,
  toggleSortState,
  type SortState,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn, formatIDDate, formatIDR } from "@/lib/utils";
import type { MaterialCatalogItem } from "@/types";

type MaterialSortKey =
  | "sapCode"
  | "name"
  | "category"
  | "standardPrice"
  | "usage"
  | "status"
  | "updatedAt";

export default function MasterDataMaterialsPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    materials,
    refreshMasterDataSlice,
    addMasterDataMaterial,
    updateMasterDataMaterial,
    deleteMasterDataMaterial,
  } = useMasterDataState();
  const { pos, refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

  const formId = useId();
  const sapCodeId = useId();
  const unitId = useId();
  const unitListId = useId();
  const nameId = useId();
  const categoryId = useId();
  const categoryListId = useId();
  const priceId = useId();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<MaterialSortKey>>({
    key: "sapCode",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialCatalogItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaterialCatalogItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [sapCode, setSapCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Bahan Bangunan");
  const [unit, setUnit] = useState("M3");
  const [standardPrice, setStandardPrice] = useState<string>("250000");
  const [errors, setErrors] = useState<{
    sapCode?: string;
    name?: string;
    standardPrice?: string;
  }>({});

  const materialUsage = useMemo(() => buildMaterialUsageCounts(pos), [pos]);

  const uniqueCategories = useMemo(
    () =>
      Array.from(
        new Set(materials.map((m) => m.category.trim()).filter(Boolean))
      ).sort(compareTextId),
    [materials]
  );

  const uniqueUnits = useMemo(
    () =>
      Array.from(
        new Set(materials.map((m) => m.unit.trim()).filter(Boolean))
      ).sort(compareTextId),
    [materials]
  );

  const statusCounts = useMemo(() => {
    const active = materials.filter((m) => m.status === "Active").length;
    return {
      all: materials.length,
      active,
      inactive: materials.length - active,
    };
  }, [materials]);

  const summaryStats = useMemo(() => {
    const activeItems = materials.filter((m) => m.status === "Active");
    const usedCount = materials.filter(
      (m) => getMaterialUsageCount(m, materialUsage) > 0
    ).length;
    const avgPrice =
      activeItems.length > 0
        ? Math.round(
            activeItems.reduce((sum, m) => sum + (Number(m.standardPrice) || 0), 0) /
              activeItems.length
          )
        : 0;
    return {
      usedCount,
      avgPrice,
    };
  }, [materials, materialUsage]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = materials.filter((mat) => {
      if (!matchesStatusFilter(mat.status, statusFilter)) return false;
      if (categoryFilter !== "ALL" && mat.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        mat.sapCode.toLowerCase().includes(q) ||
        mat.name.toLowerCase().includes(q) ||
        mat.category.toLowerCase().includes(q) ||
        mat.unit.toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "sapCode":
          return compareTextId(a.sapCode, b.sapCode) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "category":
          return compareTextId(a.category, b.category) * dir || compareTextId(a.name, b.name);
        case "standardPrice":
          return (a.standardPrice - b.standardPrice) * dir;
        case "usage":
          return (
            (getMaterialUsageCount(a, materialUsage) -
              getMaterialUsageCount(b, materialUsage)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.sapCode, b.sapCode);
        case "updatedAt":
          return compareTextId(a.updatedAt, b.updatedAt) * dir;
        default:
          return 0;
      }
    });
  }, [materials, search, statusFilter, categoryFilter, sort, materialUsage]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "ALL" ||
    statusFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setStatusFilter("ALL");
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setSapCode(`10023${420 + materials.length}`);
    setName("");
    setCategory("Bahan Bangunan");
    setUnit("M3");
    setStandardPrice("250000");
    setErrors({});
    setDrawerOpen(true);
  };

  const handleOpenEdit = (mat: MaterialCatalogItem) => {
    setEditingItem(mat);
    setSapCode(mat.sapCode);
    setName(mat.name);
    setCategory(mat.category);
    setUnit(mat.unit);
    setStandardPrice(String(mat.standardPrice));
    setErrors({});
    setDrawerOpen(true);
  };

  const handleToggleStatus = async (mat: MaterialCatalogItem) => {
    setTogglingId(mat.id);
    try {
      const nextStatus = mat.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataMaterial(mat.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status material "${mat.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}.`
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
      const ok = await deleteMasterDataMaterial(deleteTarget.id);
      if (ok) {
        toast.success(`Material "${deleteTarget.name}" berhasil dihapus.`);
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
    const trimmedCode = sapCode.trim();
    const trimmedName = name.trim();
    const parsedPrice = Number(standardPrice);

    if (!trimmedCode) {
      nextErrors.sapCode = "Kode material SAP wajib diisi.";
    } else if (
      isDuplicateCode(materials, (m) => m.sapCode, trimmedCode, editingItem?.id)
    ) {
      nextErrors.sapCode = `Kode SAP "${trimmedCode}" sudah terdaftar pada material lain.`;
    }
    if (!trimmedName) {
      nextErrors.name = "Nama atau deskripsi material wajib diisi.";
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      nextErrors.standardPrice = "Harga standar harus bernilai 0 atau lebih.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataMaterial(editingItem.id, {
          sapCode: trimmedCode,
          name: trimmedName,
          category: category.trim() || "Bahan Bangunan",
          unit: unit.trim() || "Unit",
          standardPrice: parsedPrice,
        });
        if (ok) {
          toast.success("Katalog material berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await addMasterDataMaterial({
          sapCode: trimmedCode,
          name: trimmedName,
          category: category.trim() || "Bahan Bangunan",
          unit: unit.trim() || "Unit",
          standardPrice: parsedPrice,
          status: "Active",
        });
        if (ok) {
          toast.success("Material baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const materialColumns: CompactColumn<MaterialCatalogItem>[] = [
    {
      key: "sapCode",
      header: "Kode SAP",
      width: "110px",
      sortable: true,
      sortActive: sort.key === "sapCode",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "sapCode")),
      accessor: (mat) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {mat.sapCode}
        </span>
      ),
    },
    {
      key: "name",
      header: "Deskripsi material",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (mat) => (
        <span className="font-semibold text-ink-primary">{mat.name}</span>
      ),
    },
    {
      key: "category",
      header: "Kategori",
      width: "145px",
      sortable: true,
      sortActive: sort.key === "category",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "category")),
      accessor: (mat) => (
        <span className="text-[11px] px-2 py-0.5 rounded bg-sidebar border border-line-subtle text-ink-secondary whitespace-nowrap">
          {mat.category}
        </span>
      ),
    },
    {
      key: "unit",
      header: "Satuan",
      width: "75px",
      accessor: (mat) => (
        <span className="text-ink-secondary whitespace-nowrap">{mat.unit}</span>
      ),
    },
    {
      key: "standardPrice",
      header: "Harga standar",
      align: "right",
      numeric: true,
      width: "140px",
      sortable: true,
      sortActive: sort.key === "standardPrice",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "standardPrice", "desc")),
      accessor: (mat) => (
        <CurrencyText
          value={mat.standardPrice}
          className="font-mono font-bold text-brand-subtle-text whitespace-nowrap"
        />
      ),
    },
    {
      key: "usage",
      header: "Pemakaian PO",
      align: "center",
      numeric: true,
      width: "110px",
      sortable: true,
      sortActive: sort.key === "usage",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "usage", "desc")),
      accessor: (mat) => {
        const count = getMaterialUsageCount(mat, materialUsage);
        return (
          <span
            className={cn(
              "font-mono tabular-nums text-xs whitespace-nowrap",
              count > 0 ? "font-semibold text-ink-primary" : "text-ink-muted"
            )}
          >
            {count} PO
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
      accessor: (mat) => <StatusPill status={mat.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "110px",
      sortable: true,
      sortActive: sort.key === "updatedAt",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "updatedAt", "desc")),
      accessor: (mat) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(mat.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (mat) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={mat.status === "Active"}
          entityName={`material ${mat.name}`}
          onEdit={() => handleOpenEdit(mat)}
          onToggleStatus={() => void handleToggleStatus(mat)}
          onDelete={() => setDeleteTarget(mat)}
          isToggling={togglingId === mat.id}
        />
      ),
    },
  ];

  const deletePoCount = deleteTarget
    ? getMaterialUsageCount(deleteTarget, materialUsage)
    : 0;
  const deleteWarning =
    deletePoCount > 0
      ? `Material ini tercatat pada ${deletePoCount} PO aktif. Data tidak bisa dihapus selama masih terpakai di item PO, tetapi Anda dapat menonaktifkannya.`
      : null;

  const numericPricePreview = Number(standardPrice);

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Katalog material standar SAP"
        description="Daftar material konstruksi, precast, baja, pipa drainase, dan harga satuan standar referensi PO."
        icon={Package}
        canManageSystem={canManageSystem}
        actions={
          canManageSystem ? (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenAdd}
              className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tambah material baru</span>
            </Button>
          ) : undefined
        }
        summaryItems={[
          {
            label: "Material aktif",
            value: `${statusCounts.active}/${statusCounts.all}`,
            tone: statusCounts.active > 0 ? "success" : "warning",
            hint: `${statusCounts.inactive} nonaktif`,
          },
          {
            label: "Kategori material",
            value: uniqueCategories.length,
            hint: "Kelompok spesifikasi SAP",
          },
          {
            label: "Terpakai di PO",
            value: summaryStats.usedCount,
            hint: "Item dengan referensi PO aktif",
          },
          {
            label: "Rata-rata harga standar",
            value: statusCounts.active > 0 ? formatIDR(summaryStats.avgPrice) : "-",
            hint: "Basis katalog aktif",
          },
        ]}
      />

      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode SAP, nama material, kategori, atau satuan..."
        searchAriaLabel="Cari kode SAP atau nama material"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${materials.length} material`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger
              aria-label="Filter kategori material"
              className="h-11 sm:h-8 w-full sm:w-[190px] text-xs"
            >
              <SelectValue placeholder="Semua kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua kategori</SelectItem>
              {uniqueCategories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <CompactTable
        columns={materialColumns}
        data={filteredAndSorted}
        keyExtractor={(mat) => mat.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void handleRetryLoad()}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingItem ? editingItem.id : null}
        emptyState={{
          title: "Tidak ada material yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter kategori atau status."
            : "Tambahkan material baru ke katalog SAP.",
          actionLabel: hasActiveFilters ? "Reset filter" : undefined,
          onAction: hasActiveFilters ? resetFilters : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="md"
        code={editingItem?.sapCode}
        status={editingItem ? <StatusPill status={editingItem.status} size="sm" /> : undefined}
        title={editingItem ? "Ubah katalog material" : "Tambah material baru"}
        description="Atur kode material SAP, satuan, kategori, dan harga standar referensi PO."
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
              {editingItem ? "Simpan perubahan" : "Simpan material"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={sapCodeId}
              label="Kode material SAP"
              required
              error={errors.sapCode}
            >
              <Input
                id={sapCodeId}
                value={sapCode}
                onChange={(e) => {
                  setSapCode(e.target.value);
                  if (errors.sapCode) setErrors((prev) => ({ ...prev, sapCode: undefined }));
                }}
                placeholder="Contoh: 10023420"
                error={Boolean(errors.sapCode)}
                aria-describedby={errors.sapCode ? `${sapCodeId}-error` : undefined}
                className="h-9 font-mono text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField id={unitId} label="Satuan">
              <Input
                id={unitId}
                list={unitListId}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Contoh: Sak, M3, atau Batang"
                className="h-9 text-xs"
              />
              <datalist id={unitListId}>
                {uniqueUnits.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </MasterDataFormField>
          </div>

          <MasterDataFormField
            id={nameId}
            label="Nama atau deskripsi material"
            required
            error={errors.name}
          >
            <Input
              id={nameId}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: Semen Portland Tipe 1 (50 kg)"
              error={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              className="h-9 text-xs"
            />
          </MasterDataFormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField id={categoryId} label="Kategori">
              <Input
                id={categoryId}
                list={categoryListId}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Contoh: Bahan Bangunan"
                className="h-9 text-xs"
              />
              <datalist id={categoryListId}>
                {uniqueCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </MasterDataFormField>

            <MasterDataFormField
              id={priceId}
              label="Harga satuan standar (Rp)"
              error={errors.standardPrice}
            >
              <Input
                id={priceId}
                type="number"
                min={0}
                value={standardPrice}
                onChange={(e) => {
                  setStandardPrice(e.target.value);
                  if (errors.standardPrice)
                    setErrors((prev) => ({ ...prev, standardPrice: undefined }));
                }}
                error={Boolean(errors.standardPrice)}
                aria-describedby={errors.standardPrice ? `${priceId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>
          </div>

          {!Number.isNaN(numericPricePreview) && numericPricePreview >= 0 && (
            <div className="rounded-md border border-line-subtle bg-sidebar px-3 py-2 text-xs text-ink-secondary flex items-center justify-between">
              <span>Pratinjau harga standar</span>
              <span className="font-mono tabular-nums font-semibold text-ink-primary">
                {formatIDR(numericPricePreview)} / {unit.trim() || "Unit"}
              </span>
            </div>
          )}
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus material"
        entityLabel="material"
        entityName={deleteTarget?.name}
        entityCode={deleteTarget?.sapCode}
        usageWarning={deleteWarning}
        isDeleting={isDeleting}
        onConfirm={() => void handleDelete()}
        onDeactivateInstead={
          deleteTarget?.status === "Active" && Boolean(deleteWarning)
            ? () => void handleDeactivateInstead()
            : undefined
        }
        confirmLabel="Hapus material"
      />
    </div>
  );
}
