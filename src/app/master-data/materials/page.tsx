"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  ChevronLeft,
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
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { CurrencyText } from "@/components/shared/currency-text";
import { useAppState } from "@/context/app-state-context";
import { MaterialCatalogItem } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { toast } from "sonner";

export default function MasterDataMaterialsPage() {
  const {
    materials,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataMaterial,
    updateMasterDataMaterial,
    deleteMasterDataMaterial,
  } = useAppState();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialCatalogItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaterialCatalogItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Form states
  const [sapCode, setSapCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Bahan Bangunan");
  const [unit, setUnit] = useState("M3");
  const [standardPrice, setStandardPrice] = useState<number>(250000);

  const filteredMaterials = materials.filter((mat) => {
    const q = search.toLowerCase();
    return (
      mat.sapCode.toLowerCase().includes(q) ||
      mat.name.toLowerCase().includes(q) ||
      mat.category.toLowerCase().includes(q)
    );
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setSapCode(`10023${420 + materials.length}`);
    setName("");
    setCategory("Bahan Bangunan");
    setUnit("M3");
    setStandardPrice(250000);
    setDialogOpen(true);
  };

  const handleOpenEdit = (mat: MaterialCatalogItem) => {
    setEditingItem(mat);
    setSapCode(mat.sapCode);
    setName(mat.name);
    setCategory(mat.category);
    setUnit(mat.unit);
    setStandardPrice(mat.standardPrice);
    setDialogOpen(true);
  };

  const handleToggleStatus = async (mat: MaterialCatalogItem) => {
    setTogglingId(mat.id);
    try {
      const newStatus = mat.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataMaterial(mat.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status material ${mat.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
        toast.success(`Material ${deleteTarget.name} berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!sapCode.trim() || !name.trim()) {
      toast.error("Kode SAP dan deskripsi material wajib diisi");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataMaterial(editingItem.id, {
          sapCode: sapCode.trim(),
          name: name.trim(),
          category: category.trim(),
          unit: unit.trim(),
          standardPrice,
        });
        if (ok) {
          toast.success("Katalog material berhasil diperbarui!");
          setDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataMaterial({
          sapCode: sapCode.trim(),
          name: name.trim(),
          category: category.trim(),
          unit: unit.trim(),
          standardPrice,
          status: "Active",
        });
        if (ok) {
          toast.success("Material baru berhasil ditambahkan!");
          setDialogOpen(false);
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
      accessor: (mat) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {mat.sapCode}
        </span>
      ),
    },
    {
      key: "name",
      header: "Deskripsi Material",
      accessor: (mat) => (
        <span className="font-semibold text-ink-primary">{mat.name}</span>
      ),
    },
    {
      key: "category",
      header: "Kategori",
      width: "140px",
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
      header: "Harga Standar",
      align: "right",
      numeric: true,
      width: "140px",
      accessor: (mat) => (
        <CurrencyText
          value={mat.standardPrice}
          className="font-mono font-bold text-brand-subtle-text whitespace-nowrap"
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "100px",
      accessor: (mat) => <StatusPill status={mat.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "115px",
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
      accessor: (mat) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEdit(mat)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === mat.id}
            onClick={() => handleToggleStatus(mat)}
            className={`h-7 text-xs px-2 ${
              mat.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {mat.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus material ${mat.name}`}
            onClick={() => setDeleteTarget(mat)}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Hapus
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
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary flex items-center gap-2">
            <Package className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            Katalog Material Standar SAP
          </h1>
          <p className="text-xs text-ink-secondary">
            Daftar material konstruksi, precast, baja, pupuk, dan harga satuan standar referensi PO.
          </p>
        </div>

        {canManageSystem && (
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Material Baru
          </Button>
        )}
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat menambah, mengubah, atau menghapus Master Data.
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <Input
            type="text"
            aria-label="Cari kode SAP atau nama material"
            placeholder="Cari kode SAP atau nama material..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs"
          />
        </div>
        <span className="text-xs text-ink-muted font-mono tabular-nums">
          {filteredMaterials.length} Item Material Terdaftar
        </span>
      </div>

      {/* CompactTable */}
      <CompactTable
        columns={materialColumns}
        data={filteredMaterials}
        keyExtractor={(mat) => mat.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void refreshFromDatabase()}
        emptyState={{
          title: "Tidak ada material yang cocok",
          description: search ? "Ubah kata kunci pencarian Anda." : "Tambahkan material baru ke katalog SAP.",
          actionLabel: search ? "Reset Pencarian" : undefined,
          onAction: search ? () => setSearch("") : undefined,
        }}
      />

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingItem ? "Ubah Katalog Material" : "Tambah Material Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Konfigurasi kode material SAP, satuan, dan estimasi harga standar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Kode Material SAP <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={sapCode}
                  onChange={(e) => setSapCode(e.target.value)}
                  placeholder="10023..."
                  className="font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-ink-primary block mb-1">Satuan</label>
                <Input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Sak / M3 / Batang"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Deskripsi / Nama Material <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Semen Portland Tipe 1 (50kg)"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-ink-primary block mb-1">Kategori</label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Bahan Bangunan / Besi"
                />
              </div>

              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Harga Satuan Standar (Rp)
                </label>
                <Input
                  type="number"
                  value={standardPrice}
                  onChange={(e) => setStandardPrice(Number(e.target.value))}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Simpan Material"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base text-status-danger-text">
              Konfirmasi Hapus Material
            </DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus material &quot;{deleteTarget?.name}&quot; ({deleteTarget?.sapCode}) dari sistem? Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} disabled={isDeleting}>
              Batal
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Menghapus..." : "Ya, Hapus Material"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
