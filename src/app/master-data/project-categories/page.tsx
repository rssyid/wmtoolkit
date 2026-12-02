"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Tags, Plus, Search, Edit2, Trash2, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { ProjectCategoryItem } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { toast } from "sonner";

export default function MasterDataProjectCategoriesPage() {
  const {
    projectCategories,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataProjectCategory,
    updateMasterDataProjectCategory,
    deleteMasterDataProjectCategory,
  } = useAppState();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProjectCategoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectCategoryItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Form states
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const filtered = (projectCategories || []).filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.code.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenAdd = () => {
    setEditingItem(null);
    setCode(`CAT-0${(projectCategories?.length || 0) + 1}`);
    setName("");
    setDescription("");
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: ProjectCategoryItem) => {
    setEditingItem(item);
    setCode(item.code);
    setName(item.name);
    setDescription(item.description);
    setDialogOpen(true);
  };

  const handleToggleStatus = async (item: ProjectCategoryItem) => {
    setTogglingId(item.id);
    try {
      const newStatus = item.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataProjectCategory(item.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status kategori ${item.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
      const ok = await deleteMasterDataProjectCategory(deleteTarget.id);
      if (ok) {
        toast.success(`Kategori proyek ${deleteTarget.name} berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!code.trim() || !name.trim()) {
      toast.error("Kode dan nama kategori proyek wajib diisi");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataProjectCategory(editingItem.id, {
          code: code.trim(),
          name: name.trim(),
          description: description.trim(),
        });
        if (ok) {
          toast.success("Kategori proyek berhasil diperbarui!");
          setDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataProjectCategory({
          code: code.trim(),
          name: name.trim(),
          description: description.trim(),
          status: "Active",
        });
        if (ok) {
          toast.success("Kategori proyek baru berhasil ditambahkan!");
          setDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoryColumns: CompactColumn<ProjectCategoryItem>[] = [
    {
      key: "code",
      header: "Kode Kategori",
      width: "130px",
      accessor: (item) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {item.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Kategori",
      width: "210px",
      accessor: (item) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">
          {item.name}
        </span>
      ),
    },
    {
      key: "description",
      header: "Deskripsi & Ruang Lingkup",
      accessor: (item) => (
        <span className="text-ink-secondary">{item.description}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "100px",
      accessor: (item) => <StatusPill status={item.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "120px",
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
      width: "185px",
      accessor: (item) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEdit(item)}
            className="h-7 px-2 text-xs gap-1"
          >
            <Edit2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === item.id}
            onClick={() => handleToggleStatus(item)}
            className={`h-7 px-2 text-xs ${
              item.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {item.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus kategori ${item.name}`}
            onClick={() => setDeleteTarget(item)}
            className="h-7 px-2 text-xs text-status-danger-text hover:bg-status-danger-bg"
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/master-data"
            className="text-xs text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1 mb-1 transition-colors duration-150 rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kembali ke Master Data
          </Link>
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary flex items-center gap-2">
            <Tags className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            Master Data Kategori Proyek
          </h1>
          <p className="text-xs text-ink-secondary">
            Daftar pengelompokan pekerjaan teknik perkebunan (misal: Bangunan Air, Tanggul, Desilting, Jembatan, Jalan).
          </p>
        </div>

        {canManageSystem && (
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Kategori Proyek
          </Button>
        )}
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat menambah, mengubah, atau menghapus Master Data.
        </div>
      )}

      <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <Input
            type="text"
            aria-label="Cari kode atau nama kategori proyek"
            placeholder="Cari kode atau nama kategori..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs"
          />
        </div>
        <span className="text-xs text-ink-muted font-mono tabular-nums">
          {filtered.length} Kategori Terdaftar
        </span>
      </div>

      <CompactTable
        columns={categoryColumns}
        data={filtered}
        keyExtractor={(item) => item.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void refreshFromDatabase()}
        emptyState={{
          title: "Tidak ada kategori proyek yang cocok",
          description: search ? "Ubah kata kunci pencarian Anda." : "Tambahkan kategori proyek baru.",
          actionLabel: search ? "Reset Pencarian" : undefined,
          onAction: search ? () => setSearch("") : undefined,
        }}
      />

      {/* Dialog Add/Edit */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingItem ? "Ubah Kategori Proyek" : "Tambah Kategori Proyek Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tentukan kode dan nama kategori pekerjaan teknik untuk pengelompokan proyek kebun.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div>
              <label className="text-xs font-semibold text-ink-primary mb-1 block">
                Kode Kategori <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Contoh: CAT-BA, CAT-TGL, CAT-DSL"
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-ink-primary mb-1 block">
                Nama Kategori <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Bangunan Air, Tanggul, Desilting"
                className="text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-ink-primary mb-1 block">
                Deskripsi &amp; Ruang Lingkup
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Infrastruktur pintu air, klep otomatis, saluran dan water intake..."
                rows={3}
                className="text-xs"
              />
            </div>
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
              {isSubmitting ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Tambah Kategori"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base text-status-danger-text">Hapus Kategori Proyek</DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus kategori proyek{" "}
              <strong className="text-ink-primary">{deleteTarget?.name}</strong> ({deleteTarget?.code}) dari database?
              Tindakan ini tidak dapat dibatalkan.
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
              {isDeleting ? "Menghapus..." : "Hapus Kategori"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
