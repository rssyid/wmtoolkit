"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Shield,
  ShieldCheck,
  Users2,
  Check,
  Minus,
  ChevronLeft,
  Search,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import { toast } from "sonner";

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
        description: "Inisiasi proyek teknik baru, kode proyek, klasifikasi, dan penugasan kebun.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Ubah Informasi & Target Proyek",
        description: "Memperbarui data teknis, target volume fisik, dan tanggal perencanaan proyek.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Jadwal",
        action: "Revisi Jadwal & Kurva S",
        description: "Mencatat revisi baseline timeline dan deviasi durasi pelaksanaan pekerjaan.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Hapus Sementara (Soft Delete) & Pulihkan Proyek",
        description: "Memindahkan proyek ke Recycle Bin dan memulihkan proyek dari arsip terhapus.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Proyek",
        action: "Hapus Permanen Proyek & Kosongkan Recycle Bin",
        description: "Menghapus proyek beserta seluruh turunannya secara permanen dari basis data.",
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
        description: "Pencatatan nomor otorisasi belanja modal dan pagu anggaran resmi proyek.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "AFCE",
        action: "Catat Realisasi Approval AFCE Berjenjang (SAP)",
        description: "Mencatat persetujuan, permintaan revisi, atau penolakan resmi per level berdasarkan data SAP.",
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
        description: "Mencatat rilis Purchase Requisition material sesuai standar SAP.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Catat Evaluasi Rekanan / Vendor",
        description: "Mencatat perbandingan penawaran harga dan rekomendasi supplier.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Terbitkan & Catat PO SAP",
        description: "Pencatatan nomor Purchase Order dan konfirmasi jadwal kirim rekanan.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Pengadaan Barang",
        action: "Catat BAST & Good Receipt (GR)",
        description: "Mencatat serah terima barang fisik di kebun dan verifikasi kuantitas.",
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
        description: "Menyusun draft ruang lingkup pekerjaan borongan teknik dan target volume.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Kontrak Jasa",
        action: "Catat Evaluasi Teknis Vendor",
        description: "Mencatat evaluasi kesiapan alat berat, tenaga kerja, dan metode kerja.",
        admin: true,
        pic: true,
        approver: true,
        viewer: false,
      },
      {
        module: "Kontrak Jasa",
        action: "Penerbitan Kontrak SPK Rekanan",
        description: "Mencatat nomor SPK legalitas, nilai kontrak, dan periode pelaksanaan.",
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
        description: "Mencatat realisasi volume fisik lapangan, persentase kemajuan, dan kendala cuaca.",
        admin: true,
        pic: true,
        approver: false,
        viewer: false,
      },
      {
        module: "Dokumentasi",
        action: "Unggah Foto Dokumentasi Lapangan & Berkas Proyek",
        description: "Menyimpan foto fisik milestone, lampiran transaksi, dan dokumen pendukung ke Google Drive.",
        admin: true,
        pic: true,
        approver: true,
        viewer: false,
      },
      {
        module: "Kolaborasi",
        action: "Beri Komentar & Mention Pengguna",
        description: "Berpartisipasi dalam diskusi teknis proyek dan koordinasi internal.",
        admin: true,
        pic: true,
        approver: true,
        viewer: true,
      },
      {
        module: "Pemantauan",
        action: "Lihat Dashboard, Kurva S, & Unduh Laporan",
        description: "Akses monitoring visual, grafik performa, dan ekspor data laporan.",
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
        description: "Menambah dan mengubah data wilayah, PT, kebun, dan blok HGU kebun.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Master Data",
        action: "Kelola Katalog Material & Supplier",
        description: "Mengelola database material SAP dan direktori rekanan vendor.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Master Data",
        action: "Konfigurasi Matriks Approval AFCE",
        description: "Mengatur aturan tier nilai anggaran dan batasan wewenang WM, EM, GEM, RH, PH, MCA, CFO, COO, Chairman.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "RBAC & User",
        action: "Kelola Akun Pengguna & Hak Akses (RBAC)",
        description: "Menetapkan peran Admin, PIC, Approver, Viewer, dan mengelola keamanan.",
        admin: true,
        pic: false,
        approver: false,
        viewer: false,
      },
      {
        module: "Audit & Transparansi",
        action: "Lihat Riwayat Audit Log Proyek & Sistem",
        description: "Memantau rekam jejak transaksi immutable seluruh personil secara transparan (read-only).",
        admin: true,
        pic: true,
        approver: true,
        viewer: true,
      },
      {
        module: "Pemeliharaan Sistem",
        action: "Sinkronisasi Master Data & Reset Basis Data",
        description: "Menjalankan pembersihan data demo, reset produksi, dan reset onboarding seluruh pengguna.",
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
  title: string;
  badgeClass: string;
  borderClass: string;
  desc: string;
}[] = [
  {
    role: "ADMIN",
    title: "Administrator WM-Toolkit",
    badgeClass: "bg-brand-subtle text-brand-subtle-text border-brand-border",
    borderClass: "border-brand-border",
    desc: "Akses penuh tanpa batasan ke seluruh modul proyek, konfigurasi master data kebun, matriks approval, pengaturan hak akses RBAC, dan rekam audit log sistem.",
  },
  {
    role: "PIC",
    title: "Person in Charge (Pengelola Proyek)",
    badgeClass: "bg-status-success-bg text-status-success-text border-status-success-border",
    borderClass: "border-status-success-border",
    desc: "Bertanggung jawab atas inisiasi proyek kebun, pencatatan rilis PR, evaluasi vendor, penerbitan PO, pengajuan USPK/SPK, dan update berkala progress fisik lapangan.",
  },
  {
    role: "APPROVER",
    title: "Pejabat Persetujuan (Approver AFCE)",
    badgeClass: "bg-status-warning-bg text-status-warning-text border-status-warning-border",
    borderClass: "border-status-warning-border",
    desc: "Otoritas verifikasi dan pencatatan persetujuan dokumen AFCE berdasarkan data resmi SAP, meninjau evaluasi teknis rekanan, dan memantau status proyek.",
  },
  {
    role: "VIEWER",
    title: "Pemantau Sistem (Read-Only)",
    badgeClass: "bg-status-info-bg text-status-info-text border-status-info-border",
    borderClass: "border-status-info-border",
    desc: "Akses read-only untuk memantau performa dashboard eksekutif, kurva S, jadwal Gantt, dan dokumen teknis tanpa memiliki hak menambah, mengubah, atau menghapus data.",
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

export default function MasterDataRbacPage() {
  const {
    users,
    activeUserId,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    updateMasterDataUser,
  } = useAppState();

  const [searchUser, setSearchUser] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const filteredUsers = users.filter((u) => {
    const q = searchUser.toLowerCase();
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

  const handleRoleChange = async (user: AppUser, newRole: SystemRole) => {
    if (activeUserId && user.id === activeUserId && newRole !== "ADMIN") {
      toast.error("Anda tidak dapat menurunkan peran akun ADMIN yang sedang Anda gunakan sendiri.");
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

  const getRoleCount = (role: SystemRole) => {
    return users.filter((u) => {
      const r = (u.systemRole || u.role || "").toUpperCase();
      return r === role && u.status === "Active";
    }).length;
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
      accessor: (p) =>
        p.admin ? (
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
            <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">Diizinkan</span>
          </span>
        ) : (
          <span className="inline-flex items-center justify-center w-6 h-6 text-ink-muted">
            <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Tidak diizinkan</span>
          </span>
        ),
    },
    {
      key: "pic",
      header: "PIC",
      align: "center",
      width: "90px",
      accessor: (p) =>
        p.pic ? (
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
            <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">Diizinkan</span>
          </span>
        ) : (
          <span className="inline-flex items-center justify-center w-6 h-6 text-ink-muted">
            <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Tidak diizinkan</span>
          </span>
        ),
    },
    {
      key: "approver",
      header: "APPROVER",
      align: "center",
      width: "95px",
      accessor: (p) =>
        p.approver ? (
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
            <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">Diizinkan</span>
          </span>
        ) : (
          <span className="inline-flex items-center justify-center w-6 h-6 text-ink-muted">
            <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Tidak diizinkan</span>
          </span>
        ),
    },
    {
      key: "viewer",
      header: "VIEWER",
      align: "center",
      width: "90px",
      accessor: (p) =>
        p.viewer ? (
          <span
            className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-status-info-bg text-status-info-text border border-status-info-border"
            title="Read-Only"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">Hanya Baca</span>
          </span>
        ) : (
          <span className="inline-flex items-center justify-center w-6 h-6 text-ink-muted">
            <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Tidak diizinkan</span>
          </span>
        ),
    },
  ];

  const userRoleColumns: CompactColumn<AppUser>[] = [
    {
      key: "name",
      header: "Nama Lengkap & Email",
      width: "230px",
      accessor: (u) => (
        <div className="whitespace-nowrap">
          <div className="font-semibold text-xs text-ink-primary">{u.name}</div>
          <div className="font-mono text-ink-muted text-[11px] font-normal">
            {u.email}
          </div>
        </div>
      ),
    },
    {
      key: "jabatan",
      header: "Jabatan Kedinasan",
      width: "170px",
      accessor: (u) => (
        <span className="text-ink-primary whitespace-nowrap">{u.jabatan || "-"}</span>
      ),
    },
    {
      key: "estateName",
      header: "Penugasan Kebun",
      width: "160px",
      accessor: (u) => (
        <span className="text-ink-secondary whitespace-nowrap">{u.estateName || "-"}</span>
      ),
    },
    {
      key: "role",
      header: "Peran Sistem (Role)",
      width: "190px",
      accessor: (u) => {
        const currentRole = (u.systemRole || u.role || "PIC").toUpperCase() as SystemRole;
        const isUpdating = updatingUserId === u.id;
        return (
          <Select
            value={currentRole}
            onValueChange={(val: SystemRole) => handleRoleChange(u, val)}
            disabled={!canManageSystem || isUpdating || (Boolean(activeUserId) && u.id === activeUserId)}
          >
            <SelectTrigger aria-label={`Peran sistem untuk ${u.name}`} className="h-7 w-[160px] text-xs font-mono">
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
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "100px",
      accessor: (u) => <StatusPill status={u.status} size="sm" />,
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
            <Shield className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            Manajemen Hak Akses &amp; Otoritas Peran (RBAC)
          </h1>
          <p className="text-xs text-ink-secondary">
            Konfigurasi matriks wewenang berbasis peran (Admin, PIC, Approver, Viewer) dan penetapan peran pengguna internal.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
          >
            <Link href="/master-data/users">
              <Users2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kelola Data Pengguna
            </Link>
          </Button>
        </div>
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat mengubah penetapan peran RBAC.
        </div>
      )}

      {/* 4 Role Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ROLES_INFO.map((r) => {
          const count = getRoleCount(r.role);
          const usersWithRole = users.filter((u) => {
            const roleStr = (u.systemRole || u.role || "").toUpperCase();
            return roleStr === r.role && u.status === "Active";
          });

          return (
            <div
              key={r.role}
              className={`rounded-lg border bg-surface p-3.5 space-y-2.5 ${r.borderClass}`}
            >
              <div className="flex items-center justify-between">
                <Badge variant="outline" className={`text-[10px] font-mono font-bold px-2 py-0.5 border ${r.badgeClass}`}>
                  {r.role}
                </Badge>
                <span className="text-xs font-semibold tabular-nums text-ink-primary">
                  {count} Pengguna Aktif
                </span>
              </div>
              <h2 className="text-xs font-bold text-ink-primary">
                {r.title}
              </h2>
              <p className="text-[11px] text-ink-secondary leading-relaxed">
                {r.desc}
              </p>
              <div className="pt-2 border-t border-line-subtle">
                <span className="text-[10px] font-medium text-ink-muted block mb-1">
                  Personil Aktif:
                </span>
                <div className="flex flex-wrap gap-1">
                  {usersWithRole.length === 0 ? (
                    <span className="text-[10px] text-ink-muted italic">Belum ada personil</span>
                  ) : (
                    usersWithRole.slice(0, 3).map((u) => (
                      <span
                        key={u.id}
                        className="text-[10px] bg-sidebar text-ink-primary px-1.5 py-0.5 rounded border border-line text-ellipsis overflow-hidden max-w-[120px] whitespace-nowrap"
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
            </div>
          );
        })}
      </div>

      {/* Tabs Section */}
      <Tabs defaultValue="matrix" className="space-y-4">
        <div className="border-b border-line-subtle bg-surface rounded-t-lg px-2">
          <TabsList variant="view-switcher" className="h-11">
            <TabsTrigger value="matrix" className="text-xs gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Matriks Hak Akses Modul
            </TabsTrigger>
            <TabsTrigger value="assignment" className="text-xs gap-1.5">
              <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Penetapan Peran Pengguna Cepat
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Matriks Hak Akses Modul */}
        <TabsContent value="matrix" className="space-y-3 mt-0">
          <div className="rounded-lg border border-line bg-surface p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Matriks Otoritas Sistem Seluruh Modul (Role-Permission Matrix)
              </h2>
              <p className="text-xs text-ink-secondary">
                Pemetaan wewenang operasional untuk masing-masing peran pada alur pencatatan dan monitoring proyek.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs shrink-0">
              <span className="inline-flex items-center gap-1 text-status-success-text font-medium">
                <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" /> Memiliki Wewenang
              </span>
              <span className="inline-flex items-center gap-1 text-ink-muted">
                <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tidak Memiliki Akses
              </span>
            </div>
          </div>

          <CompactTable
            columns={permissionColumns}
            data={FLAT_PERMISSION_ROWS}
            keyExtractor={(row) => row.id}
            density={tableDensity}
            stickyHeader
          />
        </TabsContent>

        {/* Tab 2: Penetapan Peran Pengguna Cepat */}
        <TabsContent value="assignment" className="space-y-3 mt-0">
          <div className="rounded-lg border border-line bg-surface p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Penetapan Peran Pengguna (Quick User Role Assignment)
              </h2>
              <p className="text-xs text-ink-secondary">
                Ubah peran sistem masing-masing personil secara langsung tanpa perlu membuka dialog edit individu.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              <Input
                type="text"
                aria-label="Cari personil, email, atau kebun"
                placeholder="Cari personil, email, kebun..."
                value={searchUser}
                onChange={(e) => setSearchUser(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
          </div>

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
              description: searchUser ? "Gunakan kata kunci pencarian yang lain." : "Belum ada pengguna terdaftar.",
              actionLabel: searchUser ? "Reset Pencarian" : undefined,
              onAction: searchUser ? () => setSearchUser("") : undefined,
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
