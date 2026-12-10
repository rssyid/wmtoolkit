"use client";

import React, { useId, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import { MasterDataPageHeader } from "@/components/master-data/master-data-page-header";
import { MasterDataToolbar } from "@/components/master-data/master-data-toolbar";
import { MasterDataRowActions } from "@/components/master-data/master-data-row-actions";
import { MasterDataDeleteDialog } from "@/components/master-data/master-data-delete-dialog";
import { MasterDataFormField } from "@/components/master-data/master-data-form-field";
import {
  compareTextId,
  isDuplicateCode,
  matchesStatusFilter,
  toggleSortState,
  type SortState,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn, formatIDDate } from "@/lib/utils";

export interface ClassificationItemBase {
  id: string;
  code: string;
  name: string;
  description: string;
  status: "Active" | "Inactive";
  updatedAt: string;
}

type ClassificationSortKey = "code" | "name" | "usage" | "status" | "updatedAt";

export interface ClassificationMasterViewProps<T extends ClassificationItemBase> {
  title: string;
  description: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    "aria-hidden"?: boolean;
  }>;
  entitySingular: string;
  entityPlural: string;
  codeLabel: string;
  nameLabel: string;
  descLabel: string;
  codePlaceholder: string;
  namePlaceholder: string;
  descPlaceholder: string;
  defaultCodePrefix: string;
  addButtonLabel: string;
  drawerCreateDesc: string;
  drawerEditDesc: string;
  items: T[];
  usageByKey: Record<string, number>;
  getUsageKey: (item: T) => string;
  isLoading: boolean;
  loadError: string | null;
  tableDensity: "compact" | "comfortable";
  canManageSystem: boolean;
  onRetry: () => void;
  onAdd: (payload: Omit<ClassificationItemBase, "id" | "updatedAt">) => Promise<boolean>;
  onUpdate: (id: string, payload: Partial<ClassificationItemBase>) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

/** Tampilan seragam untuk sub-modul klasifikasi (Kategori Proyek, Tipe Proyek, Tipe Pengadaan). */
export function ClassificationMasterView<T extends ClassificationItemBase>({
  title,
  description,
  icon,
  entitySingular,
  entityPlural,
  codeLabel,
  nameLabel,
  descLabel,
  codePlaceholder,
  namePlaceholder,
  descPlaceholder,
  defaultCodePrefix,
  addButtonLabel,
  drawerCreateDesc,
  drawerEditDesc,
  items,
  usageByKey,
  getUsageKey,
  isLoading,
  loadError,
  tableDensity,
  canManageSystem,
  onRetry,
  onAdd,
  onUpdate,
  onDelete,
}: ClassificationMasterViewProps<T>) {
  const entityTitle =
    entitySingular.charAt(0).toUpperCase() + entitySingular.slice(1);

  const formId = useId();
  const codeFieldId = useId();
  const nameFieldId = useId();
  const descFieldId = useId();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [sort, setSort] = useState<SortState<ClassificationSortKey>>({
    key: "code",
    direction: "asc",
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<T | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({});

  const statusCounts = useMemo(() => {
    const active = items.filter((item) => item.status === "Active").length;
    return {
      all: items.length,
      active,
      inactive: items.length - active,
    };
  }, [items]);

  const usedCount = useMemo(
    () => items.filter((item) => (usageByKey[getUsageKey(item)] ?? 0) > 0).length,
    [items, usageByKey, getUsageKey]
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (!matchesStatusFilter(item.status, statusFilter)) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "code":
          return compareTextId(a.code, b.code) * dir;
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "usage": {
          const ua = usageByKey[getUsageKey(a)] ?? 0;
          const ub = usageByKey[getUsageKey(b)] ?? 0;
          return (ua - ub) * dir || compareTextId(a.name, b.name);
        }
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.code, b.code);
        case "updatedAt":
          return compareTextId(a.updatedAt, b.updatedAt) * dir;
        default:
          return 0;
      }
    });
  }, [items, search, statusFilter, sort, usageByKey, getUsageKey]);

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== "ALL";

  const handleOpenAdd = () => {
    setEditingItem(null);
    setCode(`${defaultCodePrefix}-${String(items.length + 1).padStart(2, "0")}`);
    setName("");
    setItemDesc("");
    setErrors({});
    setDrawerOpen(true);
  };

  const handleOpenEdit = (item: T) => {
    setEditingItem(item);
    setCode(item.code);
    setName(item.name);
    setItemDesc(item.description || "");
    setErrors({});
    setDrawerOpen(true);
  };

  const handleToggleStatus = async (item: T) => {
    setTogglingId(item.id);
    try {
      const nextStatus = item.status === "Active" ? "Inactive" : "Active";
      const ok = await onUpdate(item.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status ${entitySingular} "${item.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}.`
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
        toast.success(`${entityTitle} "${deleteTarget.name}" berhasil dihapus.`);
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
    const trimmedCode = code.trim();
    const trimmedName = name.trim();

    if (!trimmedCode) {
      nextErrors.code = `${codeLabel} wajib diisi.`;
    } else if (
      isDuplicateCode(items, (it) => it.code, trimmedCode, editingItem?.id)
    ) {
      nextErrors.code = `${codeLabel} "${trimmedCode}" sudah dipakai entri lain.`;
    }

    if (!trimmedName) {
      nextErrors.name = `${nameLabel} wajib diisi.`;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await onUpdate(editingItem.id, {
          code: trimmedCode,
          name: trimmedName,
          description: itemDesc.trim(),
        });
        if (ok) {
          toast.success(`Perubahan ${entitySingular} berhasil disimpan.`);
          setDrawerOpen(false);
        }
      } else {
        const ok = await onAdd({
          code: trimmedCode,
          name: trimmedName,
          description: itemDesc.trim(),
          status: "Active",
        });
        if (ok) {
          toast.success(`${entityTitle} baru berhasil ditambahkan.`);
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: CompactColumn<T>[] = [
    {
      key: "code",
      header: codeLabel,
      width: "130px",
      sortable: true,
      sortActive: sort.key === "code",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "code")),
      accessor: (item) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {item.code}
        </span>
      ),
    },
    {
      key: "name",
      header: nameLabel,
      width: "220px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (item) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">
          {item.name}
        </span>
      ),
    },
    {
      key: "description",
      header: descLabel,
      accessor: (item) => (
        <span className="text-ink-secondary line-clamp-2">
          {item.description || "-"}
        </span>
      ),
    },
    {
      key: "usage",
      header: "Dipakai proyek",
      align: "center",
      numeric: true,
      width: "125px",
      sortable: true,
      sortActive: sort.key === "usage",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "usage", "desc")),
      accessor: (item) => {
        const count = usageByKey[getUsageKey(item)] ?? 0;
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
      width: "100px",
      sortable: true,
      sortActive: sort.key === "status",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "status")),
      accessor: (item) => <StatusPill status={item.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "115px",
      sortable: true,
      sortActive: sort.key === "updatedAt",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "updatedAt", "desc")),
      accessor: (item) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(item.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "195px",
      accessor: (item) => (
        <MasterDataRowActions
          canManageSystem={canManageSystem}
          isActive={item.status === "Active"}
          entityName={`${entitySingular} ${item.name}`}
          onEdit={() => handleOpenEdit(item)}
          onToggleStatus={() => void handleToggleStatus(item)}
          onDelete={() => setDeleteTarget(item)}
          isToggling={togglingId === item.id}
        />
      ),
    },
  ];

  const deleteUsageCount = deleteTarget
    ? usageByKey[getUsageKey(deleteTarget)] ?? 0
    : 0;

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title={title}
        description={description}
        icon={icon}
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
              <span>{addButtonLabel}</span>
            </Button>
          ) : undefined
        }
        summaryItems={[
          {
            label: `Total ${entityPlural}`,
            value: statusCounts.all,
            hint: "Seluruh entri terdaftar",
          },
          {
            label: "Status aktif",
            value: statusCounts.active,
            tone: statusCounts.active > 0 ? "success" : "warning",
            hint: "Tersedia pada pilihan proyek",
          },
          {
            label: "Status nonaktif",
            value: statusCounts.inactive,
            hint: "Disembunyikan dari pilihan baru",
          },
          {
            label: "Terpakai di proyek",
            value: usedCount,
            hint: "Entri yang dipakai proyek aktif",
          },
        ]}
      />

      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Cari kode, nama, atau deskripsi ${entitySingular}...`}
        searchAriaLabel={`Cari ${entityPlural}`}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${items.length} ${entityPlural}`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSearch("");
          setStatusFilter("ALL");
        }}
      />

      <CompactTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(item) => item.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={onRetry}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingItem ? editingItem.id : null}
        emptyState={{
          title: `Tidak ada ${entitySingular} yang cocok`,
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter status."
            : `Tambahkan ${entitySingular} baru untuk digunakan pada formulir proyek.`,
          actionLabel: hasActiveFilters ? "Reset filter" : undefined,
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
        code={editingItem?.code}
        status={editingItem ? <StatusPill status={editingItem.status} size="sm" /> : undefined}
        title={editingItem ? `Ubah ${entitySingular}` : `Tambah ${entitySingular} baru`}
        description={editingItem ? drawerEditDesc : drawerCreateDesc}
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
              {editingItem ? "Simpan perubahan" : `Simpan ${entitySingular}`}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <MasterDataFormField
            id={codeFieldId}
            label={codeLabel}
            required
            error={errors.code}
            hint="Gunakan kode singkat dan unik sebagai referensi standar."
          >
            <Input
              id={codeFieldId}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
              }}
              placeholder={codePlaceholder}
              error={Boolean(errors.code)}
              aria-describedby={errors.code ? `${codeFieldId}-error` : undefined}
              className="font-mono text-xs uppercase h-9"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={nameFieldId}
            label={nameLabel}
            required
            error={errors.name}
          >
            <Input
              id={nameFieldId}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder={namePlaceholder}
              error={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameFieldId}-error` : undefined}
              className="text-xs h-9"
            />
          </MasterDataFormField>

          <MasterDataFormField
            id={descFieldId}
            label={descLabel}
            hint="Opsional. Membantu tim memilih klasifikasi yang tepat saat mengisi proyek."
          >
            <Textarea
              id={descFieldId}
              rows={4}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder={descPlaceholder}
              className="border-line-strong text-xs"
            />
          </MasterDataFormField>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Hapus ${entitySingular}`}
        entityLabel={entitySingular}
        entityName={deleteTarget?.name}
        entityCode={deleteTarget?.code}
        usageWarning={
          deleteUsageCount > 0
            ? `${entityTitle} ini masih dipakai pada ${deleteUsageCount} proyek aktif. Data tidak bisa dihapus selama masih terhubung, tetapi Anda dapat menonaktifkannya agar tidak muncul di pilihan proyek baru.`
            : null
        }
        isDeleting={isDeleting}
        onConfirm={() => void handleDelete()}
        onDeactivateInstead={
          deleteTarget?.status === "Active" && deleteUsageCount > 0
            ? () => void handleDeactivateInstead()
            : undefined
        }
        confirmLabel={`Hapus ${entitySingular}`}
      />
    </div>
  );
}
