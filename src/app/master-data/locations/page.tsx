"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MapPin,
  Building2,
  Globe2,
  Grid,
  Plus,
  Search,
  Edit2,
  ChevronLeft,
  Trash2,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { Region, Company, EstateLocation, EstateBlock } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { toast } from "sonner";

function MasterDataLocationsContent() {
  const {
    regions,
    companies,
    locations,
    blocks,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataRegion,
    updateMasterDataRegion,
    deleteMasterDataRegion,
    addMasterDataCompany,
    updateMasterDataCompany,
    deleteMasterDataCompany,
    addMasterDataLocation,
    updateMasterDataLocation,
    deleteMasterDataLocation,
    addMasterDataBlock,
    updateMasterDataBlock,
    deleteMasterDataBlock,
  } = useAppState();

  const searchParams = useSearchParams();
  const tabParam = searchParams?.get("tab");

  const [activeTab, setActiveTab] = useState<"estates" | "companies" | "regions" | "blocks">(
    tabParam === "companies" || tabParam === "regions" || tabParam === "blocks"
      ? tabParam
      : "estates"
  );

  useEffect(() => {
    if (tabParam && ["estates", "companies", "regions", "blocks"].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }
  }, [tabParam]);
  const [search, setSearch] = useState("");

  // Loading & Delete confirmation states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "estate" | "company" | "region" | "block";
    id: string;
    name: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filters for Kebun tab
  const [estateRegionFilter, setEstateRegionFilter] = useState("ALL");
  const [estateCompanyFilter, setEstateCompanyFilter] = useState("ALL");

  // Filter for Blok tab
  const [blockEstateFilter, setBlockEstateFilter] = useState("ALL");

  // Dialog States
  const [estateDialogOpen, setEstateDialogOpen] = useState(false);
  const [editingEstate, setEditingItem] = useState<EstateLocation | null>(null);
  const [estateCode, setEstateCode] = useState("");
  const [estateName, setEstateName] = useState("");
  const [estateCompanyId, setEstateCompanyId] = useState("");
  const [estateRegionId, setEstateRegionId] = useState("");
  const [estateDistrict, setEstateDistrict] = useState("");
  const [estateHectares, setEstateHectares] = useState<number>(3000);

  const [companyDialogOpen, setCompanyDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [companyCode, setCompanyCode] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyNpwp, setCompanyNpwp] = useState("");

  const [regionDialogOpen, setRegionDialogOpen] = useState(false);
  const [editingRegion, setEditingRegion] = useState<Region | null>(null);
  const [regionCode, setRegionCode] = useState("");
  const [regionName, setRegionName] = useState("");
  const [regionDesc, setRegionDesc] = useState("");

  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<EstateBlock | null>(null);
  const [blockEstateId, setBlockEstateId] = useState("");
  const [blockCode, setBlockCode] = useState("");
  const [blockName, setBlockName] = useState("");
  const [blockAfdeling, setBlockAfdeling] = useState("Afdeling I");
  const [blockCropType, setBlockCropType] = useState("Kelapa Sawit");
  const [blockPlantingYear, setBlockPlantingYear] = useState<number>(2016);
  const [blockHectares, setBlockHectares] = useState<number>(40);

  // Helper maps for quick lookup
  const companyMap = useMemo(() => {
    return new Map(companies.map((c) => [c.id, c]));
  }, [companies]);

  const regionMap = useMemo(() => {
    return new Map(regions.map((r) => [r.id, r]));
  }, [regions]);

  const estateMap = useMemo(() => {
    return new Map(locations.map((l) => [l.id, l]));
  }, [locations]);

  // Statistics per Company
  const companyStats = useMemo(() => {
    const stats: Record<string, { estateCount: number; totalHa: number; regionIds: Set<string> }> = {};
    companies.forEach((c) => {
      stats[c.id] = { estateCount: 0, totalHa: 0, regionIds: new Set() };
    });
    locations.forEach((loc) => {
      if (stats[loc.companyId]) {
        stats[loc.companyId].estateCount += 1;
        stats[loc.companyId].totalHa += loc.hectares;
        if (loc.regionId) stats[loc.companyId].regionIds.add(loc.regionId);
      }
    });
    return stats;
  }, [companies, locations]);

  // Statistics per Region
  const regionStats = useMemo(() => {
    const stats: Record<string, { estateCount: number; totalHa: number; companyIds: Set<string> }> = {};
    regions.forEach((r) => {
      stats[r.id] = { estateCount: 0, totalHa: 0, companyIds: new Set() };
    });
    locations.forEach((loc) => {
      if (stats[loc.regionId]) {
        stats[loc.regionId].estateCount += 1;
        stats[loc.regionId].totalHa += loc.hectares;
        if (loc.companyId) stats[loc.regionId].companyIds.add(loc.companyId);
      }
    });
    return stats;
  }, [regions, locations]);

  // Block count per estate
  const blockCountByEstate = useMemo(() => {
    const map: Record<string, number> = {};
    blocks.forEach((b) => {
      map[b.estateId] = (map[b.estateId] || 0) + 1;
    });
    return map;
  }, [blocks]);

  // Filtered Estates
  const filteredEstates = useMemo(() => {
    return locations.filter((loc) => {
      const q = search.toLowerCase();
      const comp = companyMap.get(loc.companyId)?.name || "";
      const reg = regionMap.get(loc.regionId)?.name || loc.region || "";

      const matchSearch =
        loc.code.toLowerCase().includes(q) ||
        loc.name.toLowerCase().includes(q) ||
        loc.district.toLowerCase().includes(q) ||
        comp.toLowerCase().includes(q) ||
        reg.toLowerCase().includes(q);

      const matchRegion = estateRegionFilter === "ALL" || loc.regionId === estateRegionFilter;
      const matchCompany = estateCompanyFilter === "ALL" || loc.companyId === estateCompanyFilter;

      return matchSearch && matchRegion && matchCompany;
    });
  }, [locations, search, estateRegionFilter, estateCompanyFilter, companyMap, regionMap]);

  // Filtered Companies
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      const q = search.toLowerCase();
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.npwp && c.npwp.toLowerCase().includes(q))
      );
    });
  }, [companies, search]);

  // Filtered Regions
  const filteredRegions = useMemo(() => {
    return regions.filter((r) => {
      const q = search.toLowerCase();
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q))
      );
    });
  }, [regions, search]);

  // Filtered Blocks
  const filteredBlocks = useMemo(() => {
    return blocks.filter((b) => {
      const q = search.toLowerCase();
      const est = estateMap.get(b.estateId)?.name || "";
      const matchSearch =
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.afdeling.toLowerCase().includes(q) ||
        est.toLowerCase().includes(q);

      const matchEstate = blockEstateFilter === "ALL" || b.estateId === blockEstateFilter;
      return matchSearch && matchEstate;
    });
  }, [blocks, search, blockEstateFilter, estateMap]);

  // --- Handlers Kebun (Estate) ---
  const handleOpenAddEstate = () => {
    setEditingItem(null);
    setEstateCode(`KBN-0${locations.length + 1}`);
    setEstateName("");
    setEstateCompanyId(companies[0]?.id || "");
    setEstateRegionId(regions[0]?.id || "");
    setEstateDistrict("Asahan");
    setEstateHectares(3500);
    setEstateDialogOpen(true);
  };

  const handleOpenEditEstate = (loc: EstateLocation) => {
    setEditingItem(loc);
    setEstateCode(loc.code);
    setEstateName(loc.name);
    setEstateCompanyId(loc.companyId || companies[0]?.id || "");
    setEstateRegionId(loc.regionId || regions[0]?.id || "");
    setEstateDistrict(loc.district);
    setEstateHectares(loc.hectares);
    setEstateDialogOpen(true);
  };

  const handleSaveEstate = async () => {
    if (!estateCode.trim() || !estateName.trim()) {
      toast.error("Kode dan nama kebun wajib diisi");
      return;
    }
    if (!estateCompanyId) {
      toast.error("Perusahaan (PT) wajib dipilih");
      return;
    }
    if (!estateRegionId) {
      toast.error("Wilayah (Region) wajib dipilih");
      return;
    }

    const reg = regionMap.get(estateRegionId);
    setIsSubmitting(true);

    try {
      if (editingEstate) {
        const ok = await updateMasterDataLocation(editingEstate.id, {
          code: estateCode.trim(),
          name: estateName.trim(),
          companyId: estateCompanyId,
          regionId: estateRegionId,
          district: estateDistrict.trim(),
          region: reg?.name || "Sumatera Utara",
          hectares: Number(estateHectares) || 0,
        });
        if (ok) {
          toast.success("Data kebun berhasil diperbarui!");
          setEstateDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataLocation({
          code: estateCode.trim(),
          name: estateName.trim(),
          companyId: estateCompanyId,
          regionId: estateRegionId,
          district: estateDistrict.trim(),
          region: reg?.name || "Sumatera Utara",
          hectares: Number(estateHectares) || 0,
          status: "Active",
        });
        if (ok) {
          toast.success("Kebun baru berhasil ditambahkan!");
          setEstateDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleEstateStatus = async (loc: EstateLocation) => {
    setTogglingId(loc.id);
    try {
      const newStatus = loc.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataLocation(loc.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status ${loc.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  // --- Handlers Perusahaan (Company) ---
  const handleOpenAddCompany = () => {
    setEditingCompany(null);
    setCompanyCode(`CMP-0${companies.length + 1}`);
    setCompanyName("");
    setCompanyNpwp("");
    setCompanyDialogOpen(true);
  };

  const handleOpenEditCompany = (cmp: Company) => {
    setEditingCompany(cmp);
    setCompanyCode(cmp.code);
    setCompanyName(cmp.name);
    setCompanyNpwp(cmp.npwp || "");
    setCompanyDialogOpen(true);
  };

  const handleSaveCompany = async () => {
    if (!companyCode.trim() || !companyName.trim()) {
      toast.error("Kode dan nama perusahaan wajib diisi");
      return;
    }
    setIsSubmitting(true);

    try {
      if (editingCompany) {
        const ok = await updateMasterDataCompany(editingCompany.id, {
          code: companyCode.trim(),
          name: companyName.trim(),
          npwp: companyNpwp.trim() || undefined,
        });
        if (ok) {
          toast.success("Data perusahaan berhasil diperbarui!");
          setCompanyDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataCompany({
          code: companyCode.trim(),
          name: companyName.trim(),
          npwp: companyNpwp.trim() || undefined,
          status: "Active",
        });
        if (ok) {
          toast.success("Perusahaan baru berhasil ditambahkan!");
          setCompanyDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleCompanyStatus = async (cmp: Company) => {
    setTogglingId(cmp.id);
    try {
      const newStatus = cmp.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataCompany(cmp.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status ${cmp.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  // --- Handlers Wilayah (Region) ---
  const handleOpenAddRegion = () => {
    setEditingRegion(null);
    setRegionCode(`REG-0${regions.length + 1}`);
    setRegionName("");
    setRegionDesc("");
    setRegionDialogOpen(true);
  };

  const handleOpenEditRegion = (reg: Region) => {
    setEditingRegion(reg);
    setRegionCode(reg.code);
    setRegionName(reg.name);
    setRegionDesc(reg.description || "");
    setRegionDialogOpen(true);
  };

  const handleSaveRegion = async () => {
    if (!regionCode.trim() || !regionName.trim()) {
      toast.error("Kode dan nama wilayah wajib diisi");
      return;
    }
    setIsSubmitting(true);

    try {
      if (editingRegion) {
        const ok = await updateMasterDataRegion(editingRegion.id, {
          code: regionCode.trim(),
          name: regionName.trim(),
          description: regionDesc.trim() || undefined,
        });
        if (ok) {
          toast.success("Data wilayah berhasil diperbarui!");
          setRegionDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataRegion({
          code: regionCode.trim(),
          name: regionName.trim(),
          description: regionDesc.trim() || undefined,
          status: "Active",
        });
        if (ok) {
          toast.success("Wilayah baru berhasil ditambahkan!");
          setRegionDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleRegionStatus = async (reg: Region) => {
    setTogglingId(reg.id);
    try {
      const newStatus = reg.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataRegion(reg.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status ${reg.name} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  // --- Handlers Blok (Block) ---
  const handleOpenAddBlock = () => {
    setEditingBlock(null);
    setBlockEstateId(locations[0]?.id || "");
    setBlockCode(`BLK-${Date.now().toString().slice(-4)}`);
    setBlockName("");
    setBlockAfdeling("Afdeling I");
    setBlockCropType("Kelapa Sawit");
    setBlockPlantingYear(2018);
    setBlockHectares(35);
    setBlockDialogOpen(true);
  };

  const handleOpenEditBlock = (blk: EstateBlock) => {
    setEditingBlock(blk);
    setBlockEstateId(blk.estateId);
    setBlockCode(blk.code);
    setBlockName(blk.name);
    setBlockAfdeling(blk.afdeling);
    setBlockCropType(blk.cropType);
    setBlockPlantingYear(blk.plantingYear);
    setBlockHectares(blk.hectares);
    setBlockDialogOpen(true);
  };

  const handleSaveBlock = async () => {
    if (!blockCode.trim() || !blockName.trim() || !blockEstateId) {
      toast.error("Kebun, kode blok, dan nama blok wajib diisi");
      return;
    }
    setIsSubmitting(true);

    try {
      if (editingBlock) {
        const ok = await updateMasterDataBlock(editingBlock.id, {
          estateId: blockEstateId,
          code: blockCode.trim(),
          name: blockName.trim(),
          afdeling: blockAfdeling.trim(),
          cropType: blockCropType.trim(),
          plantingYear: Number(blockPlantingYear) || new Date().getFullYear(),
          hectares: Number(blockHectares) || 0,
        });
        if (ok) {
          toast.success("Data blok berhasil diperbarui!");
          setBlockDialogOpen(false);
        }
      } else {
        const ok = await addMasterDataBlock({
          estateId: blockEstateId,
          code: blockCode.trim(),
          name: blockName.trim(),
          afdeling: blockAfdeling.trim(),
          cropType: blockCropType.trim(),
          plantingYear: Number(blockPlantingYear) || new Date().getFullYear(),
          hectares: Number(blockHectares) || 0,
          status: "Active",
        });
        if (ok) {
          toast.success("Blok baru berhasil ditambahkan!");
          setBlockDialogOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleBlockStatus = async (blk: EstateBlock) => {
    setTogglingId(blk.id);
    try {
      const newStatus = blk.status === "Active" ? "Inactive" : "Active";
      const ok = await updateMasterDataBlock(blk.id, { status: newStatus });
      if (ok) {
        toast.success(
          `Status ${blk.code} diubah menjadi ${newStatus === "Active" ? "Aktif" : "Nonaktif"}`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  // --- Handler Konfirmasi Hapus ---
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      let ok = false;
      if (deleteTarget.type === "estate") {
        ok = await deleteMasterDataLocation(deleteTarget.id);
      } else if (deleteTarget.type === "company") {
        ok = await deleteMasterDataCompany(deleteTarget.id);
      } else if (deleteTarget.type === "region") {
        ok = await deleteMasterDataRegion(deleteTarget.id);
      } else if (deleteTarget.type === "block") {
        ok = await deleteMasterDataBlock(deleteTarget.id);
      }

      if (ok) {
        toast.success(`Data ${deleteTarget.name} berhasil dihapus!`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const estateColumns: CompactColumn<EstateLocation>[] = [
    {
      key: "code",
      header: "Kode Kebun",
      width: "105px",
      accessor: (loc) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {loc.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Kebun",
      width: "170px",
      accessor: (loc) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">{loc.name}</span>
      ),
    },
    {
      key: "company",
      header: "Perusahaan (PT)",
      width: "190px",
      accessor: (loc) => {
        const comp = companyMap.get(loc.companyId);
        return (
          <span className="font-medium text-ink-primary whitespace-nowrap">
            {comp ? comp.name : "-"}
          </span>
        );
      },
    },
    {
      key: "region",
      header: "Wilayah Operasional",
      width: "165px",
      accessor: (loc) => {
        const reg = regionMap.get(loc.regionId);
        return (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-brand-subtle text-brand-subtle-text border border-brand-border whitespace-nowrap">
            {reg ? reg.name : loc.region || "-"}
          </span>
        );
      },
    },
    {
      key: "district",
      header: "Distrik",
      width: "110px",
      accessor: (loc) => (
        <span className="text-ink-secondary whitespace-nowrap">{loc.district}</span>
      ),
    },
    {
      key: "hectares",
      header: "Luas (Ha)",
      align: "right",
      numeric: true,
      width: "105px",
      accessor: (loc) => (
        <span className="font-mono tabular-nums font-medium text-ink-primary whitespace-nowrap">
          {loc.hectares.toLocaleString("id-ID")} Ha
        </span>
      ),
    },
    {
      key: "blocks",
      header: "Blok",
      align: "center",
      width: "85px",
      accessor: (loc) => (
        <span className="font-mono tabular-nums text-ink-secondary whitespace-nowrap">
          {blockCountByEstate[loc.id] || 0} Blok
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "90px",
      accessor: (loc) => <StatusPill status={loc.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "105px",
      accessor: (loc) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(loc.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "185px",
      accessor: (loc) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEditEstate(loc)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === loc.id}
            onClick={() => handleToggleEstateStatus(loc)}
            className={`h-7 text-xs px-2 ${
              loc.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {loc.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus kebun ${loc.name}`}
            onClick={() => setDeleteTarget({ type: "estate", id: loc.id, name: loc.name })}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
            title="Hapus Kebun"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <span className="text-[11px] text-ink-muted">Hanya baca</span>
      ),
    },
  ];

  const companyColumns: CompactColumn<Company>[] = [
    {
      key: "code",
      header: "Kode PT",
      width: "115px",
      accessor: (c) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {c.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Perusahaan / Entitas",
      width: "220px",
      accessor: (c) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">{c.name}</span>
      ),
    },
    {
      key: "npwp",
      header: "Nomor NPWP",
      width: "170px",
      accessor: (c) => (
        <span className="font-mono tabular-nums text-ink-secondary whitespace-nowrap">
          {c.npwp || "-"}
        </span>
      ),
    },
    {
      key: "coverage",
      header: "Wilayah Operasional (Coverage)",
      accessor: (c) => {
        const stat = companyStats[c.id] || { estateCount: 0, totalHa: 0, regionIds: new Set() };
        const regionIdsArr = Array.from(stat.regionIds);
        return (
          <div className="flex flex-wrap items-center gap-1 py-0.5">
            {regionIdsArr.length === 0 ? (
              <span className="text-ink-muted text-[11px] italic">
                Belum ada kebun terdaftar
              </span>
            ) : (
              regionIdsArr.map((regId) => {
                const r = regionMap.get(regId);
                return (
                  <span
                    key={regId}
                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-status-info-bg text-status-info-text border border-status-info-border"
                  >
                    {r ? r.name : regId}
                  </span>
                );
              })
            )}
            {regionIdsArr.length > 1 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                Multi-Region ({regionIdsArr.length})
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "estateCount",
      header: "Jumlah Kebun",
      align: "center",
      width: "110px",
      accessor: (c) => {
        const stat = companyStats[c.id] || { estateCount: 0, totalHa: 0, regionIds: new Set() };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.estateCount} Kebun
          </span>
        );
      },
    },
    {
      key: "totalHa",
      header: "Total Luas (Ha)",
      align: "right",
      numeric: true,
      width: "120px",
      accessor: (c) => {
        const stat = companyStats[c.id] || { estateCount: 0, totalHa: 0, regionIds: new Set() };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.totalHa.toLocaleString("id-ID")} Ha
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "90px",
      accessor: (c) => <StatusPill status={c.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "185px",
      accessor: (c) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEditCompany(c)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === c.id}
            onClick={() => handleToggleCompanyStatus(c)}
            className={`h-7 text-xs px-2 ${
              c.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {c.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus perusahaan ${c.name}`}
            onClick={() => setDeleteTarget({ type: "company", id: c.id, name: c.name })}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
            title="Hapus Perusahaan"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <span className="text-[11px] text-ink-muted">Hanya baca</span>
      ),
    },
  ];

  const regionColumns: CompactColumn<Region>[] = [
    {
      key: "code",
      header: "Kode Wilayah",
      width: "115px",
      accessor: (r) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {r.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Wilayah (Region)",
      width: "200px",
      accessor: (r) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">{r.name}</span>
      ),
    },
    {
      key: "description",
      header: "Deskripsi / Cakupan Operasional",
      accessor: (r) => (
        <span className="text-ink-secondary">{r.description || "-"}</span>
      ),
    },
    {
      key: "companies",
      header: "Perusahaan Aktif",
      width: "190px",
      accessor: (r) => {
        const stat = regionStats[r.id] || { estateCount: 0, totalHa: 0, companyIds: new Set() };
        const compIdsArr = Array.from(stat.companyIds);
        return (
          <div className="flex flex-wrap items-center gap-1 py-0.5">
            {compIdsArr.length === 0 ? (
              <span className="text-ink-muted text-[11px] italic">Belum ada PT</span>
            ) : (
              compIdsArr.map((cid) => {
                const c = companyMap.get(cid);
                return (
                  <span
                    key={cid}
                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-medium bg-brand-subtle text-brand-subtle-text border border-brand-border"
                  >
                    {c ? c.code : cid}
                  </span>
                );
              })
            )}
          </div>
        );
      },
    },
    {
      key: "estateCount",
      header: "Jumlah Kebun",
      align: "center",
      width: "110px",
      accessor: (r) => {
        const stat = regionStats[r.id] || { estateCount: 0, totalHa: 0, companyIds: new Set() };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.estateCount} Kebun
          </span>
        );
      },
    },
    {
      key: "totalHa",
      header: "Total Luas (Ha)",
      align: "right",
      numeric: true,
      width: "120px",
      accessor: (r) => {
        const stat = regionStats[r.id] || { estateCount: 0, totalHa: 0, companyIds: new Set() };
        return (
          <span className="font-mono tabular-nums font-medium whitespace-nowrap text-ink-primary">
            {stat.totalHa.toLocaleString("id-ID")} Ha
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "90px",
      accessor: (r) => <StatusPill status={r.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "185px",
      accessor: (r) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEditRegion(r)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === r.id}
            onClick={() => handleToggleRegionStatus(r)}
            className={`h-7 text-xs px-2 ${
              r.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {r.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus wilayah ${r.name}`}
            onClick={() => setDeleteTarget({ type: "region", id: r.id, name: r.name })}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
            title="Hapus Wilayah"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <span className="text-[11px] text-ink-muted">Hanya baca</span>
      ),
    },
  ];

  const blockColumns: CompactColumn<EstateBlock>[] = [
    {
      key: "code",
      header: "Kode Blok",
      width: "120px",
      accessor: (blk) => (
        <span className="font-mono tabular-nums font-bold text-ink-primary whitespace-nowrap">
          {blk.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama / Petak",
      width: "170px",
      accessor: (blk) => (
        <span className="font-semibold text-ink-primary whitespace-nowrap">{blk.name}</span>
      ),
    },
    {
      key: "estate",
      header: "Kebun Induk (Estate)",
      width: "170px",
      accessor: (blk) => {
        const est = estateMap.get(blk.estateId);
        return (
          <span className="font-medium text-ink-primary whitespace-nowrap">
            {est ? est.name : "-"}
          </span>
        );
      },
    },
    {
      key: "afdeling",
      header: "Afdeling",
      width: "110px",
      accessor: (blk) => (
        <span className="text-ink-secondary font-medium whitespace-nowrap">{blk.afdeling}</span>
      ),
    },
    {
      key: "cropType",
      header: "Komoditas",
      width: "110px",
      accessor: (blk) => (
        <span className="text-ink-secondary whitespace-nowrap">{blk.cropType}</span>
      ),
    },
    {
      key: "plantingYear",
      header: "Tahun Tanam",
      align: "center",
      width: "105px",
      accessor: (blk) => (
        <span className="font-mono tabular-nums text-ink-primary whitespace-nowrap">
          {blk.plantingYear}
        </span>
      ),
    },
    {
      key: "hectares",
      header: "Luas (Ha)",
      align: "right",
      numeric: true,
      width: "100px",
      accessor: (blk) => (
        <span className="font-mono tabular-nums font-medium text-ink-primary whitespace-nowrap">
          {blk.hectares.toLocaleString("id-ID")} Ha
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "90px",
      accessor: (blk) => <StatusPill status={blk.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "185px",
      accessor: (blk) => canManageSystem ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenEditBlock(blk)}
            className="h-7 text-xs px-2"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={togglingId === blk.id}
            onClick={() => handleToggleBlockStatus(blk)}
            className={`h-7 text-xs px-2 ${
              blk.status === "Active"
                ? "text-status-warning-text hover:bg-status-warning-bg"
                : "text-status-success-text hover:bg-status-success-bg"
            }`}
          >
            {blk.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus blok ${blk.name}`}
            onClick={() => setDeleteTarget({ type: "block", id: blk.id, name: blk.name })}
            className="h-7 text-xs px-2 text-status-danger-text hover:bg-status-danger-bg"
            title="Hapus Blok"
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
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kembali ke Master Data Hub
          </Link>
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Struktur Organisasi &amp; Lokasi Kebun
          </h1>
          <p className="text-xs text-ink-secondary">
            Pengelolaan hierarki Wilayah (Region) &rarr; Perusahaan (Company) &rarr; Kebun (Estate) &rarr; Blok (Block) dengan dukungan Multi-Region Company.
          </p>
        </div>

        {/* Action Button based on active tab */}
        {canManageSystem && (
          <div>
            {activeTab === "estates" && (
              <Button size="sm" onClick={handleOpenAddEstate} className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Kebun Baru
              </Button>
            )}
            {activeTab === "companies" && (
              <Button size="sm" onClick={handleOpenAddCompany} className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Perusahaan Baru
              </Button>
            )}
            {activeTab === "regions" && (
              <Button size="sm" onClick={handleOpenAddRegion} className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Wilayah Baru
              </Button>
            )}
            {activeTab === "blocks" && (
              <Button size="sm" onClick={handleOpenAddBlock} className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah Blok Kebun
              </Button>
            )}
          </div>
        )}
      </div>

      {!canManageSystem && (
        <div role="status" className="rounded-lg border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info-text">
          Mode baca saja: hanya peran Admin yang dapat menambah, mengubah, atau menghapus Master Data.
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="w-full space-y-4">
        <div className="border-b border-line-subtle bg-surface rounded-t-lg px-2">
          <TabsList variant="view-switcher" className="h-11 w-full justify-start overflow-x-auto">
            <TabsTrigger value="estates" className="gap-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Kebun (Estates)</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {locations.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="companies" className="gap-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Perusahaan (PT)</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {companies.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="regions" className="gap-1.5 text-xs">
              <Globe2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Wilayah (Regions)</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {regions.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="blocks" className="gap-1.5 text-xs">
              <Grid className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Blok Kebun (Blocks)</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {blocks.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: ESTATES (KEBUN) */}
        <TabsContent value="estates" className="mt-0 space-y-4">
          <div className="rounded-lg border border-line bg-surface p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                <Input
                  type="text"
                  aria-label="Cari kebun, kode, atau perusahaan"
                  placeholder="Cari kode, nama kebun, PT..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-8 text-xs"
                />
              </div>

              <SearchableSelect
                value={estateRegionFilter}
                onValueChange={setEstateRegionFilter}
                placeholder="Semua Wilayah"
                searchPlaceholder="Cari wilayah..."
                triggerClassName="h-8 text-xs w-[180px]"
                options={[
                  { value: "ALL", label: "Semua Wilayah" },
                  ...regions.map((r) => ({ value: r.id, label: r.name, subLabel: r.code })),
                ]}
              />

              <SearchableSelect
                value={estateCompanyFilter}
                onValueChange={setEstateCompanyFilter}
                placeholder="Semua Perusahaan"
                searchPlaceholder="Cari perusahaan..."
                triggerClassName="h-8 text-xs w-[200px]"
                options={[
                  { value: "ALL", label: "Semua Perusahaan" },
                  ...companies.map((c) => ({ value: c.id, label: c.name, subLabel: c.code })),
                ]}
              />
            </div>

            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {filteredEstates.length} dari {locations.length} Kebun
            </span>
          </div>

          <CompactTable
            columns={estateColumns}
            data={filteredEstates}
            keyExtractor={(loc) => loc.id}
            density={tableDensity}
            isLoading={isLoading}
            error={loadError}
            onRetry={() => void refreshFromDatabase()}
            emptyState={{
              title: "Tidak ada kebun yang cocok",
              description: "Ubah kata kunci pencarian atau filter wilayah/perusahaan Anda.",
            }}
          />
        </TabsContent>

        {/* TAB 2: COMPANIES (PERUSAHAAN) */}
        <TabsContent value="companies" className="mt-0 space-y-4">
          <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              <Input
                type="text"
                aria-label="Cari kode atau nama perusahaan"
                placeholder="Cari kode atau nama perusahaan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {filteredCompanies.length} Perusahaan Terdaftar
            </span>
          </div>

          <CompactTable
            columns={companyColumns}
            data={filteredCompanies}
            keyExtractor={(c) => c.id}
            density={tableDensity}
            isLoading={isLoading}
            error={loadError}
            onRetry={() => void refreshFromDatabase()}
            emptyState={{
              title: "Tidak ada perusahaan yang cocok",
              description: "Ubah kata kunci pencarian Anda.",
            }}
          />
        </TabsContent>

        {/* TAB 3: REGIONS (WILAYAH) */}
        <TabsContent value="regions" className="mt-0 space-y-4">
          <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              <Input
                type="text"
                aria-label="Cari kode atau nama wilayah"
                placeholder="Cari kode atau nama wilayah..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {filteredRegions.length} Wilayah Operasional
            </span>
          </div>

          <CompactTable
            columns={regionColumns}
            data={filteredRegions}
            keyExtractor={(r) => r.id}
            density={tableDensity}
            isLoading={isLoading}
            error={loadError}
            onRetry={() => void refreshFromDatabase()}
            emptyState={{
              title: "Tidak ada wilayah yang cocok",
              description: "Ubah kata kunci pencarian Anda.",
            }}
          />
        </TabsContent>

        {/* TAB 4: BLOCKS (BLOK KEBUN) */}
        <TabsContent value="blocks" className="mt-0 space-y-4">
          <div className="rounded-lg border border-line bg-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                <Input
                  type="text"
                  aria-label="Cari kode blok, nama, atau afdeling"
                  placeholder="Cari kode blok, nama, afdeling..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-8 text-xs"
                />
              </div>

              <SearchableSelect
                value={blockEstateFilter}
                onValueChange={setBlockEstateFilter}
                placeholder="Semua Kebun Induk"
                searchPlaceholder="Cari kebun..."
                triggerClassName="h-8 text-xs w-[200px]"
                options={[
                  { value: "ALL", label: "Semua Kebun Induk" },
                  ...locations.map((loc) => ({ value: loc.id, label: loc.name, subLabel: loc.code })),
                ]}
              />
            </div>

            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {filteredBlocks.length} dari {blocks.length} Blok Kebun
            </span>
          </div>

          <CompactTable
            columns={blockColumns}
            data={filteredBlocks}
            keyExtractor={(blk) => blk.id}
            density={tableDensity}
            isLoading={isLoading}
            error={loadError}
            onRetry={() => void refreshFromDatabase()}
            emptyState={{
              title: "Tidak ada blok yang cocok",
              description: "Ubah kata kunci pencarian atau filter kebun Anda.",
            }}
          />
        </TabsContent>
      </Tabs>

      {/* DIALOG: KEBUN (ESTATE) */}
      <Dialog open={estateDialogOpen} onOpenChange={setEstateDialogOpen}>
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingEstate ? "Ubah Data Kebun (Estate)" : "Tambah Kebun Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Masukkan identitas kebun, perusahaan pemilik, dan wilayah operasional.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Kode Kebun <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={estateCode}
                  onChange={(e) => setEstateCode(e.target.value)}
                  placeholder="KBN-..."
                  className="h-9 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Luas Hektar (Ha)
                </label>
                <Input
                  type="number"
                  value={estateHectares}
                  onChange={(e) => setEstateHectares(Number(e.target.value))}
                  className="h-9 font-mono tabular-nums text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Nama Kebun (Estate) <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={estateName}
                  onChange={(e) => setEstateName(e.target.value)}
                  placeholder="Contoh: Kebun Sei Silau"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Kabupaten / Distrik
                </label>
                <Input
                  value={estateDistrict}
                  onChange={(e) => setEstateDistrict(e.target.value)}
                  placeholder="Contoh: Asahan"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Perusahaan (PT) <span className="text-status-danger-text">*</span>
                </label>
                <SearchableSelect
                  value={estateCompanyId}
                  onValueChange={setEstateCompanyId}
                  placeholder="Pilih PT..."
                  searchPlaceholder="Cari perusahaan..."
                  triggerClassName="h-9 text-xs"
                  options={companies.map((c) => ({ value: c.id, label: c.name, subLabel: c.code }))}
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-ink-primary block">
                  Wilayah (Region) <span className="text-status-danger-text">*</span>
                </label>
                <SearchableSelect
                  value={estateRegionId}
                  onValueChange={setEstateRegionId}
                  placeholder="Pilih Region..."
                  searchPlaceholder="Cari wilayah..."
                  triggerClassName="h-9 text-xs"
                  options={regions.map((r) => ({ value: r.id, label: r.name, subLabel: r.code }))}
                />
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEstateDialogOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveEstate} disabled={isSubmitting} className="gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Menyimpan...
                </>
              ) : (
                "Simpan Data Kebun"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: PERUSAHAAN (COMPANY) */}
      <Dialog open={companyDialogOpen} onOpenChange={setCompanyDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingCompany ? "Ubah Perusahaan (PT)" : "Tambah Perusahaan Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Entitas badan hukum pemilik aset kebun perkebunan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1 text-xs">
            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Kode Perusahaan <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                placeholder="PTPN4 / CMP-..."
                className="font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nama Perusahaan / PT <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Contoh: PT Perkebunan Nusantara IV (PalmCo)"
              />
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nomor Pokok Wajib Pajak (NPWP)
              </label>
              <Input
                value={companyNpwp}
                onChange={(e) => setCompanyNpwp(e.target.value)}
                placeholder="01.001.234.5-012.000"
                className="font-mono"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setCompanyDialogOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveCompany} disabled={isSubmitting} className="gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Menyimpan...
                </>
              ) : (
                "Simpan Perusahaan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: WILAYAH (REGION) */}
      <Dialog open={regionDialogOpen} onOpenChange={setRegionDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingRegion ? "Ubah Wilayah (Region)" : "Tambah Wilayah Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Divisi operasional wilayah geografis perkebunan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1 text-xs">
            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Kode Wilayah <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={regionCode}
                onChange={(e) => setRegionCode(e.target.value)}
                placeholder="REG-01"
                className="font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nama Wilayah (Region) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                placeholder="Contoh: Region 1 - Sumatera Utara"
              />
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Deskripsi / Cakupan Operasional
              </label>
              <Input
                value={regionDesc}
                onChange={(e) => setRegionDesc(e.target.value)}
                placeholder="Wilayah operasional perkebunan Sumatera Utara & Aceh"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setRegionDialogOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveRegion} disabled={isSubmitting} className="gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Menyimpan...
                </>
              ) : (
                "Simpan Wilayah"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: BLOK KEBUN (BLOCK) */}
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingBlock ? "Ubah Blok Kebun" : "Tambah Blok Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Petak tanam unit kebun terkecil dan tahun tanam.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1 text-xs">
            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Kebun Induk (Estate) <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                value={blockEstateId}
                onValueChange={setBlockEstateId}
                placeholder="Pilih Kebun..."
                searchPlaceholder="Cari kebun..."
                triggerClassName="h-9 text-xs"
                options={locations.map((loc) => ({ value: loc.id, label: loc.name, subLabel: loc.code }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Afdeling <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={blockAfdeling}
                  onChange={(e) => setBlockAfdeling(e.target.value)}
                  placeholder="Afdeling I"
                />
              </div>

              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Kode Blok <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  value={blockCode}
                  onChange={(e) => setBlockCode(e.target.value)}
                  placeholder="BLK-SIL-A01"
                  className="font-mono"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nama / Keterangan Petak <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={blockName}
                onChange={(e) => setBlockName(e.target.value)}
                placeholder="Contoh: Blok A-01 / TM-2015"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Komoditas
                </label>
                <Input
                  value={blockCropType}
                  onChange={(e) => setBlockCropType(e.target.value)}
                  placeholder="Kelapa Sawit"
                />
              </div>

              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Tahun Tanam
                </label>
                <Input
                  type="number"
                  value={blockPlantingYear}
                  onChange={(e) => setBlockPlantingYear(Number(e.target.value))}
                  className="font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="font-semibold text-ink-primary block mb-1">
                  Luas (Ha)
                </label>
                <Input
                  type="number"
                  value={blockHectares}
                  onChange={(e) => setBlockHectares(Number(e.target.value))}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setBlockDialogOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveBlock} disabled={isSubmitting} className="gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Menyimpan...
                </>
              ) : (
                "Simpan Blok Kebun"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG KONFIRMASI HAPUS */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2 text-status-danger-text">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /> Konfirmasi Penghapusan
            </DialogTitle>
            <DialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus{" "}
              {deleteTarget?.type === "estate" && "kebun"}
              {deleteTarget?.type === "company" && "perusahaan"}
              {deleteTarget?.type === "region" && "wilayah"}
              {deleteTarget?.type === "block" && "blok kebun"}{" "}
              <strong className="text-ink-primary">{deleteTarget?.name}</strong>? Tindakan ini tidak dapat
              dibatalkan jika data belum memiliki relasi transaksi.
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
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="gap-1.5"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Menghapus...
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Hapus Permanen
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function MasterDataLocationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[300px] text-xs text-ink-muted">
          Memuat data hierarki lokasi kebun...
        </div>
      }
    >
      <MasterDataLocationsContent />
    </Suspense>
  );
}
