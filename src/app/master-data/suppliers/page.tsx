"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Truck,
  Plus,
  Search,
  Edit2,
  Trash2,
  ChevronLeft,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { Supplier } from "@/types";
import { toast } from "sonner";

export default function MasterDataSuppliersPage() {
  const {
    suppliers,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataSupplier,
    updateMasterDataSupplier,
    deleteMasterDataSupplier,
  } = useAppState();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [editingItem, setEditingItem] = useState<Supplier | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Form states
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Kontraktor Sipil");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [rating, setRating] = useState<number>(4.8);

  const filteredSuppliers = suppliers.filter((sup) => {
    const q = search.toLowerCase();
    return (
      sup.code.toLowerCase().includes(q) ||
      sup.name.toLowerCase().includes(q) ||
      sup.category.toLowerCase().includes(q)
    );
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    const seq = String(suppliers.length + 1).padStart(4, "0");
    setCode(`VND-${seq}`);
    setName("");
    setCategory("Kontraktor Sipil & Tata Air");
    setContactPerson("");
    setPhone("");
    setNpwp("");
    setRating(4.5);
    setDialogOpen(true);
  };

  const handleOpenEdit = (sup: Supplier) => {
    setEditingItem(sup);
    setCode(sup.code);
    setName(sup.name);
    setCategory(sup.category);
    setContactPerson(sup.contactPerson);
    setPhone(sup.phone);
    setNpwp(sup.npwp);
    setRating(sup.rating);
    setDialogOpen(true);
  };

  const handleToggleStatus = async (sup: Supplier) => {
    const newStatus = sup.status === "Active" ? "Inactive" : "Active";
    setTogglingId(sup.id);
    try {
      const ok = await updateMasterDataSupplier(sup.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status rekanan ${sup.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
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
        toast.success(`Rekanan ${deleteTarget.name} berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!code.trim() || !name.trim()) {
      toast.error("Kode dan nama rekanan wajib diisi");
      return;
    }
    if (Number.isNaN(Number(rating)) || rating < 0 || rating > 5) {
      toast.error("Rating kinerja harus bernilai antara 0 sampai 5");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataSupplier(editingItem.id, {
          code: code.trim(),
          name: name.trim(),
          category: category.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          npwp: npwp.trim(),
          rating,
        });
        if (ok) {
          toast.success("Data supplier berhasil diperbarui!");
          setDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataSupplier({
          code: code.trim(),
          name: name.trim(),
          category: category.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          npwp: npwp.trim(),
          rating,
          status: "Active",
        });
        if (ok) {
          toast.success("Supplier baru berhasil ditambahkan!");
          setDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const supplierColumns: CompactColumn<Supplier>[] = [
    {
      key: "code",
      header: "Kode Vendor",
      width: "105px",
      accessor: (sup) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {sup.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Perusahaan Rekanan",
      accessor: (sup) => (
        <span className="font-semibold text-ink-primary">{sup.name}</span>
      ),
    },
    {
      key: "category",
      header: "Kualifikasi / Bidang",
      width: "160px",
      accessor: (sup) => (
        <span className="text-[11px] px-2 py-0.5 rounded bg-sidebar border border-line-subtle text-ink-secondary whitespace-nowrap inline-block">
          {sup.category}
        </span>
      ),
    },
    {
      key: "contactPerson",
      header: "Contact Person",
      width: "130px",
      accessor: (sup) => <span className="text-ink-primary whitespace-nowrap">{sup.contactPerson}</span>,
    },
    {
      key: "phone",
      header: "No. Telepon",
      width: "120px",
      accessor: (sup) => (
        <span className="font-mono tabular-nums text-ink-secondary whitespace-nowrap">
          {sup.phone}
        </span>
      ),
    },
    {
      key: "npwp",
      header: "NPWP",
      width: "135px",
      accessor: (sup) => (
        <span className="font-mono tabular-nums text-[11px] text-ink-muted whitespace-nowrap">
          {sup.npwp}
        </span>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      align: "center",
      width: "85px",
      accessor: (sup) => (
        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-status-warning-text bg-status-warning-bg border border-status-warning-border px-2 py-0.5 rounded">
          <Star className="w-3 h-3 fill-current" strokeWidth={1.75} aria-hidden="true" />
          {sup.rating}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "95px",
      accessor: (sup) => <StatusPill status={sup.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "180px",
      accessor: (sup) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEdit(sup)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === sup.id}
            onClick={() => handleToggleStatus(sup)}
            className={`h-7 text-xs px-2 ${
              sup.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {sup.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus rekanan ${sup.name}`}
            onClick={() => setDeleteTarget(sup)}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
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
            <Truck className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            Daftar Rekanan &amp; Supplier (Vendors)
          </h1>
          <p className="text-xs text-ink-secondary">
            Direktori kontraktor, penyedia material, precast, alat berat, dan evaluasi rating kinerja.
          </p>
        </div>

        {canManageSystem && (
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Rekanan Baru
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
            aria-label="Cari kode atau nama rekanan"
            placeholder="Cari kode atau nama rekanan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs"
          />
        </div>
        <span className="text-xs text-ink-muted font-mono tabular-nums">
          {filteredSuppliers.length} Rekanan Terdaftar
        </span>
      </div>

      {/* CompactTable */}
      <CompactTable
        columns={supplierColumns}
        data={filteredSuppliers}
        keyExtractor={(sup) => sup.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void refreshFromDatabase()}
        emptyState={{
          title: "Tidak ada rekanan yang cocok",
          description: search ? "Ubah kata kunci pencarian Anda." : "Tambahkan rekanan/supplier baru ke direktori.",
          actionLabel: search ? "Reset Pencarian" : undefined,
          onAction: search ? () => setSearch("") : undefined,
        }}
      />

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingItem ? "Ubah Data Rekanan" : "Tambah Rekanan Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Masukkan nomor kode vendor, NPWP resmi, dan nomor kontak aktif.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Kode Vendor <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="VND-..."
                  className="h-9 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Rating Kinerja (1-5)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="h-9 font-mono tabular-nums text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Nama Perusahaan Rekanan <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: PT Wira Rekayasa Konstruksi"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Kualifikasi / Spesialisasi
                </label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Kontraktor Sipil & Tata Air"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Contact Person (PIC)
                </label>
                <Input
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="Nama PIC"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Nomor Telepon / WA
                </label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-..."
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">Nomor Pokok Wajib Pajak (NPWP)</label>
              <Input
                value={npwp}
                onChange={(e) => setNpwp(e.target.value)}
                placeholder="01.423.854.2-121.000"
                className="h-9 font-mono text-xs"
              />
            </div>
          </DialogBody>

          <DialogFooter>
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
              {isSubmitting ? "Menyimpan..." : "Simpan Data Rekanan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base text-status-danger-text">Hapus Data Rekanan</DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus rekanan{" "}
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
              {isDeleting ? "Menghapus..." : "Hapus Rekanan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
