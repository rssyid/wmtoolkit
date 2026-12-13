"use client";

import React, { useDeferredValue, useEffect, useState, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "@/components/ui/command";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { StatusPill } from "@/components/shared/status-pill";
import {
  Search,
  LayoutDashboard,
  Briefcase,
  FolderPlus,
  Bell,
  Settings,
  Database,
  MapPin,
  Tags,
  Layers,
  FolderGit2,
  Package,
  Truck,
  Users2,
  Shield,
  ShieldCheck,
  FileText,
  ShoppingCart,
  FileCheck2,
  FileSpreadsheet,
  ClipboardList,
  Calendar,
  CalendarRange,
  ArrowRight,
  FolderOpen,
  BarChart3,
  BookOpen,
} from "lucide-react";

interface NavigationMenuItem {
  id: string;
  title: string;
  subtitle: string;
  path: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  category: "main" | "master" | "context";
  keywords: string[];
}

const MAX_SEARCH_RESULTS = 12;

function matchesMultiTerm(haystack: string, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const normalized = haystack.toLowerCase();
  return terms.every((term) => normalized.includes(term));
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const router = useRouter();
  const pathname = usePathname() || "";

  const { isLoading, loadError, canManageSystem, canEditProjects } = useUserUiState();
  const { projects, afces, prs, pos, uspks, spkContracts } = useProjectsWorkflowState();
  const { materials, suppliers } = useMasterDataState();

  // Keyboard shortcut Ctrl+K / Cmd+K listener
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      setSearch("");
    }
  };

  const handleSelect = (path: string) => {
    setOpen(false);
    setSearch("");
    router.push(path);
  };

  // Deteksi jika user sedang berada di halaman proyek tertentu
  const currentProjectId = useMemo(() => {
    const match = pathname.match(/^\/workspace\/([^/]+)/);
    return match && match[1] !== "new" ? match[1] : null;
  }, [pathname]);

  const currentProject = useMemo(() => {
    if (!currentProjectId) return null;
    return projects.find((p) => p.id === currentProjectId) || null;
  }, [currentProjectId, projects]);

  // Daftar menu navigasi utama aplikasi
  const mainNavigationItems: NavigationMenuItem[] = useMemo(() => [
    {
      id: "menu-dashboard",
      title: "Dasbor",
      subtitle: "Ringkasan statistik, status kebun, dan proyek berjalan",
      path: "/dashboard",
      icon: LayoutDashboard,
      category: "main",
      keywords: ["dashboard", "dasbor", "beranda", "statistik", "ringkasan", "kpi", "home", "utama", "monitoring"],
    },
    {
      id: "menu-workspace",
      title: "Portofolio proyek",
      subtitle: "Daftar seluruh proyek teknis perkebunan sawit",
      path: "/workspace",
      icon: Briefcase,
      category: "main",
      keywords: ["workspace", "proyek", "daftar proyek", "portfolio", "portofolio", "estate", "pekerjaan", "projek", "semua proyek"],
    },
    ...(canEditProjects
      ? [
          {
            id: "menu-new-project",
            title: "Buat proyek baru",
            subtitle: "Catat proyek baru, WBS, jadwal baseline, dan AFCE awal",
            path: "/workspace/new",
            icon: FolderPlus,
            category: "main" as const,
            keywords: ["buat proyek", "tambah proyek", "proyek baru", "new project", "register", "registrasi", "tambah"],
          },
        ]
      : []),
    {
      id: "menu-reports",
      title: "Laporan portofolio",
      subtitle: "Rekap portofolio proyek, ringkasan WM, dan ekspor PNG atau Excel",
      path: "/reports",
      icon: BarChart3,
      category: "main",
      keywords: ["laporan", "reports", "portofolio", "rekap", "summary", "ekspor", "excel", "png"],
    },
    {
      id: "menu-guide",
      title: "Panduan PIC",
      subtitle: "Panduan operasional proyek, alur AFCE SAP, pengadaan, dan pelatihan PIC",
      path: "/guide",
      icon: BookOpen,
      category: "main",
      keywords: ["panduan", "guide", "bantuan", "tutorial", "sop", "onboarding", "pic"],
    },
    {
      id: "menu-notifications",
      title: "Notifikasi dan EWS",
      subtitle: "Pemberitahuan persetujuan AFCE, progres, dan status EWS",
      path: "/notifications",
      icon: Bell,
      category: "main",
      keywords: ["notifikasi", "pemberitahuan", "alert", "peringatan", "pesan", "inbox", "ews"],
    },
    {
      id: "menu-settings",
      title: "Pengaturan sistem",
      subtitle: "Profil akun, preferensi aplikasi, cadangan, dan pemulihan data",
      path: "/settings",
      icon: Settings,
      category: "main",
      keywords: ["pengaturan", "settings", "profil", "akun", "backup", "restore", "konfigurasi", "tema"],
    },
  ], [canEditProjects]);

  // Daftar seluruh sub-menu Master data
  const masterDataItems: NavigationMenuItem[] = useMemo(() => [
    {
      id: "menu-master-hub",
      title: "Hub master data",
      subtitle: "Pusat navigasi master data organisasi dan operasional",
      path: "/master-data",
      icon: Database,
      category: "master",
      keywords: ["master data", "referensi", "pusat data", "konfigurasi"],
    },
    {
      id: "menu-master-locations",
      title: "Master data: Organisasi dan kebun",
      subtitle: "Regional, PT, kebun, dan afdeling atau blok",
      path: "/master-data/locations",
      icon: MapPin,
      category: "master",
      keywords: ["kebun", "estate", "lokasi", "regional", "wilayah", "afdeling", "blok", "perusahaan", "pt", "organisasi"],
    },
    {
      id: "menu-master-categories",
      title: "Master data: Kategori proyek",
      subtitle: "Klasifikasi kategori pekerjaan (sipil, infrastruktur, pabrik)",
      path: "/master-data/project-categories",
      icon: Tags,
      category: "master",
      keywords: ["kategori proyek", "kategori", "civil", "infrastruktur", "klasifikasi", "tags"],
    },
    {
      id: "menu-master-types",
      title: "Master data: Tipe proyek",
      subtitle: "Tipe proyek kebun (investasi baru, replanting, perawatan)",
      path: "/master-data/project-types",
      icon: Layers,
      category: "master",
      keywords: ["tipe proyek", "jenis proyek", "investasi", "capex", "opex", "replanting"],
    },
    {
      id: "menu-master-procurement-types",
      title: "Master data: Tipe pengadaan",
      subtitle: "Metode pengadaan (barang SAP, jasa kontrak, Swakelola)",
      path: "/master-data/procurement-types",
      icon: FolderGit2,
      category: "master",
      keywords: ["tipe pengadaan", "pengadaan", "metode pengadaan", "barang", "jasa", "swakelola"],
    },
    {
      id: "menu-master-materials",
      title: "Master data: Katalog material SAP",
      subtitle: "Katalog kode material SAP, kelompok barang, dan satuan",
      path: "/master-data/materials",
      icon: Package,
      category: "master",
      keywords: ["katalog material", "material sap", "kode material", "satuan", "uom", "barang", "stok", "logistik"],
    },
    {
      id: "menu-master-suppliers",
      title: "Master data: Supplier rekanan",
      subtitle: "Daftar kontraktor jasa, vendor pengadaan barang, dan mitra rekanan",
      path: "/master-data/suppliers",
      icon: Truck,
      category: "master",
      keywords: ["supplier", "vendor", "rekanan", "kontraktor", "pemborong", "mitra", "penyedia"],
    },
    {
      id: "menu-master-users",
      title: "Master data: Pengguna dan peran",
      subtitle: "Kelola akun internal, penetapan peran, dan penugasan kebun",
      path: "/master-data/users",
      icon: Users2,
      category: "master",
      keywords: ["pengguna", "user", "akun", "operator", "manajer", "pegawai", "karyawan", "peran", "role"],
    },
    {
      id: "menu-master-rbac",
      title: "Master data: Hak akses dan RBAC",
      subtitle: "Matriks wewenang dan izin modul per peran pengguna",
      path: "/master-data/rbac",
      icon: Shield,
      category: "master",
      keywords: ["rbac", "hak akses", "role", "permission", "kewenangan", "otoritas", "izin"],
    },
    {
      id: "menu-master-approval-matrix",
      title: "Master data: Matriks persetujuan AFCE",
      subtitle: "Jenjang persetujuan otorisasi belanja sesuai nilai anggaran",
      path: "/master-data/approval-matrix",
      icon: ShieldCheck,
      category: "master",
      keywords: ["matriks approval", "matriks persetujuan", "approval afce", "persetujuan", "tier", "limit", "wewenang"],
    },
    {
      id: "menu-master-reporting-calendar",
      title: "Master data: Kalender pelaporan",
      subtitle: "Atur siklus minggu laporan (Senin-Minggu, Kamis-Rabu) dan nama minggu per bulan",
      path: "/master-data/reporting-calendar",
      icon: CalendarRange,
      category: "master",
      keywords: ["kalender", "minggu", "week", "siklus", "kamis", "rabu", "matriks", "pelaporan"],
    },
  ], []);

  // Sub-menu kontekstual jika sedang berada di dalam halaman proyek tertentu
  const contextualProjectItems: NavigationMenuItem[] = useMemo(() => {
    if (!currentProject) return [];
    const pid = currentProject.id;
    return [
      {
        id: `context-overview-${pid}`,
        title: `Ringkasan: ${currentProject.code}`,
        subtitle: `Informasi umum proyek ${currentProject.name}`,
        path: `/workspace/${pid}`,
        icon: FolderOpen,
        category: "context",
        keywords: ["ringkasan", "overview", "detail", "ikhtisar", "status proyek", currentProject.code],
      },
      {
        id: `context-afce-${pid}`,
        title: `Otorisasi AFCE: ${currentProject.code}`,
        subtitle: "Dokumen AFCE, verifikasi SAP, dan persetujuan berjenjang",
        path: `/workspace/${pid}/afce`,
        icon: FileText,
        category: "context",
        keywords: ["afce", "otorisasi", "anggaran", "approval", "persetujuan", currentProject.code],
      },
      {
        id: `context-procurement-${pid}`,
        title: `Pengadaan barang dan jasa: ${currentProject.code}`,
        subtitle: "Alur pengadaan barang (PR dan PO) serta kontrak jasa",
        path: `/workspace/${pid}/procurement`,
        icon: ShoppingCart,
        category: "context",
        keywords: ["pengadaan", "procurement", "barang", "jasa", "vendor", currentProject.code],
      },
      {
        id: `context-pr-${pid}`,
        title: `Pengadaan barang (PR): ${currentProject.code}`,
        subtitle: "Daftar nomor PR material dan status SAP",
        path: `/workspace/${pid}/procurement?track=barang`,
        icon: FileSpreadsheet,
        category: "context",
        keywords: ["pr", "purchase requisition", "permintaan barang", "sap pr", currentProject.code],
      },
      {
        id: `context-po-${pid}`,
        title: `Purchase order (PO): ${currentProject.code}`,
        subtitle: "Daftar PO pemesanan barang dan progres penerimaan",
        path: `/workspace/${pid}/procurement?track=barang`,
        icon: ShoppingCart,
        category: "context",
        keywords: ["po", "purchase order", "pesanan barang", "surat pesanan", currentProject.code],
      },
      {
        id: `context-services-${pid}`,
        title: `Kontrak jasa dan SPK: ${currentProject.code}`,
        subtitle: "Alur USPK, evaluasi teknis, dan kontrak kerja",
        path: `/workspace/${pid}/procurement?track=jasa`,
        icon: FileCheck2,
        category: "context",
        keywords: ["jasa", "services", "kontrak jasa", "pemborong", currentProject.code],
      },
      {
        id: `context-spk-${pid}`,
        title: `Surat perintah kerja (SPK): ${currentProject.code}`,
        subtitle: "Penerbitan kontrak SPK rekanan pelaksana jasa",
        path: `/workspace/${pid}/procurement?track=jasa`,
        icon: FileCheck2,
        category: "context",
        keywords: ["spk", "surat perintah kerja", "kontrak spk", currentProject.code],
      },
      {
        id: `context-execution-${pid}`,
        title: `Pelaksanaan dan Kurva-S: ${currentProject.code}`,
        subtitle: "Pantau progres fisik terpadu, jadwal, dan Kurva-S",
        path: `/workspace/${pid}/execution?tab=progress`,
        icon: Calendar,
        category: "context",
        keywords: ["pelaksanaan", "execution", "kurva s", "progres", "jadwal", currentProject.code],
      },
      {
        id: `context-survey-boq-${pid}`,
        title: `Survei lapangan dan BOQ: ${currentProject.code}`,
        subtitle: "Rincian volume dan estimasi biaya teknis",
        path: `/workspace/${pid}/execution?tab=boq`,
        icon: ClipboardList,
        category: "context",
        keywords: ["survey", "survei", "boq", "bill of quantities", "rincian biaya", "volume", currentProject.code],
      },
    ];
  }, [currentProject]);

  const searchResults = useMemo(() => {
    if (!open) {
      return {
        isSearching: false,
        contextual: [] as NavigationMenuItem[],
        mainNav: [] as NavigationMenuItem[],
        projects: [] as typeof projects,
        projectsTotalMatched: 0,
        afces: [] as typeof afces,
        afcesTotalMatched: 0,
        prs: [] as typeof prs,
        prsTotalMatched: 0,
        pos: [] as typeof pos,
        posTotalMatched: 0,
        spks: [] as typeof spkContracts,
        spksTotalMatched: 0,
        uspks: [] as typeof uspks,
        uspksTotalMatched: 0,
        masterNav: [] as NavigationMenuItem[],
        materials: [] as typeof materials,
        materialsTotalMatched: 0,
        suppliers: [] as typeof suppliers,
        suppliersTotalMatched: 0,
      };
    }

    const trimmed = deferredSearch.trim().toLowerCase();
    const terms = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const searching = terms.length > 0;

    const contextual = searching
      ? contextualProjectItems.filter((item) =>
          matchesMultiTerm(
            `${item.title} ${item.subtitle} ${item.keywords.join(" ")}`,
            terms
          )
        )
      : contextualProjectItems;

    const mainNav = searching
      ? mainNavigationItems.filter((item) =>
          matchesMultiTerm(
            `${item.title} ${item.subtitle} ${item.keywords.join(" ")}`,
            terms
          )
        )
      : mainNavigationItems;

    const activeProjectsList = projects.filter((p) => !p.deletedAt);
    const projectPool = searching
      ? canManageSystem
        ? projects
        : activeProjectsList
      : activeProjectsList;
    const matchedProjects = searching
      ? projectPool.filter((p) =>
          matchesMultiTerm(
            `${p.code} ${p.name} ${p.locationName || ""} ${p.locationNames?.join(" ") || ""} ${p.companyName || ""} ${p.regionName || ""} ${p.projectCategoryName || ""} ${p.projectType || ""} ${p.status} proyek workspace ${p.deletedAt ? "recycle bin terhapus" : ""}`,
            terms
          )
        )
      : projectPool;

    const activeAfces = afces.filter((a) => !a.deletedAt);
    const matchedAfces = searching
      ? activeAfces.filter((a) =>
          matchesMultiTerm(
            `${a.afceNumber} ${a.projectName} ${a.status} ${a.currentApproverRole || ""} afce otorisasi belanja`,
            terms
          )
        )
      : activeAfces;

    const activePrs = prs.filter((pr) => !pr.deletedAt);
    const matchedPrs = searching
      ? activePrs.filter((pr) =>
          matchesMultiTerm(
            `${pr.prNumber} ${pr.projectCode} ${pr.workItemName || ""} ${pr.sapPrNumber || ""} ${pr.status} pr purchase requisition pengadaan barang`,
            terms
          )
        )
      : activePrs;

    const activePos = pos.filter((po) => !po.deletedAt);
    const matchedPos = searching
      ? activePos.filter((po) =>
          matchesMultiTerm(
            `${po.poNumber} ${po.projectCode} ${po.supplierName || ""} ${po.relatedPrNumber || ""} ${po.status} po purchase order pesanan barang logistik`,
            terms
          )
        )
      : activePos;

    const activeSpks = spkContracts.filter((s) => !s.deletedAt);
    const matchedSpks = searching
      ? activeSpks.filter((spk) =>
          matchesMultiTerm(
            `${spk.spkNumber} ${spk.projectCode} ${spk.vendorName || ""} ${spk.workItemName || ""} ${spk.status} spk surat perintah kerja kontrak jasa pemborong`,
            terms
          )
        )
      : activeSpks;

    const activeUspks = uspks.filter((u) => !u.deletedAt);
    const matchedUspks = searching
      ? activeUspks.filter((u) =>
          matchesMultiTerm(
            `${u.uspkNumber} ${u.projectCode} ${u.vendorName || ""} ${u.scope || ""} ${u.status} uspk usulan surat perintah kerja`,
            terms
          )
        )
      : [];

    const masterNav = canManageSystem
      ? searching
        ? masterDataItems.filter((item) =>
            matchesMultiTerm(
              `${item.title} ${item.subtitle} ${item.keywords.join(" ")}`,
              terms
            )
          )
        : masterDataItems.slice(0, 5)
      : [];

    const matchedMaterials =
      canManageSystem && searching
        ? materials.filter((m) =>
            matchesMultiTerm(
              `${m.sapCode} ${m.name} ${m.category || ""} ${m.unit || ""} material sap barang katalog`,
              terms
            )
          )
        : [];

    const matchedSuppliers =
      canManageSystem && searching
        ? suppliers.filter((s) =>
            matchesMultiTerm(
              `${s.code} ${s.name} ${s.category || ""} ${s.contactPerson || ""} supplier vendor rekanan kontraktor mitra`,
              terms
            )
          )
        : [];

    return {
      isSearching: searching,
      contextual,
      mainNav,
      projects: matchedProjects.slice(0, searching ? MAX_SEARCH_RESULTS : 5),
      projectsTotalMatched: matchedProjects.length,
      afces: matchedAfces.slice(0, searching ? MAX_SEARCH_RESULTS : 3),
      afcesTotalMatched: matchedAfces.length,
      prs: matchedPrs.slice(0, searching ? MAX_SEARCH_RESULTS : 3),
      prsTotalMatched: matchedPrs.length,
      pos: matchedPos.slice(0, searching ? MAX_SEARCH_RESULTS : 3),
      posTotalMatched: matchedPos.length,
      spks: matchedSpks.slice(0, searching ? MAX_SEARCH_RESULTS : 3),
      spksTotalMatched: matchedSpks.length,
      uspks: matchedUspks.slice(0, MAX_SEARCH_RESULTS),
      uspksTotalMatched: matchedUspks.length,
      masterNav,
      materials: matchedMaterials.slice(0, MAX_SEARCH_RESULTS),
      materialsTotalMatched: matchedMaterials.length,
      suppliers: matchedSuppliers.slice(0, MAX_SEARCH_RESULTS),
      suppliersTotalMatched: matchedSuppliers.length,
    };
  }, [
    open,
    deferredSearch,
    contextualProjectItems,
    mainNavigationItems,
    masterDataItems,
    projects,
    afces,
    prs,
    pos,
    spkContracts,
    uspks,
    materials,
    suppliers,
    canManageSystem,
  ]);

  const isSearching = searchResults.isSearching;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Cari menu, proyek, atau transaksi"
        title="Cari menu, proyek, atau transaksi (Ctrl+K)"
        className="flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-0 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:h-8 sm:w-52 sm:justify-between sm:px-2.5 md:w-64"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <Search
            className="h-3.5 w-3.5 shrink-0 text-ink-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="hidden truncate sm:inline">
            Cari menu, proyek, atau transaksi...
          </span>
        </span>
        <kbd className="pointer-events-none hidden h-5 shrink-0 select-none items-center gap-0.5 rounded-xs border border-line bg-sidebar px-1.5 font-mono text-[10px] font-medium text-ink-muted sm:inline-flex">
          Ctrl+K
        </kbd>
      </button>

      <CommandDialog open={open} onOpenChange={handleOpenChange} shouldFilter={false}>
        <CommandInput
          placeholder="Ketik nama menu, kode proyek, kebun, AFCE, PR, PO, atau SPK..."
          value={search}
          onValueChange={setSearch}
        />

        <CommandList>
          <CommandEmpty>
            <div className="space-y-1 py-6 text-center">
              <p className="text-xs font-semibold text-ink-primary">
                Hasil pencarian tidak ditemukan
              </p>
              <p className="text-[11px] text-ink-secondary">
                Coba kata kunci nama kebun, kode proyek, nomor dokumen, atau nama menu lain.
              </p>
            </div>
          </CommandEmpty>

          {isLoading && projects.length === 0 && (
            <div className="px-3 py-2 text-xs text-ink-muted">
              Memuat data proyek dan dokumen...
            </div>
          )}

          {loadError && (
            <div className="mx-3 my-2 rounded-md border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger-text">
              Sebagian data pencarian gagal dimuat: {loadError}
            </div>
          )}

          {/* 1. Navigasi Kontekstual Jika Berada di Dalam Halaman Proyek */}
          {currentProject && searchResults.contextual.length > 0 && (
            <>
              <CommandGroup heading={`Navigasi proyek: ${currentProject.code}`}>
                {searchResults.contextual.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem
                      key={item.id}
                      value={item.id}
                      onSelect={() => handleSelect(item.path)}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="shrink-0 rounded-md bg-brand-subtle p-1.5 text-brand-subtle-text">
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-xs font-medium text-ink-primary">
                            {item.title}
                          </span>
                          <span className="truncate text-[11px] text-ink-secondary">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              <CommandSeparator />
            </>
          )}

          {/* 2. Menu Navigasi Utama Aplikasi */}
          {searchResults.mainNav.length > 0 && (
            <CommandGroup heading="Menu dan halaman utama">
              {searchResults.mainNav.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => handleSelect(item.path)}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="shrink-0 rounded-md border border-line-subtle bg-sidebar p-1.5 text-ink-secondary">
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-xs font-medium text-ink-primary">
                        {item.title}
                      </span>
                      <span className="truncate text-[11px] text-ink-secondary">
                        {item.subtitle}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                    Menu
                  </span>
                </CommandItem>
              );
            })}
            </CommandGroup>
          )}

          {/* 3. Proyek & Workspace */}
          {searchResults.projects.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup
                heading={
                  isSearching
                    ? searchResults.projectsTotalMatched > searchResults.projects.length
                      ? `Proyek dan workspace (${searchResults.projects.length} dari ${searchResults.projectsTotalMatched} cocok)`
                      : `Proyek dan workspace (${searchResults.projectsTotalMatched} cocok)`
                    : "Proyek aktif terbaru"
                }
              >
                {searchResults.projects.map((p) => {
                  const isRecycleBin = Boolean(p.deletedAt);
                  return (
                    <CommandItem
                      key={p.id}
                      value={`project-${p.id}`}
                      onSelect={() => handleSelect(`/workspace/${p.id}`)}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="shrink-0 rounded-md bg-brand-subtle p-1.5 text-brand-subtle-text">
                          <FolderGit2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium text-ink-primary">
                              <span className="font-mono tabular-nums">{p.code}</span> - {p.name}
                            </span>
                            {isRecycleBin && (
                              <StatusPill
                                tone="danger"
                                label="Recycle Bin"
                                size="sm"
                                showDot={false}
                                className="shrink-0"
                              />
                            )}
                          </div>
                          <span className="truncate text-[11px] text-ink-secondary tabular-nums">
                            {p.locationName || "Tanpa lokasi"} /{" "}
                            {p.companyName ? `${p.companyName} / ` : ""}Progres: {p.progress}%
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusPill status={p.status} size="sm" />
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </>
          )}

          {/* 4. Dokumen Otorisasi AFCE */}
          {searchResults.afces.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup
                heading={
                  isSearching && searchResults.afcesTotalMatched > searchResults.afces.length
                    ? `Dokumen otorisasi AFCE (${searchResults.afces.length} dari ${searchResults.afcesTotalMatched} cocok)`
                    : "Dokumen otorisasi AFCE"
                }
              >
                {searchResults.afces.map((a) => (
                  <CommandItem
                    key={a.id}
                    value={`afce-${a.id}`}
                    onSelect={() => handleSelect(`/workspace/${a.projectId}/afce`)}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md bg-status-warning-bg p-1.5 text-status-warning-text">
                        <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          <span className="font-mono tabular-nums">{a.afceNumber}</span> /{" "}
                          {a.projectName}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          Approver: {a.currentApproverRole || "Selesai"} / Status: {a.status}
                        </span>
                      </div>
                    </div>
                    <StatusPill status={a.status} size="sm" className="shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {/* 5. Pengadaan Barang: Purchase Requisition (PR) */}
          {searchResults.prs.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup
                heading={
                  isSearching && searchResults.prsTotalMatched > searchResults.prs.length
                    ? `Purchase requisition (PR) (${searchResults.prs.length} dari ${searchResults.prsTotalMatched} cocok)`
                    : "Purchase requisition (PR)"
                }
              >
                {searchResults.prs.map((pr) => (
                  <CommandItem
                    key={pr.id}
                    value={`pr-${pr.id}`}
                    onSelect={() => handleSelect(`/workspace/${pr.projectId}/procurement?track=barang`)}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md bg-status-info-bg p-1.5 text-status-info-text">
                        <FileSpreadsheet
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary font-mono tabular-nums">
                          {pr.prNumber} / {pr.projectCode}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          {pr.workItemName || "Pengadaan Material"} / SAP PR:{" "}
                          <span className="font-mono tabular-nums">{pr.sapPrNumber || "-"}</span>
                        </span>
                      </div>
                    </div>
                    <StatusPill status={pr.status} size="sm" className="shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {/* 6. Pengadaan Barang: Purchase Order (PO) */}
          {searchResults.pos.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup
                heading={
                  isSearching && searchResults.posTotalMatched > searchResults.pos.length
                    ? `Purchase order (PO) (${searchResults.pos.length} dari ${searchResults.posTotalMatched} cocok)`
                    : "Purchase order (PO)"
                }
              >
                {searchResults.pos.map((po) => (
                  <CommandItem
                    key={po.id}
                    value={`po-${po.id}`}
                    onSelect={() => handleSelect(`/workspace/${po.projectId}/procurement?track=barang`)}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md bg-status-info-bg p-1.5 text-status-info-text">
                        <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          <span className="font-mono tabular-nums">{po.poNumber}</span> /{" "}
                          {po.supplierName || "Vendor"}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary tabular-nums">
                          Proyek: <span className="font-mono">{po.projectCode}</span> / Penerimaan:{" "}
                          {po.receiptProgressPercent}% / Status: {po.status}
                        </span>
                      </div>
                    </div>
                    <StatusPill status={po.status} size="sm" className="shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {/* 7. Kontrak Jasa: Surat Perintah Kerja (SPK) & USPK */}
          {(searchResults.spks.length > 0 || searchResults.uspks.length > 0) && (
            <>
              <CommandSeparator />
              <CommandGroup
                heading={
                  isSearching &&
                  (searchResults.spksTotalMatched > searchResults.spks.length ||
                    searchResults.uspksTotalMatched > searchResults.uspks.length)
                    ? `Kontrak jasa dan pemborong (${searchResults.spks.length + searchResults.uspks.length} dari ${searchResults.spksTotalMatched + searchResults.uspksTotalMatched} cocok)`
                    : "Kontrak jasa dan pemborong (SPK atau USPK)"
                }
              >
                {searchResults.spks.map((spk) => (
                  <CommandItem
                    key={spk.id}
                    value={`spk-${spk.id}`}
                    onSelect={() => handleSelect(`/workspace/${spk.projectId}/procurement?track=jasa`)}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md bg-status-info-bg p-1.5 text-status-info-text">
                        <FileCheck2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          <span className="font-mono tabular-nums">{spk.spkNumber}</span> /{" "}
                          {spk.vendorName || "Kontraktor"}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          Proyek: <span className="font-mono tabular-nums">{spk.projectCode}</span> /{" "}
                          {spk.workItemName || "Pekerjaan Jasa"} / Status: {spk.status}
                        </span>
                      </div>
                    </div>
                    <StatusPill status={spk.status} size="sm" className="shrink-0" />
                  </CommandItem>
                ))}

                {searchResults.uspks.map((u) => (
                  <CommandItem
                    key={u.id}
                    value={`uspk-${u.id}`}
                    onSelect={() => handleSelect(`/workspace/${u.projectId}/procurement?track=jasa`)}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md bg-status-info-bg p-1.5 text-status-info-text">
                        <ClipboardList
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          <span className="font-mono tabular-nums">{u.uspkNumber}</span> /{" "}
                          {u.vendorName || "Vendor"}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          Proyek: <span className="font-mono tabular-nums">{u.projectCode}</span>{" "}
                          / Lingkup: {u.scope || "-"} / Status: {u.status}
                        </span>
                      </div>
                    </div>
                    <StatusPill status={u.status} size="sm" className="shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {canManageSystem && searchResults.masterNav.length > 0 && (
            <>
              <CommandSeparator />

              {/* 8. Seluruh Modul Master Data */}
              <CommandGroup heading="Master data dan konfigurasi">
                {searchResults.masterNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem
                      key={item.id}
                      value={item.id}
                      onSelect={() => handleSelect(item.path)}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="shrink-0 rounded-md bg-status-info-bg p-1.5 text-status-info-text">
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-xs font-medium text-ink-primary">
                            {item.title}
                          </span>
                          <span className="truncate text-[11px] text-ink-secondary">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                        Master
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </>
          )}

          {/* 9. Entitas Master Data Spesifik (Material SAP & Rekanan Vendor saat mencari) */}
          {canManageSystem && searchResults.materials.length > 0 && (
            <>
              <CommandSeparator />

              <CommandGroup
                heading={
                  searchResults.materialsTotalMatched > searchResults.materials.length
                    ? `Katalog material SAP (${searchResults.materials.length} dari ${searchResults.materialsTotalMatched} cocok)`
                    : "Katalog material SAP"
                }
              >
                {searchResults.materials.map((m) => (
                  <CommandItem
                    key={m.id}
                    value={`material-${m.id}`}
                    onSelect={() => handleSelect("/master-data/materials")}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md border border-line-subtle bg-sidebar p-1.5 text-ink-secondary">
                        <Package className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          <span className="font-mono tabular-nums">{m.sapCode}</span> - {m.name}
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          Kategori: {m.category || "-"} / Satuan: {m.unit || "Unit"}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                      Katalog
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {canManageSystem && searchResults.suppliers.length > 0 && (
            <>
              <CommandSeparator />

              <CommandGroup
                heading={
                  searchResults.suppliersTotalMatched > searchResults.suppliers.length
                    ? `Supplier rekanan (${searchResults.suppliers.length} dari ${searchResults.suppliersTotalMatched} cocok)`
                    : "Supplier rekanan"
                }
              >
                {searchResults.suppliers.map((s) => (
                  <CommandItem
                    key={s.id}
                    value={`supplier-${s.id}`}
                    onSelect={() => handleSelect("/master-data/suppliers")}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="shrink-0 rounded-md border border-line-subtle bg-sidebar p-1.5 text-ink-secondary">
                        <Truck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          {s.name}{" "}
                          <span className="font-mono tabular-nums text-ink-secondary">
                            ({s.code})
                          </span>
                        </span>
                        <span className="truncate text-[11px] text-ink-secondary">
                          Kategori: {s.category || "-"} / Kontak: {s.contactPerson || "-"}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                      Rekanan
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>

        {/* Footer petunjuk tombol pintasan */}
        <div className="flex items-center justify-between border-t border-line-subtle bg-sidebar px-3.5 py-2 text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded-xs border border-line bg-surface px-1 py-0.5 font-mono text-[10px] text-ink-secondary">
                ↑
              </kbd>
              <kbd className="rounded-xs border border-line bg-surface px-1 py-0.5 font-mono text-[10px] text-ink-secondary">
                ↓
              </kbd>
              <span>Navigasi</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded-xs border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                Enter
              </kbd>
              <span>Pilih</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded-xs border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                Esc
              </kbd>
              <span>Tutup</span>
            </span>
          </div>
          <div className="text-[10px] font-medium text-ink-muted">
            Pencarian WM-Toolkit
          </div>
        </div>
      </CommandDialog>
    </>
  );
}
