"use client";

import React, { useId, useMemo, useState } from "react";
import { Plus, Star, Truck } from "lucide-react";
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
  buildSupplierUsageCounts,
  compareTextId,
  isDuplicateCode,
  matchesStatusFilter,
  toggleSortState,
  type SortState,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn } from "@/lib/utils";
import type { Supplier } from "@/types";

type SupplierSortKey =
  | "code"
  | "name"
  | "category"
  | "rating"
  | "history"
  | "status";

type RatingFilterValue = "ALL" | "TOP" | "GOOD" | "REVIEW";

export default function MasterDataSuppliersPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    suppliers,
    refreshMasterDataSlice,
    addMasterDataSupplier,
    updateMasterDataSupplier,
    deleteMasterDataSupplier,
  } = useMasterDataState();
  const { pos, vendorEvaluations, refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

  const formId = useId();
  const codeId = useId();
  const ratingId = useId();
  const nameId = useId();
  const categoryId = useId();
  const categoryListId = useId();
  const contactId = useId();
  const phoneId = useId();
  const npwpId = useId();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [ratingFilter, setRatingFilter] = useState<RatingFilterValue>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<SupplierSortKey>>({
    key: "code",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [editingItem, setEditingItem] = useState<Supplier | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Kontraktor Sipil & Tata Air");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [rating, setRating] = useState<string>("4.5");
  const [errors, setErrors] = useState<{
    code?: string;
    name?: string;
    rating?: string;
  }>({});

  const supplierUsage = useMemo(
    () => buildSupplierUsageCounts(pos, vendorEvaluations),
    [pos, vendorEvaluations]
  );

  const uniqueCategories = useMemo(
    () =>
      Array.from(
        new Set(suppliers.map((s) => s.category.trim()).filter(Boolean))
      ).sort(compareTextId),
    [suppliers]
  );

  const statusCounts = useMemo(() => {
    const active = suppliers.filter((s) => s.status === "Active").length;
    return {
      all: suppliers.length,
      active,
      inactive: suppliers.length - active,
    };
  }, [suppliers]);

  const summaryStats = useMemo(() => {
    const activeItems = suppliers.filter((s) => s.status === "Active");
    const avgRating =
      activeItems.length > 0
        ? activeItems.reduce((sum, s) => sum + (Number(s.rating) || 0), 0) /
          activeItems.length
        : null;
    const totalHistory = Object.values(supplierUsage).reduce(
      (sum, stat) => sum + stat.totalCount,
      0
    );
    return {
      avgRating,
      totalHistory,
    };
  }, [suppliers, supplierUsage]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = suppliers.filter((sup) => {
      if (!matchesStatusFilter(sup.status, statusFilter)) return false;
      if (categoryFilter !== "ALL" && sup.category !== categoryFilter) return false;
      if (ratingFilter === "TOP" && sup.rating < 4.5) return false;
      if (ratingFilter === "GOOD" && (sup.rating < 4.0 || sup.rating >= 4.5))
        return false;
      if (ratingFilter === "REVIEW" && sup.rating >= 4.0) return false;
      if (!q) return true;
      return (
        sup.code.toLowerCase().includes(q) ||
        sup.name.toLowerCase().includes(q) ||
        sup.category.toLowerCase().includes(q) ||
        (sup.contactPerson || "").toLowerCase().includes(q) ||
        (sup.phone || "").toLowerCase().includes(q) ||
        (sup.npwp || "").toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "code":
          return compareTextId(a.code, b.code) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "category":
          return compareTextId(a.category, b.category) * dir || compareTextId(a.name, b.name);
        case "rating":
          return (a.rating - b.rating) * dir;
        case "history": {
          const ha = supplierUsage[a.id]?.totalCount ?? 0;
          const hb = supplierUsage[b.id]?.totalCount ?? 0;
          return (ha - hb) * dir || compareTextId(a.name, b.name);
        }
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        default:
          return 0;
      }
    });
  }, [
    suppliers,
    search,
    statusFilter,
    categoryFilter,
    ratingFilter,
    sort,
    supplierUsage,
  ]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "ALL" ||
    ratingFilter !== "ALL" ||
    statusFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setRatingFilter("ALL");
    setStatusFilter("ALL");
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    const seq = String(suppliers.length + 1).padStart(4, "0");
    setCode(`VND-${seq}`);
    setName("");
    setCategory("Kontraktor Sipil & Tata Air");
    setContactPerson("");
    setPhone("");
    setNpwp("");
    setRating("4.5");
    setErrors({});
    setDrawerOpen(true);
  };

  const handleOpenEdit = (sup: Supplier) => {
    setEditingItem(sup);
    setCode(sup.code);
    setName(sup.name);
    setCategory(sup.category);
    setContactPerson(sup.contactPerson || "");
    setPhone(sup.phone || "");
    setNpwp(sup.npwp || "");
    setRating(String(sup.rating));
    setErrors({});
    setDrawerOpen(true);
  };

  const handleToggleStatus = async (sup: Supplier) => {
    const nextStatus = sup.status === "Active" ? "Inactive" : "Active";
    setTogglingId(sup.id);
    try {
      const ok = await updateMasterDataSupplier(sup.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status rekanan "${sup.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}.`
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
      const ok = await deleteMasterDataSupplier(deleteTarget.id);
      if (ok) {
        toast.success(`Rekanan "${deleteTarget.name}" berhasil dihapus.`);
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
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const parsedRating = Number(rating);

    if (!trimmedCode) {
      nextErrors.code = "Kode vendor wajib diisi.";
    } else if (
      isDuplicateCode(suppliers, (s) => s.code, trimmedCode, editingItem?.id)
    ) {
      nextErrors.code = `Kode vendor "${trimmedCode}" sudah terdaftar.`;
    }
    if (!trimmedName) {
      nextErrors.name = "Nama perusahaan rekanan wajib diisi.";
    }
    if (Number.isNaN(parsedRating) || parsedRating < 0 || parsedRating > 5) {
      nextErrors.rating = "Rating kinerja harus bernilai antara 0 sampai 5.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataSupplier(editingItem.id, {
          code: trimmedCode,
          name: trimmedName,
          category: category.trim() || "Kontraktor Sipil",
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          npwp: npwp.trim(),
          rating: parsedRating,
        });
        if (ok) {
          toast.success("Data supplier berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await addMasterDataSupplier({
          code: trimmedCode,
          name: trimmedName,
          category: category.trim() || "Kontraktor Sipil",
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          npwp: npwp.trim(),
          rating: parsedRating,
          status: "Active",
        });
        if (ok) {
          toast.success("Supplier baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const supplierColumns: CompactColumn<Supplier>[] = [
    {
      key: "code",
      header: "Kode vendor",
      width: "110px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (sup) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {sup.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama perusahaan rekanan",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (sup) => (
        <span className="font-semibold text-ink-primary">{sup.name}</span>
      ),
    },
    {
      key: "category",
      header: "Bidang kualifikasi",
      width: "165px",
      sortable: true,
      sortActive: sort.key === "category",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "category")),
      accessor: (sup) => (
        <span className="text-[11px] px-2 py-0.5 rounded bg-sidebar border border-line-subtle text-ink-secondary whitespace-nowrap inline-block">
          {sup.category}
        </span>
      ),
    },
    {
      key: "contactPerson",
      header: "PIC dan kontak",
      width: "155px",
      accessor: (sup) => (
        <div className="whitespace-nowrap">
          <span className="text-ink-primary block text-xs">
            {sup.contactPerson || "-"}
          </span>
          {sup.phone && (
            <span className="font-mono tabular-nums text-[11px] text-ink-muted">
              {sup.phone}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "npwp",
      header: "NPWP",
      width: "135px",
      accessor: (sup) => (
        <span className="font-mono tabular-nums text-[11px] text-ink-muted whitespace-nowrap">
          {sup.npwp || "-"}
        </span>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      align: "center",
      numeric: true,
      width: "85px",
      sortable: true,
      sortActive: sort.key === "rating",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "rating", "desc")),
      accessor: (sup) => (
        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-status-warning-text bg-status-warning-bg border border-status-warning-border px-2 py-0.5 rounded">
          <Star className="w-3 h-3 fill-current" strokeWidth={1.75} aria-hidden="true" />
          {sup.rating}
        </span>
      ),
    },
    {
      key: "history",
      header: "Riwayat",
      align: "center",
      numeric: true,
      width: "120px",
      sortable: true,
      sortActive: sort.key === "history",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "history", "desc")),
      accessor: (sup) => {
        const stat = supplierUsage[sup.id] ?? { poCount: 0, evalCount: 0, totalCount: 0 };
        return (
          <span
            className={cn(
              "font-mono tabular-nums text-[11px] whitespace-nowrap",
              stat.totalCount > 0 ? "font-medium text-ink-primary" : "text-ink-muted"
            )}
          >
            {stat.poCount} PO, {stat.evalCount} evaluasi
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
      accessor: (sup) => <StatusPill status={sup.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (sup) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={sup.status === "Active"}
          entityName={`rekanan ${sup.name}`}
          onEdit={() => handleOpenEdit(sup)}
          onToggleStatus={() => void handleToggleStatus(sup)}
          onDelete={() => setDeleteTarget(sup)}
          isToggling={togglingId === sup.id}
        />
      ),
    },
  ];

  const deleteStat = deleteTarget ? supplierUsage[deleteTarget.id] : undefined;
  const deleteWarning =
    deleteStat && deleteStat.totalCount > 0
      ? `Rekanan ini punya ${deleteStat.poCount} PO dan ${deleteStat.evalCount} catatan evaluasi vendor. Data tidak bisa dihapus selama masih memiliki riwayat transaksi.`
      : null;

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Daftar rekanan dan supplier"
        description="Direktori kontraktor sipil, penyedia material, precast, dan alat berat beserta evaluasi rating kinerja."
        icon={Truck}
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
              <span>Tambah rekanan baru</span>
            </Button>
          ) : undefined
        }
        summaryItems={[
          {
            label: "Rekanan aktif",
            value: `${statusCounts.active}/${statusCounts.all}`,
            tone: statusCounts.active > 0 ? "success" : "warning",
            hint: `${statusCounts.inactive} nonaktif`,
          },
          {
            label: "Rata-rata rating",
            value:
              summaryStats.avgRating !== null
                ? `${summaryStats.avgRating.toFixed(1)} / 5.0`
                : "-",
            hint: "Dari rekanan berstatus aktif",
          },
          {
            label: "Bidang kualifikasi",
            value: uniqueCategories.length,
            hint: "Spesialisasi kontraktor dan pemasok",
          },
          {
            label: "Riwayat PO dan evaluasi",
            value: summaryStats.totalHistory,
            hint: "Total keterlibatan pengadaan",
          },
        ]}
      />

      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode, nama rekanan, PIC, telepon, atau NPWP..."
        searchAriaLabel="Cari kode atau nama rekanan"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${suppliers.length} rekanan`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={
          <>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger
                aria-label="Filter bidang kualifikasi"
                className="h-11 sm:h-8 w-full sm:w-[190px] text-xs"
              >
                <SelectValue placeholder="Semua bidang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua bidang</SelectItem>
                {uniqueCategories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={ratingFilter}
              onValueChange={(v) => setRatingFilter(v as RatingFilterValue)}
            >
              <SelectTrigger
                aria-label="Filter rating kinerja"
                className="h-11 sm:h-8 w-full sm:w-[155px] text-xs"
              >
                <SelectValue placeholder="Semua rating" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua rating</SelectItem>
                <SelectItem value="TOP">Rating 4,5 ke atas</SelectItem>
                <SelectItem value="GOOD">Rating 4,0 sampai 4,4</SelectItem>
                <SelectItem value="REVIEW">Rating di bawah 4,0</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      <CompactTable
        columns={supplierColumns}
        data={filteredAndSorted}
        keyExtractor={(sup) => sup.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void handleRetryLoad()}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingItem ? editingItem.id : null}
        emptyState={{
          title: "Tidak ada rekanan yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter bidang, rating, atau status."
            : "Tambahkan rekanan atau supplier baru ke direktori.",
          actionLabel: hasActiveFilters ? "Reset filter" : undefined,
          onAction: hasActiveFilters ? resetFilters : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="md"
        code={editingItem?.code}
        status={editingItem ? <StatusPill status={editingItem.status} size="sm" /> : undefined}
        title={editingItem ? "Ubah data rekanan" : "Tambah rekanan baru"}
        description="Masukkan kode vendor SAP, kualifikasi bidang, NPWP resmi, dan kontak PIC aktif."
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
              {editingItem ? "Simpan perubahan" : "Simpan data rekanan"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={codeId}
              label="Kode vendor"
              required
              error={errors.code}
            >
              <Input
                id={codeId}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="Contoh: VND-0001"
                error={Boolean(errors.code)}
                aria-describedby={errors.code ? `${codeId}-error` : undefined}
                className="h-9 font-mono text-xs uppercase"
              />
            </MasterDataFormField>

            <MasterDataFormField
              id={ratingId}
              label="Rating kinerja (0 sampai 5)"
              error={errors.rating}
            >
              <Input
                id={ratingId}
                type="number"
                step="0.1"
                min={0}
                max={5}
                value={rating}
                onChange={(e) => {
                  setRating(e.target.value);
                  if (errors.rating) setErrors((prev) => ({ ...prev, rating: undefined }));
                }}
                error={Boolean(errors.rating)}
                aria-describedby={errors.rating ? `${ratingId}-error` : undefined}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </MasterDataFormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField
              id={nameId}
              label="Nama perusahaan rekanan"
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
                placeholder="Contoh: PT Wira Rekayasa Konstruksi"
                error={Boolean(errors.name)}
                aria-describedby={errors.name ? `${nameId}-error` : undefined}
                className="h-9 text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField id={categoryId} label="Kualifikasi atau spesialisasi">
              <Input
                id={categoryId}
                list={categoryListId}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Contoh: Kontraktor Sipil dan Tata Air"
                className="h-9 text-xs"
              />
              <datalist id={categoryListId}>
                {uniqueCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </MasterDataFormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MasterDataFormField id={contactId} label="Narahubung (PIC)">
              <Input
                id={contactId}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Contoh: Andi Pratama"
                className="h-9 text-xs"
              />
            </MasterDataFormField>

            <MasterDataFormField id={phoneId} label="Nomor telepon atau WhatsApp">
              <Input
                id={phoneId}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="h-9 font-mono text-xs"
              />
            </MasterDataFormField>
          </div>

          <MasterDataFormField
            id={npwpId}
            label="Nomor Pokok Wajib Pajak (NPWP)"
            hint="Diperlukan untuk verifikasi administrasi PO dan kontrak SPK."
          >
            <Input
              id={npwpId}
              value={npwp}
              onChange={(e) => setNpwp(e.target.value)}
              placeholder="Contoh: 01.423.854.2-121.000"
              className="h-9 font-mono text-xs"
            />
          </MasterDataFormField>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus data rekanan"
        entityLabel="rekanan"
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
        confirmLabel="Hapus rekanan"
      />
    </div>
  );
}
