"use client";

import React, { Suspense, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  Loader2,
  Minus,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Users2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import {
  MasterDataPageHeader,
  MasterDataToolbar,
} from "@/components/master-data";
import { useAppState } from "@/context/app-state-context";
import {
  matchesStatusFilter,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn } from "@/lib/utils";
import type { AppUser, SystemRole } from "@/types";

interface PermissionRow {
  module: string;
  action: string;
  description: string;
  admin: boolean;
  pic: boolean;
  approver: boolean;
  viewer: boolean;
}

const PERMISSION_MATRIX: { category: string; permissions: PermissionRow[] }[] = [
  {
    category: "1. Manajemen Proyek & Jadwal",
    permissions: [
      {
        module: "Proyek",
        action: "Buat Proyek Baru",
        description:
          "Inisiasi proyek teknik baru, kode proyek, klasifikasi, dan penugasan kebun.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Ubah Informasi & Target Proyek",
        description:
          "Memperbarui data teknis, target volume fisik, dan tanggal perencanaan proyek.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Jadwal",
        action: "Revisi Jadwal & Kurva S",
        description:
          "Mencatat revisi baseline timeline dan deviasi durasi pelaksanaan pekerjaan.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Hapus Sementara (Soft Delete) & Pulihkan Proyek",
        description:
          "Memindahkan proyek ke Recycle Bin dan memulihkan proyek dari arsip terhapus.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Hapus Permanen Proyek & Kosongkan Recycle Bin",
        description:
          "Menghapus proyek beserta seluruh turunannya secara permanen dari basis data.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
    ],
  },
  {
    category: "2. Dokumen & Persetujuan AFCE",
    permissions: [
      {
        module: "AFCE",
        action: "Input & Catat Dokumen AFCE",
        description:
          "Pencatatan nomor otorisasi belanja modal dan pagu anggaran resmi proyek.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "AFCE",
        action: "Catat Realisasi Approval AFCE Berjenjang (SAP)",
        description:
          "Mencatat persetujuan, permintaan revisi, atau penolakan resmi per level berdasarkan data SAP.",
        admin: true,
        pic: true,
        approver: true,
        viewer: false,
      },
    ],
  },
  {
    category: "3. Jalur Pengadaan Barang (PR & PO)",
    permissions: [
      {
        module: "Pengadaan Barang",
        action: "Catat Nomor PR SAP",
        description:
          "Mencatat rilis Purchase Requisition material sesuai standar SAP.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Catat Evaluasi Rekanan / Vendor",
        description:
          "Mencatat perbandingan penawaran harga dan rekomendasi supplier.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Terbitkan & Catat PO SAP",
        description:
          "Pencatatan nomor Purchase Order dan konfirmasi jadwal kirim rekanan.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Catat BAST & Good Receipt (GR)",
        description:
          "Mencatat serah terima barang fisik di kebun dan verifikasi kuantitas.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
    ],
  },
  {
    category: "4. Jalur Pengadaan Jasa (USPK & SPK)",
    permissions: [
      {
        module: "Kontrak Jasa",
        action: "Catat Usulan SPK (USPK)",
        description:
          "Menyusun draft ruang lingkup pekerjaan borongan teknik dan target volume.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Kontrak Jasa",
        action: "Catat Evaluasi Teknis Vendor",
        description:
          "Mencatat evaluasi kesiapan alat berat, tenaga kerja, dan metode kerja.",
        admin: true,
        pic: true,
        approver: true,
        viewer: false,
      },
      {
        module: "Kontrak Jasa",
        action: "Penerbitan Kontrak SPK Rekanan",
        description:
          "Mencatat nomor SPK legalitas, nilai kontrak, dan periode pelaksanaan.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
    ],
  },
  {
    category: "5. Pelaksanaan Fisik & Monitoring Lapangan",
    permissions: [
      {
        module: "Progress",
        action: "Input Laporan Progress Harian & Mingguan",
        description:
          "Mencatat realisasi volume fisik lapangan, persentase kemajuan, dan kendala cuaca.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Dokumentasi",
        action: "Unggah Foto Dokumentasi Lapangan & Berkas Proyek",
        description:
          "Menyimpan foto fisik milestone, lampiran transaksi, dan dokumen pendukung proyek.",
        admin: true,
        pic: true,
        approver: true,
        viewer: false,
      },
      {
        module: "Kolaborasi",
        action: "Beri Komentar & Mention Pengguna",
        description:
          "Berpartisipasi dalam diskusi teknis proyek dan koordinasi internal.",
        admin: true,
        pic: true,
        approver: true,
        viewer: true,
      },
      {
        module: "Pemantauan",
        action: "Lihat Dashboard, Kurva S, & Unduh Laporan",
        description:
          "Akses monitoring visual, grafik performa, dan ekspor data laporan.",
        admin: true,
        pic: true,
        approver: true,
        viewer: true,
      },
    ],
  },
  {
    category: "6. Master Data & Tata Kelola Sistem",
    permissions: [
      {
        module: "Master Data",
        action: "Kelola Struktur Organisasi Kebun (Estate/Blok)",
        description:
          "Menambah dan mengubah data wilayah, PT, kebun, dan blok HGU kebun.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Master Data",
        action: "Kelola Katalog Material & Supplier",
        description:
          "Mengelola database material SAP dan direktori rekanan vendor.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Master Data",
        action: "Konfigurasi Matriks Approval AFCE",
        description:
          "Mengatur aturan tier nilai anggaran dan batasan wewenang WM hingga Chairman.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "RBAC & User",
        action: "Kelola Akun Pengguna & Hak Akses (RBAC)",
        description:
          "Menetapkan peran Admin, PIC, Approver, Viewer, dan mengelola akses PT.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Audit & Transparansi",
        action: "Lihat Riwayat Audit Log Sistem",
        description:
          "Memantau rekam jejak transaksi immutable seluruh personil dan diff JSON (khusus Admin).",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Pemeliharaan Sistem",
        action: "Sinkronisasi Master Data & Reset Basis Data",
        description:
          "Menjalankan pembersihan data demo, reset produksi, dan reset onboarding seluruh pengguna.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
    ],
  },
];

const ROLES_INFO: {
  role: SystemRole;
  key: "admin" | "pic" | "approver" | "viewer";
  title: string;
  badgeClass: string;
  activeCardClass: string;
  desc: string;
}[] = [
  {
    role: "ADMIN",
    key: "admin",
    title: "Administrator WM-Toolkit",
    badgeClass: "bg-brand-subtle text-brand-subtle-text border-brand-border",
    activeCardClass: "border-brand bg-brand-subtle/40",
    desc: "Akses penuh seluruh PT, konfigurasi master data kebun, matriks approval, RBAC, dan rekam audit log sistem.",
  },
  {
    role: "PIC",
    key: "pic",
    title: "Person in Charge (Pengelola Proyek)",
    badgeClass: "bg-status-success-bg text-status-success-text border-status-success-border",
    activeCardClass: "border-status-success-dot bg-status-success-bg/40",
    desc: "Menginisiasi dan mengelola proyek miliknya (PR/PO, USPK/SPK, progres) dalam PT yang ditugaskan Admin.",
  },
  {
    role: "APPROVER",
    key: "approver",
    title: "Pejabat Persetujuan (Approver AFCE)",
    badgeClass: "bg-status-warning-bg text-status-warning-text border-status-warning-border",
    activeCardClass: "border-status-warning-dot bg-status-warning-bg/40",
    desc: "Otoritas verifikasi dan pencatatan persetujuan AFCE berdasarkan data SAP serta evaluasi teknis rekanan.",
  },
  {
    role: "VIEWER",
    key: "viewer",
    title: "Pemantau & Diskusi (Read + Komentar)",
    badgeClass: "bg-status-info-bg text-status-info-text border-status-info-border",
    activeCardClass: "border-status-info-dot bg-status-info-bg/40",
    desc: "Memantau dashboard, kurva S, jadwal Gantt, dan laporan pada PT yang ditugaskan serta mengirim komentar.",
  },
];

interface FlatPermissionRow extends PermissionRow {
  id: string;
  category: string;
}

const FLAT_PERMISSION_ROWS: FlatPermissionRow[] = PERMISSION_MATRIX.flatMap(
  (group, groupIdx) =>
    group.permissions.map((perm, permIdx) => ({
      ...perm,
      id: `${groupIdx}-${permIdx}`,
      category: group.category,
    }))
);

type RbacTabKey = "matrix" | "assignment";

function resolveRbacTab(param: string | null): RbacTabKey {
  return param === "assignment" ? "assignment" : "matrix";
}

function resolveUserRole(roleStr?: string): SystemRole {
  const normalized = (roleStr || "").toUpperCase();
  if (normalized.includes("ADMIN")) return "ADMIN";
  if (normalized.includes("APPROVER")) return "APPROVER";
  if (normalized.includes("VIEWER")) return "VIEWER";
  return "PIC";
}

function getInitials(name?: string) {
  if (!name) return "U";
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function MasterDataRbacContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams?.get("tab") ?? null;

  const {
    users,
    companies,
    activeUserId,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    updateMasterDataUser,
  } = useAppState();

  const matrixSearchId = useId();

  const [activeTab, setActiveTab] = useState<RbacTabKey>(() =>
    resolveRbacTab(rawTab)
  );
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<SystemRole | "ALL">(
    "ALL"
  );

  // Filter tab Matriks
  const [matrixSearch, setMatrixSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [onlyAllowedForRole, setOnlyAllowedForRole] = useState(false);

  // Filter tab Assignment
  const [searchUser, setSearchUser] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(resolveRbacTab(rawTab));
  }, [rawTab]);

  const handleTabChange = (val: string) => {
    const nextTab = resolveRbacTab(val);
    setActiveTab(nextTab);
    router.replace(`/master-data/rbac?tab=${nextTab}`, { scroll: false });
  };

  const toggleRoleCard = (role: SystemRole) => {
    setSelectedRoleFilter((prev) => {
      const next = prev === role ? "ALL" : role;
      if (next === "ALL") {
        setOnlyAllowedForRole(false);
      }
      return next;
    });
  };

  const activeUsersCount = useMemo(
    () => users.filter((u) => u.status === "Active").length,
    [users]
  );

  const filteredPermissions = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return FLAT_PERMISSION_ROWS.filter((row) => {
      if (categoryFilter !== "ALL" && row.category !== categoryFilter) {
        return false;
      }
      if (onlyAllowedForRole && selectedRoleFilter !== "ALL") {
        const key = selectedRoleFilter.toLowerCase() as
          | "admin"
          | "pic"
          | "approver"
          | "viewer";
        if (!row[key]) return false;
      }
      if (!q) return true;
      return (
        row.action.toLowerCase().includes(q) ||
        row.module.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
      );
    });
  }, [matrixSearch, categoryFilter, onlyAllowedForRole, selectedRoleFilter]);

  const hasMatrixFilters =
    matrixSearch.trim().length > 0 ||
    categoryFilter !== "ALL" ||
    onlyAllowedForRole ||
    selectedRoleFilter !== "ALL";

  const resetMatrixFilters = () => {
    setMatrixSearch("");
    setCategoryFilter("ALL");
    setOnlyAllowedForRole(false);
    setSelectedRoleFilter("ALL");
  };

  const userStatusCounts = useMemo(() => {
    const active = users.filter((u) => u.status === "Active").length;
    return {
      all: users.length,
      active,
      inactive: users.length - active,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchUser.trim().toLowerCase();
    return users.filter((u) => {
      if (!matchesStatusFilter(u.status, statusFilter)) return false;
      const role = resolveUserRole(u.systemRole || u.role);
      if (selectedRoleFilter !== "ALL" && role !== selectedRoleFilter) {
        return false;
      }
      if (!q) return true;
      const roleText = (u.systemRole || u.role || "").toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleText.includes(q) ||
        (u.jabatan || "").toLowerCase().includes(q) ||
        (u.estateName || "").toLowerCase().includes(q)
      );
    });
  }, [users, searchUser, statusFilter, selectedRoleFilter]);

  const hasUserFilters =
    searchUser.trim().length > 0 ||
    statusFilter !== "ALL" ||
    selectedRoleFilter !== "ALL";

  const handleRoleChange = async (user: AppUser, newRole: SystemRole) => {
    if (activeUserId && user.id === activeUserId && newRole !== "ADMIN") {
      toast.error(
        "Anda tidak dapat menurunkan peran akun ADMIN yang sedang Anda gunakan sendiri."
      );
      return;
    }
    setUpdatingUserId(user.id);
    try {
      const ok = await updateMasterDataUser(user.id, {
        role: newRole,
        systemRole: newRole,
      });
      if (ok) {
        toast.success(`Peran ${user.name} berhasil diubah menjadi ${newRole}`);
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const renderPermissionCell = (
    allowed: boolean,
    isViewerReadOnly = false
  ) => {
    if (!allowed) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 text-ink-muted">
          <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Tidak diizinkan</span>
        </span>
      );
    }
    if (isViewerReadOnly) {
      return (
        <span
          className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-info-bg text-status-info-text border border-status-info-border"
          title="Hanya Baca & Komentar"
        >
          <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
          <span className="sr-only">Diizinkan terbatas</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
        <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
        <span className="sr-only">Diizinkan</span>
      </span>
    );
  };

  const permissionColumns: CompactColumn<FlatPermissionRow>[] = [
    {
      key: "action",
      header: "Modul & Aksi Operasional",
      width: "290px",
      accessor: (p) => (
        <div className="py-1">
          <div className="flex items-center gap-1.5 text-[10px] text-ink-muted font-medium">
            <span>{p.category}</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono text-brand-subtle-text">{p.module}</span>
          </div>
          <div className="font-semibold text-xs text-ink-primary">{p.action}</div>
        </div>
      ),
    },
    {
      key: "description",
      header: "Deskripsi Kebijakan Wewenang",
      accessor: (p) => (
        <span className="text-[11px] text-ink-secondary leading-relaxed">
          {p.description}
        </span>
      ),
    },
    {
      key: "admin",
      header: "ADMIN",
      align: "center",
      width: "90px",
      headerClassName:
        selectedRoleFilter === "ADMIN" ? "bg-brand-subtle text-brand-subtle-text" : undefined,
      cellClassName: selectedRoleFilter === "ADMIN" ? "bg-brand-subtle/40" : undefined,
      accessor: (p) => renderPermissionCell(p.admin),
    },
    {
      key: "pic",
      header: "PIC",
      align: "center",
      width: "90px",
      headerClassName:
        selectedRoleFilter === "PIC" ? "bg-brand-subtle text-brand-subtle-text" : undefined,
      cellClassName: selectedRoleFilter === "PIC" ? "bg-brand-subtle/40" : undefined,
      accessor: (p) => renderPermissionCell(p.pic),
    },
    {
      key: "approver",
      header: "APPROVER",
      align: "center",
      width: "95px",
      headerClassName:
        selectedRoleFilter === "APPROVER"
          ? "bg-brand-subtle text-brand-subtle-text"
          : undefined,
      cellClassName: selectedRoleFilter === "APPROVER" ? "bg-brand-subtle/40" : undefined,
      accessor: (p) => renderPermissionCell(p.approver),
    },
    {
      key: "viewer",
      header: "VIEWER",
      align: "center",
      width: "90px",
      headerClassName:
        selectedRoleFilter === "VIEWER" ? "bg-brand-subtle text-brand-subtle-text" : undefined,
      cellClassName: selectedRoleFilter === "VIEWER" ? "bg-brand-subtle/40" : undefined,
      accessor: (p) => renderPermissionCell(p.viewer, true),
    },
  ];

  const userRoleColumns: CompactColumn<AppUser>[] = [
    {
      key: "name",
      header: "Nama Lengkap & Email",
      width: "245px",
      accessor: (u) => {
        const isSelf = Boolean(activeUserId) && u.id === activeUserId;
        return (
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <Avatar className="w-7 h-7 border border-line text-[10px] shrink-0">
              {u.avatarUrl ? (
                <AvatarImage src={u.avatarUrl} alt={u.name} className="object-cover" />
              ) : null}
              <AvatarFallback className="bg-brand-subtle text-brand-subtle-text border border-brand-border font-semibold text-[10px]">
                {getInitials(u.name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-xs text-ink-primary">{u.name}</span>
                {isSelf && (
                  <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-semibold bg-brand-subtle text-brand-subtle-text border border-brand-border">
                    Akun Anda
                  </span>
                )}
              </div>
              <div className="font-mono text-ink-muted text-[11px] font-normal">
                {u.email}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "jabatan",
      header: "Jabatan & Kebun",
      width: "185px",
      accessor: (u) => (
        <div className="whitespace-nowrap">
          <div className="text-ink-primary text-xs">{u.jabatan || "-"}</div>
          <div className="text-[11px] text-ink-muted">{u.estateName || "-"}</div>
        </div>
      ),
    },
    {
      key: "companyAccess",
      header: "Cakupan PT",
      width: "140px",
      accessor: (u) => {
        const currentRole = resolveUserRole(u.systemRole || u.role);
        if (currentRole === "ADMIN") {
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
        const count = (u.assignedCompanyIds ?? []).length;
        if (count === 0) {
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
        const firstCode =
          companies.find((c) => c.id === u.assignedCompanyIds?.[0])?.code ||
          `${count} PT`;
        return (
          <span className="font-mono tabular-nums text-xs text-ink-secondary whitespace-nowrap">
            {count === 1 ? firstCode : `${count} PT ditugaskan`}
          </span>
        );
      },
    },
    {
      key: "role",
      header: "Peran Sistem (Role)",
      width: "195px",
      accessor: (u) => {
        const currentRole = resolveUserRole(u.systemRole || u.role);
        const isUpdating = updatingUserId === u.id;
        const isSelf = Boolean(activeUserId) && u.id === activeUserId;
        return (
          <div className="flex items-center gap-2">
            <Select
              value={currentRole}
              onValueChange={(val: SystemRole) => void handleRoleChange(u, val)}
              disabled={!canManageSystem || isUpdating || isSelf}
            >
              <SelectTrigger
                aria-label={`Peran sistem untuk ${u.name}`}
                title={isSelf ? "Peran akun sendiri tidak dapat diubah dari sini" : undefined}
                className="h-9 sm:h-7 w-[150px] text-xs font-mono"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN">
                  <span className="font-semibold font-mono text-brand-subtle-text">ADMIN</span>
                </SelectItem>
                <SelectItem value="PIC">
                  <span className="font-semibold font-mono text-status-success-text">PIC</span>
                </SelectItem>
                <SelectItem value="APPROVER">
                  <span className="font-semibold font-mono text-status-warning-text">APPROVER</span>
                </SelectItem>
                <SelectItem value="VIEWER">
                  <span className="font-semibold font-mono text-status-info-text">VIEWER</span>
                </SelectItem>
              </SelectContent>
            </Select>
            {isUpdating && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" strokeWidth={1.75} aria-hidden="true" />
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
  ];

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Manajemen Hak Akses & Otoritas Peran (RBAC)"
        description="Konfigurasi matriks wewenang berbasis peran (Admin, PIC, Approver, Viewer) dan penetapan peran pengguna cepat."
        icon={Shield}
        canManageSystem={canManageSystem}
        readOnlyMessage="Mode baca saja: hanya peran Admin yang dapat mengubah penetapan peran RBAC."
        actions={
          <Button
            asChild
            size="sm"
            variant="outline"
            className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
          >
            <Link href="/master-data/users">
              <Users2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Kelola Data Pengguna</span>
            </Link>
          </Button>
        }
        summaryItems={[
          {
            label: "Peran Baku Sistem",
            value: 4,
            hint: "ADMIN, PIC, APPROVER, VIEWER",
          },
          {
            label: "Izin Operasional",
            value: FLAT_PERMISSION_ROWS.length,
            hint: `${PERMISSION_MATRIX.length} kategori modul`,
          },
          {
            label: "Akun Aktif Terpetakan",
            value: `${activeUsersCount}/${users.length}`,
            tone: activeUsersCount > 0 ? "success" : "warning",
            hint: "Terdaftar pada sistem",
          },
          {
            label: "Fokus Peran Aktif",
            value: selectedRoleFilter === "ALL" ? "Semua Peran" : selectedRoleFilter,
            hint:
              selectedRoleFilter === "ALL"
                ? "Klik kartu peran untuk menyaring"
                : "Klik ulang kartu untuk reset",
          },
        ]}
      />

      {/* 4 Kartu Peran Interaktif */}
      <section aria-label="Ringkasan dan filter peran RBAC">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLES_INFO.map((r) => {
            const usersWithRole = users.filter(
              (u) =>
                resolveUserRole(u.systemRole || u.role) === r.role &&
                u.status === "Active"
            );
            const allowedPermsCount = FLAT_PERMISSION_ROWS.filter(
              (perm) => perm[r.key]
            ).length;
            const isSelected = selectedRoleFilter === r.role;

            return (
              <button
                key={r.role}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleRoleCard(r.role)}
                className={cn(
                  "rounded-lg border p-3.5 space-y-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  isSelected
                    ? r.activeCardClass
                    : "border-line bg-surface hover:bg-surface-hover"
                )}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] font-mono font-bold px-2 py-0.5 border",
                      r.badgeClass
                    )}
                  >
                    {r.role}
                  </Badge>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-ink-primary">
                    {allowedPermsCount}/{FLAT_PERMISSION_ROWS.length} izin
                  </span>
                </div>
                <h2 className="text-xs font-bold text-ink-primary">{r.title}</h2>
                <p className="text-[11px] text-ink-secondary leading-relaxed">
                  {r.desc}
                </p>
                <div className="pt-2 border-t border-line-subtle w-full">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-medium text-ink-muted">
                      Personil Aktif:
                    </span>
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-ink-primary">
                      {usersWithRole.length} akun
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {usersWithRole.length === 0 ? (
                      <span className="text-[10px] text-ink-muted italic">
                        Belum ada personil
                      </span>
                    ) : (
                      usersWithRole.slice(0, 3).map((u) => (
                        <span
                          key={u.id}
                          className="text-[10px] bg-sidebar text-ink-primary px-1.5 py-0.5 rounded border border-line text-ellipsis overflow-hidden max-w-[115px] whitespace-nowrap"
                          title={`${u.name} (${u.email})`}
                        >
                          {u.name.split(",")[0]}
                        </span>
                      ))
                    )}
                    {usersWithRole.length > 3 && (
                      <span className="text-[10px] text-ink-muted self-center tabular-nums">
                        +{usersWithRole.length - 3} lainnya
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <div className="border-b border-line-subtle bg-surface rounded-t-lg px-2">
          <TabsList variant="view-switcher" className="h-11 w-full justify-start overflow-x-auto">
            <TabsTrigger value="matrix" className="min-h-[44px] sm:min-h-0 text-xs gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Matriks Hak Akses Modul</span>
            </TabsTrigger>
            <TabsTrigger value="assignment" className="min-h-[44px] sm:min-h-0 text-xs gap-1.5">
              <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Penetapan Peran Pengguna Cepat</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {users.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Matriks Hak Akses */}
        <TabsContent value="matrix" className="space-y-3 mt-0">
          <div className="rounded-lg border border-line bg-surface p-3 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative w-full sm:w-72">
                  <label htmlFor={matrixSearchId} className="sr-only">
                    Cari aksi atau modul izin RBAC
                  </label>
                  <Search
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted pointer-events-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    id={matrixSearchId}
                    type="text"
                    placeholder="Cari modul, aksi, atau kebijakan..."
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    className="pl-9 pr-10 h-11 sm:h-8 text-xs"
                  />
                  {matrixSearch && (
                    <button
                      type="button"
                      onClick={() => setMatrixSearch("")}
                      aria-label="Hapus pencarian matriks"
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 h-10 w-10 sm:h-7 sm:w-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink-primary hover:bg-surface-hover cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger
                    aria-label="Filter kategori modul RBAC"
                    className="h-11 sm:h-8 w-full sm:w-[235px] text-xs"
                  >
                    <SelectValue placeholder="Semua Kategori Modul" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Kategori Modul</SelectItem>
                    {PERMISSION_MATRIX.map((group) => (
                      <SelectItem key={group.category} value={group.category}>
                        {group.category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedRoleFilter !== "ALL" && (
                  <button
                    type="button"
                    aria-pressed={onlyAllowedForRole}
                    onClick={() => setOnlyAllowedForRole((prev) => !prev)}
                    className={cn(
                      "min-h-[44px] sm:min-h-[32px] px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      onlyAllowedForRole
                        ? "border-brand-border bg-brand-subtle text-brand-subtle-text font-semibold"
                        : "border-line bg-sidebar text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    Hanya izin {selectedRoleFilter}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 text-xs">
                <span className="inline-flex items-center gap-1 text-status-success-text font-medium">
                  <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Diizinkan</span>
                </span>
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tidak</span>
                </span>
                <span className="font-mono tabular-nums text-ink-muted">
                  {filteredPermissions.length}/{FLAT_PERMISSION_ROWS.length} baris
                </span>
                {hasMatrixFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetMatrixFilters}
                    className="h-8 sm:h-7 px-2 text-xs gap-1"
                  >
                    <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>Reset</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          <CompactTable
            columns={permissionColumns}
            data={filteredPermissions}
            keyExtractor={(row) => row.id}
            density={tableDensity}
            stickyHeader
            emptyState={{
              title: "Tidak ada baris izin yang cocok",
              description: "Ubah kata kunci pencarian atau reset filter kategori/peran.",
              actionLabel: hasMatrixFilters ? "Reset Filter" : undefined,
              onAction: hasMatrixFilters ? resetMatrixFilters : undefined,
            }}
          />
        </TabsContent>

        {/* Tab 2: Penetapan Peran Cepat */}
        <TabsContent value="assignment" className="space-y-3 mt-0">
          <MasterDataToolbar
            search={searchUser}
            onSearchChange={setSearchUser}
            searchPlaceholder="Cari personil, email, jabatan, atau kebun..."
            searchAriaLabel="Cari personil, email, atau kebun"
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            statusCounts={userStatusCounts}
            resultLabel={`${filteredUsers.length} dari ${users.length} Pengguna`}
            hasActiveFilters={hasUserFilters}
            onResetFilters={() => {
              setSearchUser("");
              setStatusFilter("ALL");
              setSelectedRoleFilter("ALL");
            }}
            filters={
              <Select
                value={selectedRoleFilter}
                onValueChange={(v) => setSelectedRoleFilter(v as SystemRole | "ALL")}
              >
                <SelectTrigger
                  aria-label="Filter peran cepat"
                  className="h-11 sm:h-8 w-full sm:w-[145px] text-xs"
                >
                  <SelectValue placeholder="Semua Peran" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Peran</SelectItem>
                  <SelectItem value="ADMIN">ADMIN</SelectItem>
                  <SelectItem value="PIC">PIC</SelectItem>
                  <SelectItem value="APPROVER">APPROVER</SelectItem>
                  <SelectItem value="VIEWER">VIEWER</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <CompactTable
            columns={userRoleColumns}
            data={filteredUsers}
            keyExtractor={(u) => u.id}
            density={tableDensity}
            isLoading={isLoading}
            error={loadError}
            onRetry={() => void refreshFromDatabase()}
            emptyState={{
              title: "Tidak ada pengguna yang cocok",
              description: hasUserFilters
                ? "Ubah kata kunci pencarian atau reset filter peran/status."
                : "Belum ada pengguna terdaftar.",
              actionLabel: hasUserFilters ? "Reset Filter" : undefined,
              onAction: hasUserFilters
                ? () => {
                    setSearchUser("");
                    setStatusFilter("ALL");
                    setSelectedRoleFilter("ALL");
                  }
                : undefined,
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function MasterDataRbacPage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Memuat matriks RBAC" className="space-y-4">
          <span className="sr-only">Memuat matriks hak akses RBAC...</span>
          <div className="h-8 w-72 rounded bg-surface-active animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-36 rounded-lg border border-line bg-surface animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-lg border border-line bg-surface animate-pulse" />
        </div>
      }
    >
      <MasterDataRbacContent />
    </Suspense>
  );
}
