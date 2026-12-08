"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Users2,
  Plus,
  Search,
  Edit2,
  Trash2,
  ChevronLeft,
  Shield,
  Camera,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AvatarPickerDialog } from "@/components/shared/avatar-picker-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { AppUser, SystemRole } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { toast } from "sonner";

function getRoleBadge(roleStr: string): { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger" } {
  const normalized = (roleStr || "").toUpperCase();
  if (normalized.includes("ADMIN")) {
    return { label: "ADMIN", tone: "neutral" };
  }
  if (normalized.includes("APPROVER")) {
    return { label: "APPROVER", tone: "warning" };
  }
  if (normalized.includes("VIEWER")) {
    return { label: "VIEWER", tone: "info" };
  }
  return { label: "PIC", tone: "success" };
}

function getInitials(name?: string) {
  if (!name) return "U";
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function MasterDataUsersPage() {
  const {
    users,
    companies,
    locations,
    activeUserId,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataUser,
    updateMasterDataUser,
    deleteMasterDataUser,
  } = useAppState();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [editingItem, setEditingItem] = useState<AppUser | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<SystemRole>("PIC");
  const [jabatan, setJabatan] = useState("");
  const [estateName, setEstateName] = useState("");
  const [assignedCompanyIds, setAssignedCompanyIds] = useState<string[]>([]);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase();
    const roleText = (u.systemRole || u.role || "").toLowerCase();
    const jabatanText = (u.jabatan || "").toLowerCase();
    const estateText = (u.estateName || "").toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      roleText.includes(q) ||
      jabatanText.includes(q) ||
      estateText.includes(q)
    );
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setName("");
    setEmail("");
    setRole("PIC");
    setJabatan("");
    setEstateName(locations[0]?.name || "");
    setAssignedCompanyIds([]);
    setAvatarUrl("");
    setDialogOpen(true);
  };

  const handleOpenEdit = (user: AppUser) => {
    setEditingItem(user);
    setName(user.name);
    setEmail(user.email);
    setAvatarUrl(user.avatarUrl || "");
    const r = (user.systemRole || user.role || "PIC").toUpperCase();
    const validRole: SystemRole = r.includes("ADMIN")
      ? "ADMIN"
      : r.includes("APPROVER")
      ? "APPROVER"
      : r.includes("VIEWER")
      ? "VIEWER"
      : "PIC";
    setRole(validRole);
    setJabatan(
      user.jabatan ||
        (typeof user.role === "string" &&
        !["ADMIN", "PIC", "APPROVER", "VIEWER"].includes(user.role.toUpperCase())
          ? user.role
          : "") ||
        ""
    );
    setEstateName(user.estateName || "");
    setAssignedCompanyIds(user.assignedCompanyIds || []);
    setDialogOpen(true);
  };

  const toggleCompanyAssignment = (companyId: string) => {
    setAssignedCompanyIds((prev) =>
      prev.includes(companyId) ? prev.filter((id) => id !== companyId) : [...prev, companyId]
    );
  };

  const handleToggleStatus = async (user: AppUser) => {
    if (activeUserId && user.id === activeUserId) {
      toast.error("Anda tidak dapat menonaktifkan akun yang sedang Anda gunakan.");
      return;
    }
    const newStatus = user.status === "Active" ? "Inactive" : "Active";
    setTogglingId(user.id);
    try {
      const ok = await updateMasterDataUser(user.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status pengguna ${user.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (activeUserId && deleteTarget.id === activeUserId) {
      toast.error("Anda tidak dapat menghapus akun yang sedang Anda gunakan.");
      return;
    }
    setIsDeleting(true);
    try {
      const ok = await deleteMasterDataUser(deleteTarget.id);
      if (ok) {
        toast.success(`Pengguna ${deleteTarget.name} berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !email.trim()) {
      toast.error("Nama dan email pengguna wajib diisi");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error("Format alamat email tidak valid");
      return;
    }
    if (editingItem && activeUserId && editingItem.id === activeUserId && role !== "ADMIN") {
      toast.error("Anda tidak dapat menurunkan peran akun ADMIN yang sedang digunakan.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataUser(editingItem.id, {
          name: name.trim(),
          email: email.trim(),
          role,
          systemRole: role,
          jabatan: jabatan.trim() || "-",
          estateName: estateName.trim(),
          assignedCompanyIds: role === "ADMIN" ? [] : assignedCompanyIds,
          avatarUrl: avatarUrl || undefined,
        });
        if (ok) {
          toast.success("Data pengguna berhasil diperbarui!");
          setDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataUser({
          name: name.trim(),
          email: email.trim(),
          role,
          systemRole: role,
          jabatan: jabatan.trim() || "-",
          estateName: estateName.trim(),
          assignedCompanyIds: role === "ADMIN" ? [] : assignedCompanyIds,
          status: "Active",
          avatarUrl: avatarUrl || undefined,
        });
        if (ok) {
          toast.success("Pengguna baru berhasil ditambahkan!");
          setDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const userColumns: CompactColumn<AppUser>[] = [
    {
      key: "name",
      header: "Nama Lengkap",
      width: "210px",
      accessor: (u) => (
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <Avatar className="w-7 h-7 border border-line text-[10px] shrink-0">
            {u.avatarUrl ? (
              <AvatarImage src={u.avatarUrl} alt={u.name} className="object-cover" />
            ) : null}
            <AvatarFallback className="bg-brand-subtle text-brand-subtle-text border border-brand-border font-semibold text-[10px]">
              {getInitials(u.name)}
            </AvatarFallback>
          </Avatar>
          <span className="font-semibold text-ink-primary">{u.name}</span>
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      width: "190px",
      accessor: (u) => (
        <span className="font-mono text-ink-secondary whitespace-nowrap text-[11px]">
          {u.email}
        </span>
      ),
    },
    {
      key: "role",
      header: "Peran (Role)",
      width: "110px",
      accessor: (u) => {
        const roleBadge = getRoleBadge(u.systemRole || u.role);
        return (
          <StatusPill
            status={roleBadge.label}
            tone={roleBadge.tone}
            label={roleBadge.label}
            size="sm"
            showDot={false}
            className="font-mono font-bold"
          />
        );
      },
    },
    {
      key: "jabatan",
      header: "Jabatan Kedinasan",
      width: "155px",
      accessor: (u) => (
        <span className="text-ink-primary whitespace-nowrap">{u.jabatan || "-"}</span>
      ),
    },
    {
      key: "estateName",
      header: "Penugasan Kebun",
      width: "145px",
      accessor: (u) => (
        <span className="text-ink-secondary whitespace-nowrap">{u.estateName || "-"}</span>
      ),
    },
    {
      key: "assignedCompanyIds",
      header: "Akses PT",
      width: "175px",
      accessor: (u) => {
        const roleUpper = (u.systemRole || u.role || "").toUpperCase();
        if (roleUpper === "ADMIN") {
          return (
            <StatusPill
              status="Semua PT"
              tone="success"
              label="Semua PT"
              size="sm"
              showDot={false}
            />
          );
        }
        const assignedIds = u.assignedCompanyIds || [];
        if (assignedIds.length === 0) {
          return (
            <StatusPill
              status="Belum Ditugaskan"
              tone="warning"
              label="Belum Ditugaskan"
              size="sm"
              showDot={false}
            />
          );
        }
        const matched = assignedIds.map((cid) => companies.find((c) => c.id === cid));
        const labels = matched.map((c, idx) => c?.code || c?.name || assignedIds[idx]);
        return (
          <div className="flex items-center gap-1 flex-wrap">
            {labels.slice(0, 2).map((lbl, idx) => (
              <span
                key={`${assignedIds[idx]}-${idx}`}
                className="inline-flex items-center rounded-sm border border-line bg-sidebar px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary"
              >
                {lbl}
              </span>
            ))}
            {labels.length > 2 && (
              <span className="text-[10px] font-mono tabular-nums text-ink-muted">
                +{labels.length - 2}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "95px",
      accessor: (u) => <StatusPill status={u.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "110px",
      accessor: (u) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(u.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "180px",
      accessor: (u) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEdit(u)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === u.id || (Boolean(activeUserId) && u.id === activeUserId)}
            onClick={() => handleToggleStatus(u)}
            className={`h-7 text-xs px-2 ${
              u.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {u.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus pengguna ${u.name}`}
            disabled={Boolean(activeUserId) && u.id === activeUserId}
            onClick={() => setDeleteTarget(u)}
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
            <Users2 className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            Daftar Pengguna &amp; Otoritas Peran (Users &amp; Roles)
          </h1>
          <p className="text-xs text-ink-secondary">
            Manajemen personil internal, otorisasi peran sistem (Admin, PIC, Approver, Viewer), dan penugasan kebun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
          >
            <Link href="/master-data/rbac">
              <Shield className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" /> Atur Matriks RBAC
            </Link>
          </Button>
          {canManageSystem && (
            <Button
              size="sm"
              onClick={handleOpenAdd}
              className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Pengguna Baru
            </Button>
          )}
        </div>
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat menambah, mengubah, atau menghapus data pengguna.
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <Input
            type="text"
            aria-label="Cari nama, email, role, atau jabatan pengguna"
            placeholder="Cari nama, email, role, atau jabatan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs"
          />
        </div>
        <span className="text-xs text-ink-muted font-mono tabular-nums">
          {filteredUsers.length} Pengguna Terdaftar
        </span>
      </div>

      {/* CompactTable */}
      <CompactTable
        columns={userColumns}
        data={filteredUsers}
        keyExtractor={(u) => u.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void refreshFromDatabase()}
        emptyState={{
          title: "Tidak ada pengguna yang cocok",
          description: search ? "Ubah kata kunci pencarian Anda." : "Tambahkan akun pengguna internal.",
          actionLabel: search ? "Reset Pencarian" : undefined,
          onAction: search ? () => setSearch("") : undefined,
        }}
      />

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingItem ? "Ubah Data Pengguna" : "Tambah Pengguna Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Atur hak akses otorisasi peran sistem (RBAC) dan data kedinasan pengguna.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-3 text-xs">
            <div className="flex items-center gap-3 p-2.5 rounded-lg border border-line bg-sidebar">
              <Avatar className="w-11 h-11 border-2 border-brand-border shrink-0">
                {avatarUrl ? (
                  <AvatarImage
                    src={avatarUrl}
                    alt={name || "Avatar"}
                    className="object-cover"
                  />
                ) : null}
                <AvatarFallback className="bg-brand text-ink-on-accent font-semibold text-sm">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 space-y-1">
                <span className="font-semibold text-ink-primary block text-xs">
                  Avatar Karakter DiceBear
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
                    onClick={() => setIsAvatarPickerOpen(true)}
                  >
                    <Camera className="w-3 h-3 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                    {avatarUrl ? "Ganti Avatar" : "Pilih Avatar"}
                  </Button>
                  {avatarUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px] text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg gap-1 px-2"
                      onClick={() => setAvatarUrl("")}
                    >
                      <X className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      Hapus
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Nama Lengkap &amp; Gelar <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Ir. Budi Santoso, M.M."
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Alamat Email Resmi <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.co.id"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
            {!editingItem && (
              <p className="text-[10px] text-ink-muted -mt-1">
                Akun baru menggunakan sandi bawaan sistem (default) untuk login perdana.
              </p>
            )}

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Peran Otoritas (Role) <span className="text-status-danger-text">*</span>
              </label>
              <Select value={role} onValueChange={(val: SystemRole) => setRole(val)}>
                <SelectTrigger className="w-full h-9 text-xs">
                  <SelectValue placeholder="Pilih Peran Sistem..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">
                    <span className="font-semibold text-brand-subtle-text">Admin</span>
                  </SelectItem>
                  <SelectItem value="PIC">
                    <span className="font-semibold text-status-success-text">PIC</span>
                  </SelectItem>
                  <SelectItem value="APPROVER">
                    <span className="font-semibold text-status-warning-text">Approver</span>
                  </SelectItem>
                  <SelectItem value="VIEWER">
                    <span className="font-semibold text-status-info-text">Viewer</span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-ink-muted">
                {role === "ADMIN"
                  ? "Administrator sistem (akses penuh seluruh modul dan master data)."
                  : role === "PIC"
                  ? "Person in Charge (kelola proyek, PR/PO, USPK/SPK, dan progress)."
                  : role === "APPROVER"
                  ? "Pejabat persetujuan AFCE (SAP) dan evaluasi teknis."
                  : "Pemantau read-only (monitoring dashboard dan dokumen tanpa hak ubah)."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Jabatan Kedinasan
                </label>
                <Input
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  placeholder="Contoh: Manager Estate"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Unit Kerja / Kebun
                </label>
                <Input
                  value={estateName}
                  onChange={(e) => setEstateName(e.target.value)}
                  placeholder="Nama kebun atau unit kerja"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-ink-primary block">
                  Akses PT / Perusahaan
                </label>
                {role !== "ADMIN" && companies.length > 0 && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAssignedCompanyIds(companies.map((c) => c.id))}
                      className="text-brand-subtle-text hover:underline cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <span className="text-line-strong">|</span>
                    <button
                      type="button"
                      onClick={() => setAssignedCompanyIds([])}
                      className="text-ink-muted hover:text-ink-primary hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                )}
              </div>

              {role === "ADMIN" ? (
                <div className="rounded-md border border-brand-border bg-brand-subtle px-3 py-2 text-[11px] text-brand-subtle-text">
                  Peran Administrator otomatis memiliki akses penuh ke seluruh PT / Perusahaan tanpa batasan.
                </div>
              ) : companies.length === 0 ? (
                <div className="rounded-md border border-line bg-sidebar px-3 py-2 text-[11px] text-ink-muted">
                  Belum ada data PT / Perusahaan di Master Data.
                </div>
              ) : (
                <div className="rounded-md border border-line bg-surface p-2 space-y-1 max-h-40 overflow-y-auto">
                  {companies.map((c) => {
                    const checked = assignedCompanyIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-surface-hover cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompanyAssignment(c.id)}
                          className="h-3.5 w-3.5 rounded-xs border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        />
                        <span className="font-mono text-[11px] font-semibold text-ink-primary">
                          {c.code}
                        </span>
                        <span className="text-xs text-ink-secondary truncate">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {role !== "ADMIN" && (
                <p className="text-[11px] text-ink-muted">
                  Pengguna hanya dapat melihat proyek dan dokumen milik PT yang dicentang ({assignedCompanyIds.length} PT dipilih). Jika kosong, akun tidak melihat proyek apa pun.
                </p>
              )}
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
              {isSubmitting ? "Menyimpan..." : "Simpan Pengguna"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base text-status-danger-text">Hapus Data Pengguna</DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus akun pengguna{" "}
              <strong className="text-ink-primary">{deleteTarget?.name}</strong> ({deleteTarget?.email}) dari database?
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
              {isDeleting ? "Menghapus..." : "Hapus Pengguna"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Pemilih Avatar DiceBear */}
      <AvatarPickerDialog
        open={isAvatarPickerOpen}
        onOpenChange={setIsAvatarPickerOpen}
        currentAvatarUrl={avatarUrl}
        onSelectAvatar={(newUrl) => setAvatarUrl(newUrl)}
        userFullName={name}
      />
    </div>
  );
}
