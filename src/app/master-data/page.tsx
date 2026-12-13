"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  MapPin,
  Layers,
  Tags,
  FolderGit2,
  Package,
  Truck,
  Users2,
  Shield,
  ShieldCheck,
  Database,
  Search,
  CheckCircle2,
  AlertTriangle,
  X,
  LayoutGrid,
  List,
  Lock,
  History,
  RotateCcw,
  CalendarRange,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { EmptyState } from "@/components/shared/empty-state";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { buildMasterDataAlerts } from "@/lib/master-data-utils";
import { WEEKDAY_OPTIONS } from "@/lib/reporting-week-utils";
import { cn, formatIDDate, formatIDR, formatWibTime } from "@/lib/utils";

type DomainKey = "OPERASIONAL" | "KLASIFIKASI" | "LOGISTIK" | "TATA_KELOLA";
type DomainFilter = "ALL" | DomainKey;
type ViewMode = "grid" | "table";

interface SubLinkItem {
  label: string;
  href: string;
}

interface MasterModuleItem {
  id: string;
  title: string;
  shortTitle: string;
  desc: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  domain: DomainKey;
  domainLabel: string;
  activeCount: number;
  totalCount: number;
  activeCountLabel: string;
  metaSummary: string;
  deepLinks: SubLinkItem[];
  featured?: boolean;
}

const DOMAIN_ORDER: DomainKey[] = [
  "OPERASIONAL",
  "KLASIFIKASI",
  "LOGISTIK",
  "TATA_KELOLA",
];

const DOMAIN_LABELS: Record<DomainFilter, string> = {
  ALL: "Semua modul",
  OPERASIONAL: "Organisasi dan wilayah",
  KLASIFIKASI: "Klasifikasi proyek",
  LOGISTIK: "Logistik dan vendor SAP",
  TATA_KELOLA: "Tata kelola dan akses",
};

const DOMAIN_DESCRIPTIONS: Record<DomainKey, string> = {
  OPERASIONAL: "Hierarki wilayah, perusahaan (PT), kebun, dan blok HGU sebagai referensi lokasi proyek.",
  KLASIFIKASI: "Standar kategori pekerjaan sipil, tipe proyek, dan metode pengadaan barang atau jasa.",
  LOGISTIK: "Katalog material standar SAP dan direktori rekanan kontraktor serta pemasok.",
  TATA_KELOLA: "Akun pengguna, matriks izin peran (RBAC), batas pagu persetujuan AFCE, dan kalender pelaporan mingguan.",
};

function formatAuditAction(action: string): string {
  switch (action) {
    case "CREATE":
      return "Tambah";
    case "UPDATE":
      return "Ubah";
    case "DELETE":
      return "Hapus";
    case "RESTORE":
      return "Pulihkan";
    default:
      return action;
  }
}

function formatInactiveSuffix(active: number, total: number): string {
  const inactive = Math.max(0, total - active);
  return inactive > 0 ? `, ${inactive} nonaktif` : "";
}

export default function MasterDataHubPage() {
  const { isLoading, loadError, canManageSystem } = useUserUiState();
  const {
    regions,
    companies,
    locations,
    blocks,
    materials,
    suppliers,
    users,
    approvalMatrix,
    projectCategories,
    projectTypes,
    procurementTypes,
    reportingCalendarSetting,
    reportingWeekDefinitions,
  } = useMasterDataState();
  const { auditLogs } = useProjectsWorkflowState();

  const [search, setSearch] = useState("");
  const [selectedDomain, setSelectedDomain] = useState<DomainFilter>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const activeRegions = useMemo(
    () => regions.filter((r) => r.status === "Active").length,
    [regions]
  );
  const activeCompanies = useMemo(
    () => companies.filter((c) => c.status === "Active").length,
    [companies]
  );
  const activeLocations = useMemo(
    () => locations.filter((l) => l.status === "Active").length,
    [locations]
  );
  const activeBlocks = useMemo(
    () => blocks.filter((b) => b.status === "Active").length,
    [blocks]
  );
  const activeCategories = useMemo(
    () => (projectCategories || []).filter((p) => p.status === "Active").length,
    [projectCategories]
  );
  const activeProjectTypes = useMemo(
    () => (projectTypes || []).filter((p) => p.status === "Active").length,
    [projectTypes]
  );
  const activeProcurementTypes = useMemo(
    () => (procurementTypes || []).filter((p) => p.status === "Active").length,
    [procurementTypes]
  );
  const activeMaterials = useMemo(
    () => materials.filter((m) => m.status === "Active").length,
    [materials]
  );
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.status === "Active").length,
    [suppliers]
  );
  const activeUsers = useMemo(
    () => users.filter((u) => u.status === "Active").length,
    [users]
  );
  const activeApprovalTiers = useMemo(
    () => approvalMatrix.filter((a) => a.active).length,
    [approvalMatrix]
  );

  const approvalCeilingSummary = useMemo(() => {
    const activeRules = approvalMatrix.filter((a) => a.active);
    if (activeRules.length === 0) {
      return "Belum ada tier aktif";
    }
    const maxVal = Math.max(...activeRules.map((a) => Number(a.maxValue) || 0));
    if (maxVal <= 0) {
      return `${activeRules.length} tier aktif`;
    }
    return `Pagu tertinggi ${formatIDR(maxVal)}`;
  }, [approvalMatrix]);

  const customizedCalendarMonths = useMemo(() => {
    const uniqueMonths = new Set(
      (reportingWeekDefinitions || []).map((def) => `${def.year}-${def.month}`)
    );
    return uniqueMonths.size;
  }, [reportingWeekDefinitions]);

  const activeReportingCycleLabel = useMemo(() => {
    const rawStartDay = reportingCalendarSetting?.weekStartDay ?? 1;
    const startDay = ((Math.trunc(rawStartDay) % 7) + 7) % 7;
    const endDay = (startDay + 6) % 7;
    const startLabel =
      WEEKDAY_OPTIONS.find((opt) => opt.value === startDay)?.label ?? "Senin";
    const endLabel =
      WEEKDAY_OPTIONS.find((opt) => opt.value === endDay)?.label ?? "Minggu";
    return `${startLabel} sampai ${endLabel}`;
  }, [reportingCalendarSetting]);

  const masterModules: MasterModuleItem[] = useMemo(
    () => [
      {
        id: "locations",
        title: "Struktur organisasi dan lokasi kebun",
        shortTitle: "Organisasi dan kebun",
        desc: "Hierarki wilayah, perusahaan (PT), kebun, dan blok petak tanam HGU perkebunan.",
        href: "/master-data/locations",
        icon: MapPin,
        domain: "OPERASIONAL",
        domainLabel: DOMAIN_LABELS.OPERASIONAL,
        activeCount: activeLocations + activeCompanies + activeRegions + activeBlocks,
        totalCount: locations.length + companies.length + regions.length + blocks.length,
        activeCountLabel: `${activeLocations} kebun aktif dari ${locations.length} terdaftar`,
        metaSummary: `${regions.length} wilayah, ${companies.length} PT, ${blocks.length} blok HGU`,
        deepLinks: [
          { label: `Kebun (${locations.length})`, href: "/master-data/locations?tab=estates" },
          { label: `Perusahaan PT (${companies.length})`, href: "/master-data/locations?tab=companies" },
          { label: `Wilayah (${regions.length})`, href: "/master-data/locations?tab=regions" },
          { label: `Blok HGU (${blocks.length})`, href: "/master-data/locations?tab=blocks" },
        ],
        featured: true,
      },
      {
        id: "project-categories",
        title: "Kategori proyek teknik kebun",
        shortTitle: "Kategori proyek",
        desc: "Klasifikasi standar pekerjaan sipil kebun, seperti bangunan air, tanggul, desilting, jembatan, dan jalan.",
        href: "/master-data/project-categories",
        icon: Tags,
        domain: "KLASIFIKASI",
        domainLabel: DOMAIN_LABELS.KLASIFIKASI,
        activeCount: activeCategories,
        totalCount: projectCategories?.length || 0,
        activeCountLabel: `${activeCategories} kategori aktif${formatInactiveSuffix(activeCategories, projectCategories?.length || 0)}`,
        metaSummary: `${projectCategories?.length || 0} total kategori terdaftar`,
        deepLinks: [],
      },
      {
        id: "project-types",
        title: "Tipe proyek dan konstruksi",
        shortTitle: "Tipe proyek",
        desc: "Klasifikasi lingkup konstruksi fisik kebun, pengadaan material, atau paket gabungan.",
        href: "/master-data/project-types",
        icon: Layers,
        domain: "KLASIFIKASI",
        domainLabel: DOMAIN_LABELS.KLASIFIKASI,
        activeCount: activeProjectTypes,
        totalCount: projectTypes?.length || 0,
        activeCountLabel: `${activeProjectTypes} tipe aktif${formatInactiveSuffix(activeProjectTypes, projectTypes?.length || 0)}`,
        metaSummary: `${projectTypes?.length || 0} total tipe terdaftar`,
        deepLinks: [],
      },
      {
        id: "procurement-types",
        title: "Metode dan tipe pengadaan",
        shortTitle: "Tipe pengadaan",
        desc: "Pengaturan metode tender rekanan, Swakelola tim internal kebun, dan pembelian langsung.",
        href: "/master-data/procurement-types",
        icon: FolderGit2,
        domain: "KLASIFIKASI",
        domainLabel: DOMAIN_LABELS.KLASIFIKASI,
        activeCount: activeProcurementTypes,
        totalCount: procurementTypes?.length || 0,
        activeCountLabel: `${activeProcurementTypes} metode aktif${formatInactiveSuffix(activeProcurementTypes, procurementTypes?.length || 0)}`,
        metaSummary: `${procurementTypes?.length || 0} total metode terdaftar`,
        deepLinks: [],
      },
      {
        id: "materials",
        title: "Katalog material standar SAP",
        shortTitle: "Katalog material",
        desc: "Daftar material konstruksi sipil, pipa drainase, batu kali, dan beton beserta kode dan harga standar SAP.",
        href: "/master-data/materials",
        icon: Package,
        domain: "LOGISTIK",
        domainLabel: DOMAIN_LABELS.LOGISTIK,
        activeCount: activeMaterials,
        totalCount: materials.length,
        activeCountLabel: `${activeMaterials} material aktif${formatInactiveSuffix(activeMaterials, materials.length)}`,
        metaSummary: `${materials.length} item dalam katalog SAP`,
        deepLinks: [],
      },
      {
        id: "suppliers",
        title: "Direktori rekanan dan vendor",
        shortTitle: "Supplier rekanan",
        desc: "Daftar kontraktor rekanan, pemasok material, NPWP, kontak PIC, dan catatan penilaian performa.",
        href: "/master-data/suppliers",
        icon: Truck,
        domain: "LOGISTIK",
        domainLabel: DOMAIN_LABELS.LOGISTIK,
        activeCount: activeSuppliers,
        totalCount: suppliers.length,
        activeCountLabel: `${activeSuppliers} vendor aktif${formatInactiveSuffix(activeSuppliers, suppliers.length)}`,
        metaSummary: `${suppliers.length} rekanan terdaftar`,
        deepLinks: [],
      },
      {
        id: "users",
        title: "Pengguna dan penugasan kebun",
        shortTitle: "Pengguna dan peran",
        desc: "Kelola akun Manager Kebun, Area Engineer, Direksi HO, dan staf pengadaan beserta penempatan lokasi.",
        href: "/master-data/users",
        icon: Users2,
        domain: "TATA_KELOLA",
        domainLabel: DOMAIN_LABELS.TATA_KELOLA,
        activeCount: activeUsers,
        totalCount: users.length,
        activeCountLabel: `${activeUsers} akun aktif${formatInactiveSuffix(activeUsers, users.length)}`,
        metaSummary: `${users.length} total akun terdaftar`,
        deepLinks: [{ label: "Atur matriks RBAC", href: "/master-data/rbac" }],
      },
      {
        id: "rbac",
        title: "Matriks izin peran (RBAC)",
        shortTitle: "Matriks RBAC",
        desc: "Pengaturan hak akses modul untuk empat peran baku sistem: Admin, PIC, Approver, dan Viewer.",
        href: "/master-data/rbac",
        icon: Shield,
        domain: "TATA_KELOLA",
        domainLabel: DOMAIN_LABELS.TATA_KELOLA,
        activeCount: 4,
        totalCount: 4,
        activeCountLabel: "4 peran baku aktif",
        metaSummary: `${activeUsers} akun terpetakan ke peran`,
        deepLinks: [],
      },
      {
        id: "approval-matrix",
        title: "Matriks persetujuan AFCE",
        shortTitle: "Matriks persetujuan",
        desc: "Pengaturan tier pagu anggaran AFCE dan urutan persetujuan level 1 hingga 9.",
        href: "/master-data/approval-matrix",
        icon: ShieldCheck,
        domain: "TATA_KELOLA",
        domainLabel: DOMAIN_LABELS.TATA_KELOLA,
        activeCount: activeApprovalTiers,
        totalCount: approvalMatrix.length,
        activeCountLabel: `${activeApprovalTiers} tier berlaku`,
        metaSummary: approvalCeilingSummary,
        deepLinks: [],
      },
      {
        id: "reporting-calendar",
        title: "Kalender pelaporan mingguan",
        shortTitle: "Kalender pelaporan",
        desc: "Pengaturan siklus hari awal minggu laporan serta penamaan dan rentang tanggal minggu per bulan.",
        href: "/master-data/reporting-calendar",
        icon: CalendarRange,
        domain: "TATA_KELOLA",
        domainLabel: DOMAIN_LABELS.TATA_KELOLA,
        activeCount: Math.max(1, customizedCalendarMonths),
        totalCount: Math.max(1, customizedCalendarMonths),
        activeCountLabel: activeReportingCycleLabel,
        metaSummary:
          customizedCalendarMonths > 0
            ? `${customizedCalendarMonths} bulan berkustomisasi`
            : "0 bulan berkustomisasi",
        deepLinks: [],
      },
    ],
    [
      activeLocations,
      activeCompanies,
      activeRegions,
      activeBlocks,
      locations.length,
      companies.length,
      regions.length,
      blocks.length,
      activeCategories,
      projectCategories,
      activeProjectTypes,
      projectTypes,
      activeProcurementTypes,
      procurementTypes,
      activeMaterials,
      materials.length,
      activeSuppliers,
      suppliers.length,
      activeUsers,
      users.length,
      activeApprovalTiers,
      approvalMatrix.length,
      approvalCeilingSummary,
      customizedCalendarMonths,
      activeReportingCycleLabel,
    ]
  );

  const totalActiveEntities = useMemo(
    () =>
      activeRegions +
      activeCompanies +
      activeLocations +
      activeBlocks +
      activeCategories +
      activeProjectTypes +
      activeProcurementTypes +
      activeMaterials +
      activeSuppliers +
      activeUsers +
      activeApprovalTiers,
    [
      activeRegions,
      activeCompanies,
      activeLocations,
      activeBlocks,
      activeCategories,
      activeProjectTypes,
      activeProcurementTypes,
      activeMaterials,
      activeSuppliers,
      activeUsers,
      activeApprovalTiers,
    ]
  );

  const readyModulesCount = useMemo(
    () => masterModules.filter((m) => m.activeCount > 0).length,
    [masterModules]
  );

  const domainFilters = useMemo(
    () => [
      {
        id: "ALL" as DomainFilter,
        label: DOMAIN_LABELS.ALL,
        count: masterModules.length,
        metric: `${totalActiveEntities} entitas aktif`,
      },
      {
        id: "OPERASIONAL" as DomainFilter,
        label: DOMAIN_LABELS.OPERASIONAL,
        count: masterModules.filter((m) => m.domain === "OPERASIONAL").length,
        metric: `${activeLocations} kebun, ${activeBlocks} blok`,
      },
      {
        id: "KLASIFIKASI" as DomainFilter,
        label: DOMAIN_LABELS.KLASIFIKASI,
        count: masterModules.filter((m) => m.domain === "KLASIFIKASI").length,
        metric: `${activeCategories} kategori, ${activeProjectTypes} tipe`,
      },
      {
        id: "LOGISTIK" as DomainFilter,
        label: DOMAIN_LABELS.LOGISTIK,
        count: masterModules.filter((m) => m.domain === "LOGISTIK").length,
        metric: `${activeMaterials} material, ${activeSuppliers} vendor`,
      },
      {
        id: "TATA_KELOLA" as DomainFilter,
        label: DOMAIN_LABELS.TATA_KELOLA,
        count: masterModules.filter((m) => m.domain === "TATA_KELOLA").length,
        metric: `${activeUsers} akun, ${activeApprovalTiers} tier AFCE`,
      },
    ],
    [
      masterModules,
      totalActiveEntities,
      activeLocations,
      activeBlocks,
      activeCategories,
      activeProjectTypes,
      activeMaterials,
      activeSuppliers,
      activeUsers,
      activeApprovalTiers,
    ]
  );

  const filteredModules = useMemo(() => {
    const query = search.trim().toLowerCase();
    return masterModules.filter((mod) => {
      const matchesDomain = selectedDomain === "ALL" || mod.domain === selectedDomain;
      const matchesSearch =
        !query ||
        mod.title.toLowerCase().includes(query) ||
        mod.shortTitle.toLowerCase().includes(query) ||
        mod.desc.toLowerCase().includes(query) ||
        mod.domainLabel.toLowerCase().includes(query) ||
        mod.metaSummary.toLowerCase().includes(query) ||
        mod.deepLinks.some((link) => link.label.toLowerCase().includes(query));
      return matchesDomain && matchesSearch;
    });
  }, [masterModules, selectedDomain, search]);

  const groupedModules = useMemo(() => {
    return DOMAIN_ORDER.map((domain) => ({
      domain,
      label: DOMAIN_LABELS[domain],
      description: DOMAIN_DESCRIPTIONS[domain],
      items: filteredModules.filter((m) => m.domain === domain),
    })).filter((group) => group.items.length > 0);
  }, [filteredModules]);

  const recentMasterLogs = useMemo(() => {
    return (auditLogs || [])
      .filter((log) => log.entityType === "MASTER_DATA")
      .slice(0, 5);
  }, [auditLogs]);

  const governanceAlerts = useMemo(
    () =>
      buildMasterDataAlerts({
        regions,
        companies,
        locations,
        blocks,
        materials,
        suppliers,
        users,
        approvalMatrix,
        projectCategories: projectCategories || [],
        projectTypes: projectTypes || [],
        procurementTypes: procurementTypes || [],
      }),
    [
      regions,
      companies,
      locations,
      blocks,
      materials,
      suppliers,
      users,
      approvalMatrix,
      projectCategories,
      projectTypes,
      procurementTypes,
    ]
  );

  const masterTableColumns: CompactColumn<MasterModuleItem>[] = useMemo(
    () => [
      {
        key: "module",
        header: "Modul master data",
        width: "260px",
        accessor: (mod) => {
          const Icon = mod.icon;
          return (
            <div className="flex items-start gap-2.5 py-1">
              <div className="size-8 rounded-md border border-line bg-sidebar text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden={true} />
              </div>
              <div className="min-w-0">
                <Link
                  href={mod.href}
                  className="font-semibold text-xs text-ink-primary hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
                >
                  {mod.title}
                </Link>
                <p className="text-[11px] text-ink-muted line-clamp-1 mt-0.5">
                  {mod.desc}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        key: "domain",
        header: "Domain",
        width: "160px",
        accessor: (mod) => (
          <span className="text-xs text-ink-secondary font-medium whitespace-nowrap">
            {mod.domainLabel}
          </span>
        ),
      },
      {
        key: "summary",
        header: "Ringkasan data",
        accessor: (mod) => (
          <div className="space-y-1.5 py-1">
            <p className="text-xs text-ink-primary tabular-nums">{mod.metaSummary}</p>
            {mod.deepLinks.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {mod.deepLinks.map((chip) => (
                  <Link
                    key={chip.href}
                    href={chip.href}
                    className="inline-flex min-h-[44px] sm:min-h-[24px] items-center text-[11px] font-mono tabular-nums px-2.5 py-1 sm:px-2 sm:py-0.5 rounded border border-line bg-sidebar text-ink-primary hover:border-brand-border hover:text-brand transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
        width: "180px",
        accessor: (mod) => (
          <ModuleStatusText isEmpty={mod.activeCount === 0} label={mod.activeCountLabel} />
        ),
      },
      {
        key: "action",
        header: "Aksi",
        align: "right",
        width: "120px",
        accessor: (mod) => (
          <Link
            href={mod.href}
            className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[32px] px-2.5 rounded-md text-xs font-semibold text-brand-subtle-text hover:bg-brand-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors duration-150 whitespace-nowrap"
          >
            Buka modul
          </Link>
        ),
      },
    ],
    []
  );

  const isGroupedGrid =
    viewMode === "grid" && selectedDomain === "ALL" && search.trim().length === 0;

  if (isLoading) {
    return (
      <div className="space-y-6" role="status" aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-2">
            <div className="h-7 w-64 rounded bg-line-subtle animate-pulse" />
            <div className="h-4 w-96 max-w-full rounded bg-line-subtle animate-pulse" />
          </div>
          <p className="text-xs font-medium text-ink-muted">
            Memuat ringkasan master data...
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[72px] rounded-lg border border-line bg-surface p-3 space-y-2 animate-pulse"
            >
              <div className="h-3.5 w-28 rounded bg-line-subtle" />
              <div className="h-3 w-36 rounded bg-line-subtle" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 rounded-lg border border-line bg-surface p-4 space-y-3 animate-pulse"
            >
              <div className="h-5 w-44 rounded bg-line-subtle" />
              <div className="h-3.5 w-full rounded bg-line-subtle" />
              <div className="h-3.5 w-3/4 rounded bg-line-subtle" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-status-danger-border bg-status-danger-bg p-6 max-w-xl mx-auto my-8 space-y-3"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="w-5 h-5 text-status-danger-text shrink-0 mt-0.5"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h1 className="text-base font-bold text-ink-primary">
              Gagal memuat master data
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {loadError}
            </p>
          </div>
        </div>
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => window.location.reload()}
            className="min-h-[44px] gap-2"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Muat ulang halaman</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Operasional & Ringkasan Kesiapan */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Master data operasional
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary max-w-2xl leading-relaxed">
            Referensi wilayah kebun, klasifikasi pekerjaan teknik, katalog material SAP, rekanan vendor, dan aturan wewenang AFCE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-line bg-surface text-xs">
            <Database className="w-3.5 h-3.5 text-brand shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-mono tabular-nums font-semibold text-ink-primary">
              {totalActiveEntities}
            </span>
            <span className="text-ink-muted">entitas aktif</span>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-line bg-surface text-xs">
            {readyModulesCount === masterModules.length ? (
              <CheckCircle2
                className="w-3.5 h-3.5 text-status-success-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-3.5 h-3.5 text-status-warning-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <span className="font-mono tabular-nums font-semibold text-ink-primary">
              {readyModulesCount}/{masterModules.length}
            </span>
            <span className="text-ink-muted">modul terisi</span>
          </div>
        </div>
      </header>

      {/* Pemberitahuan Mode Baca untuk Non-Admin */}
      {!canManageSystem && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg border border-line bg-sidebar px-4 py-3 text-xs text-ink-primary"
        >
          <Lock className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <p className="leading-relaxed">
            Mode baca aktif. Hanya Admin yang dapat mengubah master data.
          </p>
        </div>
      )}

      {/* Perhatian Tata Kelola Kontekstual (Hanya tampil jika ada temuan nyata) */}
      {governanceAlerts.length > 0 && (
        <section
          aria-labelledby="governance-alerts-heading"
          className="rounded-lg border border-line bg-surface p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="governance-alerts-heading"
              className="text-xs font-semibold uppercase tracking-[0.04em] text-ink-secondary flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
              <span>Perhatian tata kelola ({governanceAlerts.length})</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {governanceAlerts.map((alert) => (
              <div
                key={alert.id}
                role={alert.severity === "danger" ? "alert" : "status"}
                className={cn(
                  "rounded-md border px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5",
                  alert.severity === "danger"
                    ? "border-status-danger-border bg-status-danger-bg"
                    : "border-status-warning-border bg-status-warning-bg"
                )}
              >
                <div className="min-w-0 space-y-0.5">
                  <p
                    className={cn(
                      "text-xs font-semibold",
                      alert.severity === "danger"
                        ? "text-status-danger-text"
                        : "text-status-warning-text"
                    )}
                  >
                    {alert.title}
                  </p>
                  <p className="text-[11px] text-ink-secondary leading-relaxed">
                    {alert.description}
                  </p>
                </div>
                <Link
                  href={alert.href}
                  className={cn(
                    "inline-flex items-center justify-center min-h-[44px] sm:min-h-[32px] px-3 rounded-md border border-line bg-surface text-xs font-semibold text-ink-primary hover:bg-surface-hover transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  )}
                >
                  {alert.actionLabel}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. Domain Summary Filter Bar Interaktif */}
      <section aria-label="Filter domain master data">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {domainFilters.map((item) => {
            const active = selectedDomain === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedDomain(item.id)}
                className={cn(
                  "min-h-[60px] rounded-lg border px-3.5 py-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  active
                    ? "border-brand bg-brand text-ink-on-accent"
                    : "border-line bg-surface text-ink-primary hover:bg-surface-hover active:bg-surface-active"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{item.label}</span>
                  <span
                    className={cn(
                      "text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0",
                      active
                        ? "bg-surface text-brand font-semibold"
                        : "bg-sidebar text-ink-muted border border-line-subtle"
                    )}
                  >
                    {item.count}
                  </span>
                </div>
                <p
                  className={cn(
                    "text-[11px] mt-1 truncate tabular-nums",
                    active ? "text-ink-on-accent/90" : "text-ink-muted"
                  )}
                >
                  {item.metric}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Toolbar Pencarian & Pengalih Tampilan */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-sm">
          <label htmlFor="master-data-search" className="sr-only">
            Cari modul master data
          </label>
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted pointer-events-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            id="master-data-search"
            type="text"
            placeholder="Cari modul, entitas, atau kata kunci..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 pl-9 pr-11 text-sm sm:text-xs bg-surface"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Hapus pencarian"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 h-10 w-10 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Mode tampilan direktori"
          className="inline-flex items-center rounded-lg border border-line bg-sidebar p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-pressed={viewMode === "grid"}
            aria-label="Tampilan kartu"
            className={cn(
              "min-h-[44px] sm:min-h-[36px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              viewMode === "grid"
                ? "bg-surface text-ink-primary shadow-sm font-semibold border border-line"
                : "text-ink-muted hover:text-ink-primary"
            )}
          >
            <LayoutGrid className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Kartu</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            aria-pressed={viewMode === "table"}
            aria-label="Tampilan tabel"
            className={cn(
              "min-h-[44px] sm:min-h-[36px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              viewMode === "table"
                ? "bg-surface text-ink-primary shadow-sm font-semibold border border-line"
                : "text-ink-muted hover:text-ink-primary"
            )}
          >
            <List className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Tabel</span>
          </button>
        </div>
      </div>

      {/* 4A. TAMPILAN KARTU */}
      {viewMode === "grid" && filteredModules.length > 0 && (
        isGroupedGrid ? (
          <div className="space-y-7">
            {groupedModules.map((group) => (
              <section key={group.domain} aria-labelledby={`domain-heading-${group.domain}`} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <h2
                    id={`domain-heading-${group.domain}`}
                    className="text-sm font-bold text-ink-primary tracking-tight"
                  >
                    {group.label}
                  </h2>
                  <p className="text-xs text-ink-muted">{group.description}</p>
                </div>

                <div
                  className={cn(
                    "grid gap-3.5",
                    group.items.length === 1
                      ? "grid-cols-1"
                      : group.items.length === 2
                      ? "grid-cols-1 md:grid-cols-2"
                      : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                  )}
                >
                  {group.items.map((mod) => (
                    <ModuleCard key={mod.id} mod={mod} showDomainBadge={false} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredModules.map((mod) => (
              <ModuleCard key={mod.id} mod={mod} showDomainBadge={selectedDomain === "ALL"} />
            ))}
          </div>
        )
      )}

      {/* 4B. TAMPILAN TABEL */}
      {viewMode === "table" && filteredModules.length > 0 && (
        <CompactTable
          columns={masterTableColumns}
          data={filteredModules}
          keyExtractor={(mod) => mod.id}
          density="comfortable"
          emptyState={{
            title: "Modul master data tidak ditemukan",
            description: "Ubah kata kunci pencarian atau filter domain.",
          }}
        />
      )}

      {/* 5. Empty State Pencarian / Filter */}
      {filteredModules.length === 0 && (
        <EmptyState
          icon={<Database className="w-8 h-8" strokeWidth={1.75} aria-hidden="true" />}
          title="Modul master data tidak ditemukan"
          description={`Tidak ada modul pada kategori "${DOMAIN_LABELS[selectedDomain]}"${search.trim() ? ` yang cocok dengan kata kunci "${search.trim()}"` : ""}.`}
          actionLabel="Reset semua filter"
          onAction={() => {
            setSearch("");
            setSelectedDomain("ALL");
          }}
        />
      )}

      {/* 6. Ringkasan Perubahan Master Data Terakhir */}
      <section
        aria-labelledby="recent-master-changes-heading"
        className="rounded-lg border border-line bg-surface p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line-subtle pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h2
              id="recent-master-changes-heading"
              className="text-sm font-bold text-ink-primary"
            >
              Perubahan master data terakhir
            </h2>
          </div>
          <Link
            href="/dashboard?tab=audit-log"
            className="inline-flex items-center min-h-[44px] sm:min-h-0 text-xs font-semibold text-brand-subtle-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded self-start sm:self-auto"
          >
            Buka jejak audit di Dasbor
          </Link>
        </div>

        {recentMasterLogs.length === 0 ? (
          <p className="text-xs text-ink-muted py-2">
            Belum ada catatan perubahan master data di sistem.
          </p>
        ) : (
          <ul className="divide-y divide-line-subtle">
            {recentMasterLogs.map((log) => (
              <li
                key={log.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <StatusPill
                    status={log.action}
                    label={formatAuditAction(log.action)}
                    tone={
                      log.action === "CREATE"
                        ? "success"
                        : log.action === "DELETE"
                        ? "danger"
                        : log.action === "UPDATE"
                        ? "warning"
                        : "info"
                    }
                    size="sm"
                  />
                  <span className="font-medium text-ink-primary truncate">
                    {log.entityTitle || log.notes || "Perubahan entitas master data"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-ink-muted shrink-0">
                  <span>{log.userName}</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-mono tabular-nums">
                    {formatIDDate(log.createdAt)} {formatWibTime(log.createdAt)} WIB
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ModuleStatusText({
  isEmpty,
  label,
}: {
  isEmpty: boolean;
  label: string;
}) {
  if (isEmpty) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-status-warning-text">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Perlu dilengkapi (0 aktif)</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary tabular-nums">
      <CheckCircle2
        className="w-3.5 h-3.5 text-status-success-text shrink-0"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

function ModuleCard({
  mod,
  showDomainBadge,
}: {
  mod: MasterModuleItem;
  showDomainBadge: boolean;
}) {
  const Icon = mod.icon;
  const isEmpty = mod.activeCount === 0;

  return (
    <article className="group rounded-lg border border-line bg-surface p-4 transition-colors duration-150 hover:border-brand-border flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="size-9 rounded-md border border-line bg-sidebar text-ink-secondary group-hover:border-brand-border group-hover:bg-brand-subtle group-hover:text-brand flex items-center justify-center shrink-0 transition-colors duration-150">
              <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight text-ink-primary leading-snug">
                <Link
                  href={mod.href}
                  className="hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
                >
                  {mod.title}
                </Link>
              </h3>
              <p className="text-[11px] font-mono tabular-nums text-ink-muted mt-0.5">
                {mod.metaSummary}
              </p>
            </div>
          </div>

          {showDomainBadge && (
            <Badge variant="outline" className="text-[11px] font-medium shrink-0">
              {mod.domainLabel}
            </Badge>
          )}
        </div>

        <p className="text-xs text-ink-secondary leading-relaxed">
          {mod.desc}
        </p>

        {mod.deepLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {mod.deepLinks.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="inline-flex items-center min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md border border-line bg-sidebar text-xs sm:text-[11px] font-mono tabular-nums text-ink-primary hover:border-brand-border hover:bg-brand-subtle hover:text-brand-subtle-text transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                {chip.label}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-line-subtle flex items-center justify-between gap-2">
        <ModuleStatusText isEmpty={isEmpty} label={mod.activeCountLabel} />

        <Link
          href={mod.href}
          className="inline-flex items-center min-h-[44px] sm:min-h-[36px] px-2.5 -mr-2.5 rounded-md text-xs font-semibold text-brand-subtle-text hover:bg-brand-subtle hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors duration-150 shrink-0"
        >
          Buka modul
        </Link>
      </div>
    </article>
  );
}
