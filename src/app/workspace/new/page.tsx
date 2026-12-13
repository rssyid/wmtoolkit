"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Trash2,
  Calendar,
  AlertCircle,
  FileCheck2,
  Layers,
  Save,
  MapPin,
  Tags,
  FileText,
  Clock,
  Briefcase,
  CheckCircle2,
  ShieldCheck,
  Construction,
  Droplets,
  Sprout,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Card, CardHeader, CardTitle, CardContent, CardFooter, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CurrencyText } from "@/components/shared/currency-text";
import { StatusPill } from "@/components/shared/status-pill";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { WorkItem, ProjectType, ProcurementType, ApprovalLevel, APPROVAL_LEVEL_LABELS } from "@/types";
import { calculateDaysBetween, cn } from "@/lib/utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { findMatchingApprovalTier } from "@/lib/approval-matrix-utils";
import { toast } from "sonner";

const PROJECT_TEMPLATES = [
  {
    id: "road-bridge",
    title: "Jalan dan jembatan kebun",
    icon: Construction,
    categoryName: "Infrastruktur",
    projectType: "Physical Work" as ProjectType,
    defaultName: "Pembangunan jalan poros dan jembatan pelat kebun",
    description: "Pekerjaan perkerasan jalan poros utama, pembuatan parit kiri dan kanan, dan pemasangan jembatan pelat beton.",
    afceValue: 650000000,
    workItems: [
      {
        id: "wi-tmpl-1",
        projectId: "",
        name: "Pembersihan trase dan pengupasan badan jalan",
        type: "Physical" as const,
        weight: 15,
        startDate: "2026-11-01",
        endDate: "2026-11-20",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Pembersihan semak dan perataan tanah dasar",
      },
      {
        id: "wi-tmpl-2",
        projectId: "",
        name: "Penimbunan tanah pilihan dan pemadatan",
        type: "Physical" as const,
        weight: 30,
        startDate: "2026-11-21",
        endDate: "2026-12-20",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Penghamparan lapis per lapis dan pemadatan vibro roller",
      },
      {
        id: "wi-tmpl-3",
        projectId: "",
        name: "Perkerasan base course dan sirtu",
        type: "Physical" as const,
        weight: 30,
        startDate: "2026-12-21",
        endDate: "2027-01-15",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Batu split dan sirtu mutu tinggi",
      },
      {
        id: "wi-tmpl-4",
        projectId: "",
        name: "Konstruksi box culvert dan jembatan pelat",
        type: "Physical" as const,
        weight: 25,
        startDate: "2026-12-01",
        endDate: "2027-01-31",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Pemasangan gorong-gorong dan pelat beton bertulang",
      },
    ],
  },
  {
    id: "water-management",
    title: "Pintu air dan tanggul banjir",
    icon: Droplets,
    categoryName: "Water Management",
    projectType: "Physical Work" as ProjectType,
    defaultName: "Pembangunan pintu klep otomatis dan tanggul pasang surut",
    description: "Pekerjaan tata air kebun, pembuatan tanggul keliling, normalisasi saluran primer, dan pemasangan pintu klep otomatis.",
    afceValue: 480000000,
    workItems: [
      {
        id: "wi-tmpl-1",
        projectId: "",
        name: "Normalisasi saluran kolektor dan penggalian",
        type: "Physical" as const,
        weight: 25,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Ekskavator amfibi saluran primer",
      },
      {
        id: "wi-tmpl-2",
        projectId: "",
        name: "Peninggian dan pemadatan tanggul tanah",
        type: "Physical" as const,
        weight: 30,
        startDate: "2026-11-20",
        endDate: "2026-12-31",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Tanggul penahan luapan air pasang",
      },
      {
        id: "wi-tmpl-3",
        projectId: "",
        name: "Pemasangan pintu klep flap gate otomatis",
        type: "Physical" as const,
        weight: 25,
        startDate: "2026-12-15",
        endDate: "2027-01-20",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Pintu air HDPE atau baja tahan karat",
      },
      {
        id: "wi-tmpl-4",
        projectId: "",
        name: "Pemasangan bronjong batu dan cerucuk",
        type: "Physical" as const,
        weight: 20,
        startDate: "2027-01-01",
        endDate: "2027-01-31",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Proteksi tebing saluran terhadap erosi",
      },
    ],
  },
  {
    id: "replanting",
    title: "Replanting dan land clearing",
    icon: Sprout,
    categoryName: "Agronomi",
    projectType: "Physical Work" as ProjectType,
    defaultName: "Peremajaan sawit (replanting) dan tanam baru",
    description: "Pekerjaan penumbangan sawit tua (chipping), pengolahan tanah, pembuatan rorak, dan penanaman bibit kelapa sawit unggul.",
    afceValue: 850000000,
    workItems: [
      {
        id: "wi-tmpl-1",
        projectId: "",
        name: "Tumbang, chipping, dan rencek batang tua",
        type: "Physical" as const,
        weight: 30,
        startDate: "2026-11-01",
        endDate: "2026-12-15",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Pemberantasan sarang kumbang tanduk",
      },
      {
        id: "wi-tmpl-2",
        projectId: "",
        name: "Pembuatan lubang tanam, rorak, dan terasering",
        type: "Physical" as const,
        weight: 25,
        startDate: "2026-12-01",
        endDate: "2027-01-15",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Konservasi tanah dan air",
      },
      {
        id: "wi-tmpl-3",
        projectId: "",
        name: "Penanaman kacangan penutup tanah (LCC)",
        type: "Physical" as const,
        weight: 20,
        startDate: "2026-12-15",
        endDate: "2027-01-31",
        procurementType: "Tender" as const,
        progressMode: "Weekly" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Supporting Materials" as const,
        notes: "Mucuna bracteata",
      },
      {
        id: "wi-tmpl-4",
        projectId: "",
        name: "Distribusi dan penanaman bibit sawit utama",
        type: "Physical" as const,
        weight: 25,
        startDate: "2027-01-10",
        endDate: "2027-02-15",
        procurementType: "Tender" as const,
        progressMode: "Daily" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Physical Execution" as const,
        notes: "Bibit bersertifikat Pusat Penelitian Kelapa Sawit",
      },
    ],
  },
  {
    id: "procurement-only",
    title: "Pengadaan material sipil",
    icon: Wrench,
    categoryName: "Pengadaan Barang",
    projectType: "Material Purchase" as ProjectType,
    defaultName: "Pengadaan material konstruksi gorong-gorong dan batu",
    description: "Pengadaan langsung material batu pecah, semen, pipa gorong-gorong baja gelombang (Armco), dan kawat bronjong pabrikan.",
    afceValue: 320000000,
    workItems: [
      {
        id: "wi-tmpl-1",
        projectId: "",
        name: "Pengadaan semen portland dan pasir cor",
        type: "Material" as const,
        weight: 35,
        startDate: "2026-11-01",
        endDate: "2026-12-15",
        procurementType: "Purchase" as const,
        progressMode: "Weekly" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Supporting Materials" as const,
        notes: "Standar SNI untuk struktur beton",
      },
      {
        id: "wi-tmpl-2",
        projectId: "",
        name: "Pengadaan pipa baja gelombang (Armco Culvert)",
        type: "Material" as const,
        weight: 40,
        startDate: "2026-11-15",
        endDate: "2027-01-15",
        procurementType: "Purchase" as const,
        progressMode: "Weekly" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Supporting Materials" as const,
        notes: "Gorong-gorong diameter 120 cm sampai 150 cm",
      },
      {
        id: "wi-tmpl-3",
        projectId: "",
        name: "Pengadaan kawat bronjong pabrikasi galvanis",
        type: "Material" as const,
        weight: 25,
        startDate: "2026-12-01",
        endDate: "2027-01-31",
        procurementType: "Purchase" as const,
        progressMode: "Weekly" as const,
        progress: 0,
        status: "Planned" as const,
        phase: "Supporting Materials" as const,
        notes: "Kawat anyaman mesin berlapis seng tebal",
      },
    ],
  },
];

// Circular Progress Component (Compact, without overflow)
function CircularProgressRing({ currentStep, totalSteps = 4 }: { currentStep: number; totalSteps?: number }) {
  const percentage = Math.round((currentStep / totalSteps) * 100);
  const radius = 18;
  const circumference = 2 * Math.PI * radius; // ~113.097
  const strokeOffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0 w-11 h-11">
      <svg
        className="w-11 h-11 shrink-0 -rotate-90"
        viewBox="0 0 44 44"
        width={44}
        height={44}
        aria-hidden="true"
      >
        <circle
          cx="22"
          cy="22"
          r={radius}
          stroke="currentColor"
          strokeWidth="3.5"
          className="text-line-subtle"
          fill="transparent"
        />
        <circle
          cx="22"
          cy="22"
          r={radius}
          stroke="currentColor"
          strokeWidth="3.5"
          className="text-brand transition-[stroke-dashoffset] duration-150 ease-out"
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={strokeOffset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] font-bold font-mono tabular-nums text-ink-primary leading-none">
          {percentage}%
        </span>
        <span className="text-[8px] text-ink-muted leading-none mt-0.5 font-medium tabular-nums">
          {currentStep}/{totalSteps}
        </span>
      </div>
    </div>
  );
}

export default function AddProjectWizard() {
  const router = useRouter();
  const { isLoading, canEditProjects, hasCompanyAccess, activeUserId } = useUserUiState();
  const { projects, addProject } = useProjectsWorkflowState();
  const {
    regions,
    companies,
    locations,
    blocks,
    users,
    projectCategories,
    approvalMatrix,
  } = useMasterDataState();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const todayStr = React.useMemo(() => getTodayWibDateKey(), []);
  const defaultEndStr = React.useMemo(
    () => getTodayWibDateKey(new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)),
    []
  );

  // Step 1: Basic Information & Classification
  const [code, setCode] = useState(`PRJ-${new Date().getFullYear()}-${String(projects.length + 1).padStart(3, "0")}`);
  const codeEditedRef = React.useRef(false);
  const afceEditedRef = React.useRef(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("Physical Work");
  const [picId, setPicId] = useState("");
  const [description, setDescription] = useState("");

  // Hierarchy Lokasi: Wilayah & Perusahaan
  const [regionId, setRegionId] = useState("");
  const [companyId, setCompanyId] = useState("");

  // Multi-Select Kebun (Estate) & Blok Tanam (2 atau lebih)
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>(["all"]);
  const [estatePopoverOpen, setEstatePopoverOpen] = useState(false);
  const [blockPopoverOpen, setBlockPopoverOpen] = useState(false);

  // Inisiasi Dokumen AFCE
  const [newAfceNumber, setNewAfceNumber] = useState(
    `AFCE-${new Date().getFullYear()}-0${120 + projects.length}`
  );
  const [newAfceValue, setNewAfceValue] = useState<number>(350000000);
  const [newSapDocNumber, setNewSapDocNumber] = useState("");
  const [newAfceStatus, setNewAfceStatus] = useState<"Pending Approval" | "Draft">("Pending Approval");
  const [afceDate, setAfceDate] = useState(() => getTodayWibDateKey());

  // Sinkronkan urutan kode proyek & nomor AFCE setelah data awal selesai dimuat
  React.useEffect(() => {
    if (isLoading) return;
    const yr = new Date().getFullYear();
    if (!codeEditedRef.current) {
      let nextSeq = projects.length + 1;
      let candidate = `PRJ-${yr}-${String(nextSeq).padStart(3, "0")}`;
      while (projects.some((p) => p.code.toLowerCase() === candidate.toLowerCase())) {
        nextSeq += 1;
        candidate = `PRJ-${yr}-${String(nextSeq).padStart(3, "0")}`;
      }
      setCode(candidate);
    }
    if (!afceEditedRef.current) {
      setNewAfceNumber(`AFCE-${yr}-0${120 + projects.length}`);
    }
  }, [isLoading, projects]);

  // Dynamic Approval Matrix Preview based on nominal AFCE
  const matchedTier = findMatchingApprovalTier(newAfceValue, approvalMatrix);
  const activeCodes = (matchedTier?.levels.filter(Boolean) as ApprovalLevel[]) || ["WM"];

  // Step 2: Schedule & Baseline
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(defaultEndStr);
  const [scheduleNotes, setScheduleNotes] = useState("");
  const [unitCountInput, setUnitCountInput] = useState("");
  const [poDeadlineDate, setPoDeadlineDate] = useState("");
  const [materialDeadlineDate, setMaterialDeadlineDate] = useState("");

  // Sinkronkan nilai awal setelah Master Data dimuat dari PostgreSQL
  useEffect(() => {
    if (isLoading) return;
    if (!regionId && regions.length > 0) {
      const firstReg = regions[0].id;
      setRegionId(firstReg);
      const firstComp =
        companies.find((c) =>
          locations.some((loc) => loc.regionId === firstReg && loc.companyId === c.id)
        )?.id || companies[0]?.id || "";
      if (firstComp) {
        setCompanyId(firstComp);
        const firstLoc =
          locations.find((loc) => loc.regionId === firstReg && loc.companyId === firstComp)?.id ||
          locations[0]?.id;
        if (firstLoc && selectedLocationIds.length === 0) {
          setSelectedLocationIds([firstLoc]);
        }
      }
    }
    if (!categoryId && projectCategories.length > 0) {
      setCategoryId(projectCategories[0].id);
    }
    if (!picId) {
      const defaultPic =
        activeUserId ||
        users.find((u) => u.status === "Active" && (u.role === "PIC" || u.role === "ADMIN"))?.id ||
        "";
      if (defaultPic) setPicId(defaultPic);
    }
  }, [
    isLoading,
    regionId,
    categoryId,
    picId,
    selectedLocationIds.length,
    regions,
    companies,
    locations,
    projectCategories,
    users,
    activeUserId,
  ]);

  // Step 3: Work Items
  const [workItems, setWorkItems] = useState<WorkItem[]>(() => [
    {
      id: "wi-new-1",
      projectId: "",
      name: "Pekerjaan persiapan dan konstruksi sipil",
      type: "Physical",
      weight: 60,
      startDate: todayStr,
      endDate: defaultEndStr,
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 0,
      status: "Planned",
      phase: "Physical Execution",
      notes: "Fondasi dan struktur utama",
    },
    {
      id: "wi-new-2",
      projectId: "",
      name: "Pengadaan material dan komponen mekanikal",
      type: "Material",
      weight: 40,
      startDate: todayStr,
      endDate: defaultEndStr,
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 0,
      status: "Planned",
      phase: "Supporting Materials",
      notes: "Material pendukung dari vendor",
    },
  ]);

  // Preset Template Proyek Sawit (Isi Cepat 1-Klik)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  const applyTemplate = (tmpl: (typeof PROJECT_TEMPLATES)[0]) => {
    setSelectedTemplateId(tmpl.id);
    setName(tmpl.defaultName);
    setDescription(tmpl.description);
    setProjectType(tmpl.projectType);
    setNewAfceValue(tmpl.afceValue);
    setWorkItems(
      tmpl.workItems.map((wi) => ({
        ...wi,
        startDate,
        endDate,
      }))
    );
    if (projectCategories.length > 0) {
      const matchCat = projectCategories.find((c) =>
        c.name.toLowerCase().includes(tmpl.categoryName.toLowerCase())
      );
      if (matchCat) setCategoryId(matchCat.id);
    }
    toast.success(`Templat "${tmpl.title}" sudah diterapkan.`);
  };

  // Inline errors state
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Cascading filters: Strict dependencies (Zero-fallback)
  // 1. Companies operating in the selected Region
  const availableCompanies = React.useMemo(() => {
    if (!regionId) return [];
    return companies.filter((c) =>
      locations.some((loc) => loc.companyId === c.id && loc.regionId === regionId)
    );
  }, [companies, locations, regionId]);

  // 2. Estates belonging strictly to the selected Region & Company
  const availableEstates = React.useMemo(() => {
    if (!regionId || !companyId) return [];
    return locations.filter(
      (loc) => loc.regionId === regionId && loc.companyId === companyId
    );
  }, [locations, regionId, companyId]);

  // 3. Blocks belonging to ALL selected estates
  const availableBlocks = React.useMemo(() => {
    if (selectedLocationIds.length === 0) return [];
    return blocks.filter((b) => selectedLocationIds.includes(b.estateId));
  }, [blocks, selectedLocationIds]);

  // Atomic cascading handlers
  const handleRegionChange = (newRegId: string) => {
    setRegionId(newRegId);

    // Compute companies operating in new region
    const newAvailCompanies = companies.filter((c) =>
      locations.some((loc) => loc.regionId === newRegId && loc.companyId === c.id)
    );
    const nextCompanyId = newAvailCompanies.some((c) => c.id === companyId)
      ? companyId
      : (newAvailCompanies[0]?.id || "");
    setCompanyId(nextCompanyId);

    // Compute estates for new region and company
    const newAvailEstates = nextCompanyId
      ? locations.filter((loc) => loc.regionId === newRegId && loc.companyId === nextCompanyId)
      : [];
    if (newAvailEstates.length > 0) {
      setSelectedLocationIds([newAvailEstates[0].id]);
    } else {
      setSelectedLocationIds([]);
    }

    // Reset blocks to all
    setSelectedBlockIds(["all"]);
  };

  const handleCompanyChange = (newCompId: string) => {
    setCompanyId(newCompId);

    // Compute estates for current region and new company
    const newAvailEstates = locations.filter(
      (loc) => loc.regionId === regionId && loc.companyId === newCompId
    );
    if (newAvailEstates.length > 0) {
      setSelectedLocationIds([newAvailEstates[0].id]);
    } else {
      setSelectedLocationIds([]);
    }

    // Reset blocks to all
    setSelectedBlockIds(["all"]);
  };

  const handleToggleEstate = (estateId: string) => {
    const isChecked = selectedLocationIds.includes(estateId);
    let nextSelected: string[];
    if (isChecked) {
      if (selectedLocationIds.length <= 1) {
        toast.error("Pilih minimal 1 kebun.");
        return;
      }
      nextSelected = selectedLocationIds.filter((id) => id !== estateId);
    } else {
      nextSelected = [...selectedLocationIds, estateId];
    }
    setSelectedLocationIds(nextSelected);

    // Clean up block selection if a deselected estate had selected blocks
    if (!selectedBlockIds.includes("all")) {
      const remainingValidBlocks = blocks.filter(
        (b) => nextSelected.includes(b.estateId) && selectedBlockIds.includes(b.id)
      );
      if (remainingValidBlocks.length === 0) {
        setSelectedBlockIds(["all"]);
      } else {
        setSelectedBlockIds(remainingValidBlocks.map((b) => b.id));
      }
    }
  };

  // Hierarchy derivations
  const selectedRegion = regions.find((r) => r.id === regionId);
  const selectedCompany = companies.find((c) => c.id === companyId);
  const selectedEstates = locations.filter((l) => selectedLocationIds.includes(l.id));
  const selectedBlocks = selectedBlockIds.includes("all")
    ? []
    : blocks.filter((b) => selectedBlockIds.includes(b.id));
  const selectedCategory = projectCategories.find((c) => c.id === categoryId);

  // Calculation helpers
  const calculatedDuration = calculateDaysBetween(startDate, endDate);
  const totalWeight = workItems.reduce((sum, item) => sum + (Number(item.weight) || 0), 0);

  // Add work item
  const handleAddWorkItem = () => {
    const newItem: WorkItem = {
      id: `wi-new-${Date.now()}`,
      projectId: "",
      name: `Item Pekerjaan #${workItems.length + 1}`,
      type: "Physical",
      weight: 0,
      startDate: startDate,
      endDate: endDate,
      procurementType: "Tender",
      progressMode: "Weekly",
      progress: 0,
      status: "Planned",
      phase: "Physical Execution",
      notes: "",
    };
    setWorkItems((prev) => [...prev, newItem]);
  };

  // Remove work item
  const handleRemoveWorkItem = (id: string) => {
    if (workItems.length <= 1) {
      toast.error("Proyek harus memiliki minimal 1 item pekerjaan.");
      return;
    }
    setWorkItems((prev) => prev.filter((it) => it.id !== id));
  };

  // Update work item field
  const handleUpdateWorkItem = <K extends keyof WorkItem>(
    id: string,
    field: K,
    value: WorkItem[K]
  ) => {
    setWorkItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  // Step validations
  const validateStep1 = () => {
    const errs: Record<string, string> = {};
    if (!code.trim()) {
      errs.code = "Isi kode proyek terlebih dahulu.";
    } else {
      const isDuplicate = projects.some(
        (p) => p.code.toLowerCase() === code.trim().toLowerCase()
      );
      if (isDuplicate) {
        errs.code = "Kode proyek ini sudah digunakan. Gunakan kode lain.";
      }
    }

    if (!name.trim()) errs.name = "Isi nama proyek terlebih dahulu.";
    if (!regionId) errs.region = "Pilih wilayah proyek.";
    if (!companyId) errs.company = "Pilih perusahaan (PT) proyek.";
    if (selectedLocationIds.length === 0) errs.location = "Pilih minimal 1 kebun.";
    if (!categoryId) errs.category = "Pilih kategori proyek.";

    if (!newAfceNumber.trim()) errs.afceNumber = "Isi nomor dokumen AFCE terlebih dahulu.";
    if (!newAfceValue || newAfceValue <= 0) errs.afceValue = "Nilai anggaran AFCE harus lebih besar dari Rp0.";
    if (!afceDate) errs.afceDate = "Isi tanggal dokumen AFCE terlebih dahulu.";

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep2 = () => {
    const errs: Record<string, string> = {};
    if (!startDate) errs.startDate = "Isi tanggal mulai terlebih dahulu.";
    if (!endDate) errs.endDate = "Isi tanggal selesai terlebih dahulu.";
    if (new Date(endDate) <= new Date(startDate)) {
      errs.endDate = "Tanggal selesai harus setelah tanggal mulai.";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep3 = () => {
    const errs: Record<string, string> = {};
    if (workItems.length === 0) {
      errs.workItems = "Tambahkan minimal 1 item pekerjaan.";
    }
    if (totalWeight !== 100) {
      errs.weight = `Total bobot harus tepat 100% (saat ini ${totalWeight}%).`;
    }
    workItems.forEach((wi, idx) => {
      if (!wi.name.trim()) {
        errs[`wi_name_${idx}`] = `Isi nama item pekerjaan ${idx + 1}.`;
      }
      if (wi.weight <= 0) {
        errs[`wi_weight_${idx}`] = `Bobot item pekerjaan ${idx + 1} harus lebih dari 0%.`;
      }
    });

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (validateStep1()) setCurrentStep(2);
    } else if (currentStep === 2) {
      if (validateStep2()) setCurrentStep(3);
    } else if (currentStep === 3) {
      if (validateStep3()) setCurrentStep(4);
    }
  };

  const handleSaveProject = async () => {
    if (isSubmitting) return;
    if (!validateStep1() || !validateStep2() || !validateStep3()) {
      toast.error("Periksa kembali kolom yang masih kosong atau belum sesuai.");
      return;
    }

    const locationNamesList = selectedEstates.map((l) => l.name);
    const primaryLocation = selectedEstates[0] || locations[0];
    const joinedLocationNames = locationNamesList.join(", ");

    const blockCodesList = selectedBlockIds.includes("all")
      ? ["Seluruh Areal Kebun"]
      : selectedBlocks.map((b) => `${b.code} (${b.name})`);
    const joinedBlockCodes = blockCodesList.join(", ");

    const composedDescription = [
      description.trim(),
      scheduleNotes.trim() ? `Catatan Jadwal: ${scheduleNotes.trim()}` : "",
      afceDate ? `Tanggal Dokumen AFCE: ${afceDate}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    setIsSubmitting(true);
    try {
      const parsedUnitCount =
        unitCountInput.trim() !== "" &&
        Number.isInteger(Number(unitCountInput.trim())) &&
        Number(unitCountInput.trim()) >= 0
          ? Number(unitCountInput.trim())
          : null;

      const newProjectId = await addProject({
        code: code.trim(),
        name: name.trim(),
        description: composedDescription,
        picId: picId || undefined,
        projectCategoryId: selectedCategory?.id,
        projectCategoryName: selectedCategory?.name,
        afceNumber: newAfceNumber.trim(),
        afceValue: newAfceValue,
        afceStatus: newAfceStatus,
        sapDocNumber: newSapDocNumber.trim(),
        locationId: primaryLocation?.id || "",
        locationName: joinedLocationNames,
        locationIds: selectedLocationIds,
        locationNames: locationNamesList,
        regionId,
        regionName: selectedRegion?.name || "",
        companyId,
        companyName: selectedCompany?.name || "",
        blockId: selectedBlockIds.includes("all") ? undefined : selectedBlockIds[0],
        blockCode: joinedBlockCodes,
        blockIds: selectedBlockIds.includes("all") ? undefined : selectedBlockIds,
        blockCodes: blockCodesList,
        projectType,
        procurementType: workItems[0]?.procurementType || "Tender",
        status: "Planned",
        progress: 0,
        baselineStartDate: startDate,
        baselineEndDate: endDate,
        targetEndDate: endDate,
        durationDays: calculatedDuration,
        scheduleVarianceDays: 0,
        ewsStatus: "Normal",
        unitCount: parsedUnitCount,
        poDeadlineDate: poDeadlineDate.trim() || null,
        materialDeadlineDate: materialDeadlineDate.trim() || null,
        workItems: workItems.map((w) => ({
          ...w,
          startDate: w.startDate || startDate,
          endDate: w.endDate || endDate,
          projectId: "",
        })),
        revisions: [],
        surveyAndBoq: [],
      });

      if (newProjectId) {
        toast.success("Proyek dan dokumen AFCE sudah disimpan.");
        router.push(`/workspace/${newProjectId}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepMeta = [
    {
      num: 1,
      shortTitle: "1. Info dan AFCE",
      title: "Informasi dasar dan klasifikasi",
      desc: "Identitas proyek, lokasi, kategori, tipe, dan dokumen AFCE",
      icon: FileText,
    },
    {
      num: 2,
      shortTitle: "2. Jadwal",
      title: "Jadwal pelaksanaan dan baseline",
      desc: "Tanggal pelaksanaan dan durasi kalender proyek",
      icon: Clock,
    },
    {
      num: 3,
      shortTitle: "3. Pekerjaan",
      title: "Rincian item pekerjaan",
      desc: "Rincian item pekerjaan dan total bobot 100%",
      icon: Briefcase,
    },
    {
      num: 4,
      shortTitle: "4. Tinjau",
      title: "Konfirmasi dan simpan proyek",
      desc: "Periksa ulang seluruh data sebelum disimpan",
      icon: CheckCircle2,
    },
  ];

  if (!isLoading && (!canEditProjects || !hasCompanyAccess)) {
    return (
      <div className="max-w-xl mx-auto my-12 rounded-lg border border-line bg-surface p-6 text-center space-y-3">
        <ShieldCheck className="w-8 h-8 mx-auto text-status-danger-text" strokeWidth={1.75} aria-hidden="true" />
        <h1 className="text-lg font-bold text-ink-primary">Akses dibatasi</h1>
        <p className="text-xs text-ink-secondary">
          {!canEditProjects
            ? "Hanya PIC proyek dan Admin yang bisa membuat proyek baru."
            : "Akun Anda belum terhubung ke PT mana pun. Hubungi Admin sebelum membuat proyek baru."}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/workspace">Kembali ke daftar proyek</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-12">
      {/* Top Header Navigation */}
      <div>
        <Link
          href="/workspace"
          className="text-xs text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1 mb-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-sm"
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kembali ke daftar proyek
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary flex items-center gap-2">
              <span>Buat proyek baru</span>
              <Badge variant="outline" className="text-brand-subtle-text bg-brand-subtle border-brand-border font-mono text-[10px]">
                Panduan AFCE
              </Badge>
            </h1>
            <p className="text-xs text-ink-secondary">
              Lengkapi langkah berikut untuk menentukan jadwal baseline, item pekerjaan, dan anggaran AFCE.
            </p>
          </div>
        </div>
      </div>

      {/* Header Stepper Ringkas */}
      <Card className="border border-line bg-surface overflow-hidden">
        <CardContent className="p-3.5 sm:p-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            {/* Kiri: Circular Ring + Judul Langkah */}
            <div className="flex items-center gap-3 min-w-0">
              <CircularProgressRing currentStep={currentStep} totalSteps={4} />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-brand-subtle-text uppercase tracking-wider tabular-nums">
                  Langkah {currentStep} dari 4
                </div>
                <h2 className="text-sm sm:text-base font-bold text-ink-primary truncate">
                  {stepMeta[currentStep - 1]?.title}
                </h2>
                <p className="text-[11px] text-ink-muted line-clamp-1">
                  {stepMeta[currentStep - 1]?.desc}
                </p>
              </div>
            </div>

            {/* Kanan: Indikator Stepper */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 border-t border-line-subtle md:border-t-0 pt-2.5 md:pt-0 w-full md:w-auto justify-between md:justify-end overflow-x-auto pb-1">
              {stepMeta.map((s, idx) => {
                const isCompleted = currentStep > s.num;
                const isCurrent = currentStep === s.num;

                return (
                  <React.Fragment key={s.num}>
                    <button
                      type="button"
                      disabled={currentStep < s.num}
                      aria-current={isCurrent ? "step" : undefined}
                      onClick={() => {
                        if (currentStep > s.num) setCurrentStep(s.num);
                      }}
                      className={cn(
                        "flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        isCurrent && "bg-brand-subtle text-brand-subtle-text border border-brand-border font-semibold",
                        isCompleted && "text-ink-primary hover:bg-surface-hover cursor-pointer",
                        !isCurrent && !isCompleted && "text-ink-muted cursor-not-allowed opacity-60"
                      )}
                    >
                      <span
                        className={cn(
                          "w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold font-mono tabular-nums shrink-0",
                          isCurrent && "bg-brand text-ink-on-accent",
                          isCompleted && "bg-brand-subtle text-brand-subtle-text border border-brand-border",
                          !isCurrent && !isCompleted && "bg-sidebar text-ink-muted border border-line"
                        )}
                      >
                        {isCompleted ? <Check className="w-2.5 h-2.5" strokeWidth={2.25} aria-hidden="true" /> : s.num}
                      </span>
                      <span className="whitespace-nowrap">{s.shortTitle}</span>
                    </button>
                    {idx < stepMeta.length - 1 && (
                      <div className="hidden sm:block w-2 h-0.5 bg-line-subtle shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Form Step Card */}
      <Card className="border border-line bg-surface">
        {/* Step 1: Informasi Dasar, Klasifikasi & Inisiasi AFCE */}
        {currentStep === 1 && (
          <>
            <CardHeader className="border-b border-line-subtle bg-sidebar pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-ink-primary flex items-center gap-2">
                    <FileText className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Langkah 1: Informasi dasar dan klasifikasi proyek
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-secondary">
                    Isi identitas proyek, lokasi kebun, kategori, tipe, PIC proyek, dan dokumen AFCE.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs font-mono tabular-nums font-normal shrink-0 whitespace-nowrap">
                  Tahap 1 dari 4
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              {/* Templat Proyek Sawit */}
              <div className="p-3.5 rounded-lg border border-brand-border bg-brand-subtle space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-subtle-text flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Templat proyek sawit (isi cepat)
                  </span>
                  <span className="text-[11px] text-ink-secondary hidden sm:inline">
                    Pilih templat untuk mengisi otomatis item pekerjaan 100% dan estimasi nilai AFCE
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROJECT_TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => applyTemplate(tmpl)}
                      className={cn(
                        "p-2.5 rounded-md border text-left text-xs transition-colors duration-150 flex flex-col justify-between h-20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        selectedTemplateId === tmpl.id
                          ? "border-brand bg-surface text-ink-primary font-semibold shadow-sm"
                          : "border-line bg-surface hover:bg-surface-hover text-ink-primary"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <tmpl.icon className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="font-semibold text-[11px] leading-tight line-clamp-2">
                          {tmpl.title}
                        </span>
                      </div>
                      <CurrencyText value={tmpl.afceValue} className="text-[10px] text-ink-muted font-mono" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-ink-primary uppercase tracking-wider">
                  <span className="w-1.5 h-3.5 bg-brand rounded-sm" aria-hidden="true"></span>
                  Identitas proyek
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Kode Proyek */}
                  <div>
                    <label htmlFor="new-proj-code" className="text-xs font-semibold text-ink-primary mb-1 block">
                      Kode proyek <span className="text-status-danger-text">*</span>
                    </label>
                    <Input
                      id="new-proj-code"
                      value={code}
                      onChange={(e) => {
                        codeEditedRef.current = true;
                        setCode(e.target.value);
                      }}
                      placeholder="Contoh: PRJ-2026-009"
                      className={cn(errors.code && "border-status-danger-border focus-visible:ring-[var(--status-danger-dot)]", "font-mono tabular-nums text-xs")}
                    />
                    {errors.code && (
                      <p className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> {errors.code}
                      </p>
                    )}
                  </div>

                  {/* Nama Proyek */}
                  <div>
                    <label htmlFor="new-proj-name" className="text-xs font-semibold text-ink-primary mb-1 block">
                      Nama proyek <span className="text-status-danger-text">*</span>
                    </label>
                    <Input
                      id="new-proj-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Pembangunan Pintu Air Sekunder"
                      className={cn(errors.name && "border-status-danger-border focus-visible:ring-[var(--status-danger-dot)]", "text-xs")}
                    />
                    {errors.name && (
                      <p className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> {errors.name}
                      </p>
                    )}
                  </div>

                  {/* PIC Proyek */}
                  <div>
                    <label htmlFor="new-proj-pic" className="text-xs font-semibold text-ink-primary mb-1 block">
                      PIC proyek
                    </label>
                    <Select value={picId} onValueChange={setPicId}>
                      <SelectTrigger id="new-proj-pic" className="h-9 text-xs">
                        <SelectValue placeholder="Pilih PIC proyek" />
                      </SelectTrigger>
                      <SelectContent>
                        {users
                          .filter((u) => u.status === "Active" && (u.role === "PIC" || u.role === "ADMIN"))
                          .map((u) => (
                            <SelectItem key={u.id} value={u.id} className="text-xs">
                              {u.name} ({u.jabatan})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Section 2: Lokasi Proyek (Cascading with Multi-Select Kebun & Blok) */}
              <div className="rounded-lg border border-line bg-sidebar p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-line-subtle pb-2">
                  <span className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Lokasi proyek
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    Wilayah &rarr; Perusahaan &rarr; Kebun (bisa lebih dari 1) &rarr; Blok (bisa lebih dari 1)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* 1. Wilayah (Region) */}
                  <div>
                    <label htmlFor="new-proj-region" className="text-[11px] font-semibold text-ink-primary mb-1 block">
                      1. Wilayah <span className="text-status-danger-text">*</span>
                    </label>
                    <Select
                      value={regionId}
                      onValueChange={handleRegionChange}
                    >
                      <SelectTrigger id="new-proj-region" className="h-9 text-xs">
                        <SelectValue placeholder="Pilih wilayah..." />
                      </SelectTrigger>
                      <SelectContent>
                        {regions.map((r) => (
                          <SelectItem key={r.id} value={r.id} className="text-xs">
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 2. Perusahaan (Company / PT) */}
                  <div>
                    <label htmlFor="new-proj-company" className="text-[11px] font-semibold text-ink-primary mb-1 block">
                      2. Perusahaan (PT) <span className="text-status-danger-text">*</span>
                    </label>
                    <Select
                      value={companyId}
                      onValueChange={handleCompanyChange}
                      disabled={!regionId || availableCompanies.length === 0}
                    >
                      <SelectTrigger id="new-proj-company" className="h-9 text-xs">
                        <SelectValue placeholder={!regionId ? "Pilih wilayah dahulu..." : "Pilih PT..."} />
                      </SelectTrigger>
                      <SelectContent>
                        {availableCompanies.length === 0 ? (
                          <div className="p-2 text-center text-xs text-ink-muted">
                            Tidak ada PT di wilayah ini
                          </div>
                        ) : (
                          availableCompanies.map((c) => (
                            <SelectItem key={c.id} value={c.id} className="text-xs">
                              {c.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 3. Kebun (Estate) - Multi-Select */}
                  <div>
                    <label htmlFor="new-proj-estates" className="text-[11px] font-semibold text-ink-primary mb-1 flex items-center justify-between">
                      <span>3. Kebun <span className="text-status-danger-text">*</span></span>
                      <span className="text-[10px] text-brand-subtle-text font-normal">Pilih banyak</span>
                    </label>

                    <Popover open={estatePopoverOpen} onOpenChange={setEstatePopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          id="new-proj-estates"
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={estatePopoverOpen}
                          aria-controls="estate-multiselect-listbox"
                          aria-label="Pilih kebun proyek"
                          disabled={!companyId || availableEstates.length === 0}
                          className={cn(
                            "flex h-9 w-full items-center justify-between rounded-md border border-line-strong bg-surface px-2.5 py-1 text-xs font-normal hover:bg-surface-hover",
                            errors.location && "border-status-danger-border",
                            (selectedLocationIds.length === 0 || !companyId) && "text-ink-muted"
                          )}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="truncate">
                              {!companyId
                                ? "Pilih PT dahulu..."
                                : availableEstates.length === 0
                                ? "Tidak ada kebun"
                                : selectedLocationIds.length === 0
                                ? "Pilih kebun..."
                                : selectedLocationIds.length === 1
                                ? selectedEstates[0]?.name
                                : `${selectedLocationIds.length} kebun dipilih`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 ml-1">
                            {selectedLocationIds.length > 1 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums bg-brand-subtle text-brand-subtle-text">
                                {selectedLocationIds.length}
                              </span>
                            )}
                            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                          </div>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        id="estate-multiselect-listbox"
                        className="w-80 max-w-[calc(100vw-2rem)] p-0 border-line bg-surface-elevated shadow-elevated"
                        align="start"
                      >
                        <div className="p-2.5 border-b border-line-subtle bg-sidebar flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-primary tabular-nums">
                            Pilih kebun ({selectedLocationIds.length}/{availableEstates.length})
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedLocationIds(availableEstates.map((l) => l.id))}
                              className="rounded-xs text-[11px] text-brand-subtle-text hover:underline font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                            >
                              Pilih semua
                            </button>
                            <span className="text-ink-muted text-[10px]">|</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (availableEstates.length > 0) setSelectedLocationIds([availableEstates[0].id]);
                              }}
                              className="rounded-xs text-[11px] text-ink-muted hover:text-ink-primary hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                            >
                              Reset
                            </button>
                          </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
                          {availableEstates.length === 0 ? (
                            <p className="p-3 text-center text-xs text-ink-muted">
                              Tidak ada kebun pada PT dan wilayah ini.
                            </p>
                          ) : (
                            availableEstates.map((loc) => {
                              const isChecked = selectedLocationIds.includes(loc.id);
                              const estateCheckboxId = `new-estate-${loc.id}`;
                              return (
                                <label
                                  key={loc.id}
                                  htmlFor={estateCheckboxId}
                                  className={cn(
                                    "flex items-center justify-between p-2 rounded-md cursor-pointer text-xs transition-colors duration-150",
                                    isChecked
                                      ? "bg-brand-subtle text-brand-subtle-text font-medium"
                                      : "hover:bg-surface-hover text-ink-primary"
                                  )}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                    <input
                                      id={estateCheckboxId}
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleToggleEstate(loc.id)}
                                      className="rounded border-line-strong accent-[var(--accent-primary)] h-3.5 w-3.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                    />
                                    <div className="truncate">
                                      <span className="truncate block font-semibold">{loc.code} - {loc.name}</span>
                                        <span className="text-[10px] text-ink-muted truncate block tabular-nums">
                                        {loc.district} | {loc.hectares} ha
                                      </span>
                                    </div>
                                  </div>
                                  {isChecked && <Check className="w-3.5 h-3.5 text-brand shrink-0" strokeWidth={2} aria-hidden="true" />}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>

                    {/* Preview tags jika 2 atau lebih kebun dipilih */}
                    {selectedLocationIds.length > 1 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {selectedEstates.map((est) => (
                          <span
                            key={est.id}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-brand-subtle text-brand-subtle-text border border-brand-border font-medium"
                          >
                            {est.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 4. Blok Kebun (Block) - Multi-Select */}
                  <div>
                    <label htmlFor="new-proj-blocks" className="text-[11px] font-semibold text-ink-primary mb-1 flex items-center justify-between">
                      <span>4. Blok tanam <span className="text-ink-muted font-normal">(opsional)</span></span>
                      <span className="text-[10px] text-brand-subtle-text font-normal">Pilih banyak</span>
                    </label>

                    <Popover open={blockPopoverOpen} onOpenChange={setBlockPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          id="new-proj-blocks"
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={blockPopoverOpen}
                          aria-controls="block-multiselect-listbox"
                          aria-label="Pilih blok tanam proyek"
                          disabled={selectedLocationIds.length === 0}
                          className="flex h-9 w-full items-center justify-between rounded-md border border-line-strong bg-surface px-2.5 py-1 text-xs font-normal hover:bg-surface-hover"
                        >
                          <span className="truncate">
                            {selectedLocationIds.length === 0
                              ? "Pilih kebun dahulu..."
                              : selectedBlockIds.includes("all")
                              ? "Seluruh areal kebun"
                              : selectedBlockIds.length === 1
                              ? selectedBlocks[0]?.code
                              : `${selectedBlockIds.length} blok dipilih`}
                          </span>
                          <div className="flex items-center gap-1 shrink-0 ml-1">
                            {!selectedBlockIds.includes("all") && selectedBlockIds.length > 1 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums bg-sidebar text-ink-primary border border-line-subtle">
                                {selectedBlockIds.length}
                              </span>
                            )}
                            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                          </div>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        id="block-multiselect-listbox"
                        className="w-80 max-w-[calc(100vw-2rem)] p-0 border-line bg-surface-elevated shadow-elevated"
                        align="start"
                      >
                        <div className="p-2.5 border-b border-line-subtle bg-sidebar flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-primary">Pilih blok tanam</span>
                          <button
                            type="button"
                            onClick={() => setSelectedBlockIds(["all"])}
                            className="rounded-xs text-[11px] text-brand-subtle-text hover:underline font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            Seluruh areal
                          </button>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
                          <label
                            htmlFor="new-block-all"
                            className={cn(
                              "flex items-center justify-between p-2 rounded-md cursor-pointer text-xs transition-colors duration-150 border-b border-line-subtle mb-1",
                              selectedBlockIds.includes("all")
                                ? "bg-brand-subtle text-brand-subtle-text font-semibold"
                                : "hover:bg-surface-hover text-ink-primary"
                            )}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                id="new-block-all"
                                type="checkbox"
                                checked={selectedBlockIds.includes("all")}
                                onChange={() => setSelectedBlockIds(["all"])}
                                className="rounded border-line-strong accent-[var(--accent-primary)] h-3.5 w-3.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                              />
                              <span>Seluruh areal kebun terpilih</span>
                            </div>
                            {selectedBlockIds.includes("all") && <Check className="w-3.5 h-3.5 text-brand shrink-0" strokeWidth={2} aria-hidden="true" />}
                          </label>

                          {availableBlocks.length === 0 ? (
                            <p className="p-2 text-center text-[11px] text-ink-muted">
                              Tidak ada data blok spesifik pada kebun terpilih.
                            </p>
                          ) : (
                            availableBlocks.map((blk) => {
                              const isChecked = !selectedBlockIds.includes("all") && selectedBlockIds.includes(blk.id);
                              const estateName = locations.find((l) => l.id === blk.estateId)?.name;
                              const blockCheckboxId = `new-block-${blk.id}`;
                              return (
                                <label
                                  key={blk.id}
                                  htmlFor={blockCheckboxId}
                                  className={cn(
                                    "flex items-center justify-between p-2 rounded-md cursor-pointer text-xs transition-colors duration-150",
                                    isChecked
                                      ? "bg-brand-subtle text-brand-subtle-text font-medium"
                                      : "hover:bg-surface-hover text-ink-primary"
                                  )}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                    <input
                                      id={blockCheckboxId}
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        let next: string[];
                                        if (selectedBlockIds.includes("all")) {
                                          next = [blk.id];
                                        } else if (isChecked) {
                                          next = selectedBlockIds.filter((id) => id !== blk.id);
                                          if (next.length === 0) next = ["all"];
                                        } else {
                                          next = [...selectedBlockIds, blk.id];
                                        }
                                        setSelectedBlockIds(next);
                                      }}
                                      className="rounded border-line-strong accent-[var(--accent-primary)] h-3.5 w-3.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                    />
                                    <div className="truncate">
                                      <span className="truncate block font-semibold">{blk.code} - {blk.afdeling}</span>
                                      <span className="text-[10px] text-ink-muted truncate block">
                                        {blk.name} {estateName ? `| ${estateName}` : ""}
                                      </span>
                                    </div>
                                  </div>
                                  {isChecked && <Check className="w-3.5 h-3.5 text-brand shrink-0" strokeWidth={2} aria-hidden="true" />}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>

                    {/* Preview tags jika blok spesifik dipilih */}
                    {!selectedBlockIds.includes("all") && selectedBlockIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {selectedBlocks.map((blk) => (
                          <span
                            key={blk.id}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-sidebar font-mono tabular-nums font-medium text-ink-primary border border-line"
                          >
                            {blk.code}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 3: Klasifikasi Pekerjaan (Kategori Proyek SEBELUM Tipe Proyek) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Kategori Proyek */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="new-proj-category" className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                      <Tags className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      Kategori proyek <span className="text-status-danger-text">*</span>
                    </label>
                    <Link
                      href="/master-data/project-categories"
                      target="_blank"
                      className="text-[10px] text-brand-subtle-text hover:underline"
                    >
                      Kelola master data
                    </Link>
                  </div>
                  <Select
                    value={categoryId}
                    onValueChange={(val) => setCategoryId(val)}
                  >
                    <SelectTrigger id="new-proj-category" className={cn("h-9 text-xs", errors.category && "border-status-danger-border")}>
                      <SelectValue placeholder="Pilih kategori proyek..." />
                    </SelectTrigger>
                    <SelectContent>
                      {projectCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          <span className="font-semibold">{c.name}</span>
                          <span className="text-ink-muted ml-1.5 font-mono">({c.code})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedCategory && (
                    <p className="text-[11px] text-ink-muted mt-1 line-clamp-1">
                      {selectedCategory.description}
                    </p>
                  )}
                </div>

                {/* Tipe Proyek */}
                <div>
                  <label htmlFor="new-proj-type" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Tipe proyek <span className="text-status-danger-text">*</span>
                  </label>
                  <Select
                    value={projectType}
                    onValueChange={(val) => setProjectType(val as ProjectType)}
                  >
                    <SelectTrigger id="new-proj-type" className="h-9 text-xs">
                      <SelectValue placeholder="Pilih tipe proyek..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Physical Work" className="text-xs">
                        Pekerjaan fisik (infrastruktur sipil)
                      </SelectItem>
                      <SelectItem value="Material Purchase" className="text-xs">
                        Pengadaan material dan komponen
                      </SelectItem>
                      <SelectItem value="Combined" className="text-xs">
                        Pekerjaan terpadu (fisik dan material)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-ink-muted mt-1">
                    Klasifikasi teknis kontrak pelaksanaan proyek.
                  </p>
                </div>
              </div>

              {/* Section 4: Dokumen AFCE */}
              <div className="rounded-lg border border-line bg-sidebar p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line-subtle pb-2.5">
                  <div>
                    <span className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      Dokumen AFCE
                    </span>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Dokumen AFCE dibuat bersama proyek ini dan otomatis masuk ke matriks persetujuan SOP.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="new-afce-number" className="text-[11px] font-semibold text-ink-primary block mb-1">
                        Nomor dokumen AFCE <span className="text-status-danger-text">*</span>
                      </label>
                      <Input
                        id="new-afce-number"
                        value={newAfceNumber}
                        onChange={(e) => {
                          afceEditedRef.current = true;
                          setNewAfceNumber(e.target.value);
                        }}
                        placeholder="AFCE-2026-0120"
                        className={cn("font-mono tabular-nums text-xs", errors.afceNumber && "border-status-danger-border")}
                      />
                      {errors.afceNumber && (
                        <p className="text-[10px] text-status-danger-text mt-0.5">{errors.afceNumber}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="new-afce-value" className="text-[11px] font-semibold text-ink-primary block mb-1">
                        Nilai anggaran AFCE (Rp) <span className="text-status-danger-text">*</span>
                      </label>
                      <Input
                        id="new-afce-value"
                        type="number"
                        min="1000000"
                        step="1000000"
                        value={newAfceValue}
                        onChange={(e) => setNewAfceValue(Number(e.target.value))}
                        className={cn("font-mono tabular-nums text-xs font-bold", errors.afceValue && "border-status-danger-border")}
                      />
                      {errors.afceValue && (
                        <p className="text-[10px] text-status-danger-text mt-0.5">{errors.afceValue}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="new-sap-doc-number" className="text-[11px] font-semibold text-ink-primary block mb-1">
                        Nomor referensi SAP AFCE
                      </label>
                      <Input
                        id="new-sap-doc-number"
                        value={newSapDocNumber}
                        onChange={(e) => setNewSapDocNumber(e.target.value)}
                        placeholder="Contoh: AFCE-SAP-9901428"
                        className="font-mono tabular-nums text-xs text-ink-secondary"
                      />
                    </div>
                  </div>

                  {/* SOP Approval Matrix Indicator Based on Nominal */}
                  <div className="p-3.5 rounded-lg bg-surface border border-line flex flex-col gap-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line-subtle pb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="font-semibold text-ink-primary">
                          Matriks SOP:{" "}
                          <span className="font-bold text-brand-subtle-text">
                            {matchedTier?.tierName || "Standar SOP"}
                          </span>
                        </span>
                      </div>
                      <Badge variant="outline" className="font-mono tabular-nums text-[10px] bg-brand-subtle text-brand-subtle-text border-brand-border">
                        {activeCodes.length} tingkat persetujuan wajib
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-ink-secondary block">
                        Alur jenjang persetujuan SAP untuk nilai anggaran <CurrencyText value={newAfceValue} className="font-bold font-mono text-ink-primary" />:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {activeCodes.map((code, idx) => (
                          <React.Fragment key={code}>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-brand-subtle text-brand-subtle-text border border-brand-border">
                              <span className="w-3.5 h-3.5 rounded-full bg-brand text-ink-on-accent flex items-center justify-center text-[9px] font-mono tabular-nums">
                                {idx + 1}
                              </span>
                              <span>{APPROVAL_LEVEL_LABELS[code] || code}</span>
                            </span>
                            {idx < activeCodes.length - 1 && (
                              <span className="text-ink-muted text-xs font-bold">&rarr;</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label htmlFor="new-afce-status" className="text-[11px] font-semibold text-ink-primary block mb-1">
                        Status pengajuan awal
                      </label>
                      <Select
                        value={newAfceStatus}
                        onValueChange={(val) =>
                          setNewAfceStatus(val as "Pending Approval" | "Draft")
                        }
                      >
                        <SelectTrigger id="new-afce-status" className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pending Approval" className="text-xs">
                            Langsung ajukan persetujuan (Level 1)
                          </SelectItem>
                          <SelectItem value="Draft" className="text-xs">
                            Simpan sebagai draf AFCE (diajukan nanti)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label htmlFor="new-afce-date" className="text-[11px] font-semibold text-ink-primary block mb-1">
                        Tanggal dokumen atau pengajuan AFCE <span className="text-status-danger-text">*</span>
                      </label>
                      <Input
                        id="new-afce-date"
                        type="date"
                        error={Boolean(errors.afceDate)}
                        value={afceDate}
                        onChange={(e) => {
                          setAfceDate(e.target.value);
                          if (errors.afceDate) setErrors((prev) => ({ ...prev, afceDate: "" }));
                        }}
                        className="h-8 font-mono tabular-nums text-xs"
                      />
                      {errors.afceDate && (
                        <p role="alert" className="mt-1 text-[11px] text-status-danger-text">
                          {errors.afceDate}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 5: Deskripsi dan Ruang Lingkup */}
              <div>
                <label htmlFor="new-proj-description" className="text-xs font-semibold text-ink-primary mb-1 block">
                  Deskripsi ringkas dan ruang lingkup
                </label>
                <Textarea
                  id="new-proj-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Normalisasi saluran primer sepanjang 1.200 m di Afdeling II Blok A12"
                  rows={3}
                  className="text-xs"
                />
              </div>
            </CardContent>
          </>
        )}

        {/* Step 2: Jadwal Pelaksanaan & Baseline */}
        {currentStep === 2 && (
          <>
            <CardHeader className="border-b border-line-subtle bg-sidebar pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-ink-primary flex items-center gap-2">
                    <Clock className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Langkah 2: Jadwal pelaksanaan dan baseline proyek
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-secondary">
                    Tentukan tanggal mulai dan selesai sebagai acuan baseline Kurva-S dan perhitungan deviasi jadwal.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs font-mono tabular-nums font-normal shrink-0 whitespace-nowrap">
                  Tahap 2 dari 4
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="new-proj-start-date" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Tanggal rencana mulai <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    id="new-proj-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={cn("text-xs font-mono tabular-nums", errors.startDate && "border-status-danger-border")}
                  />
                  {errors.startDate && (
                    <p className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> {errors.startDate}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="new-proj-end-date" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Tanggal rencana selesai <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    id="new-proj-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={cn("text-xs font-mono tabular-nums", errors.endDate && "border-status-danger-border")}
                  />
                  {errors.endDate && (
                    <p className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> {errors.endDate}
                    </p>
                  )}
                </div>
              </div>

              {/* Calculated Duration Display Card */}
              <div className="p-4 rounded-lg bg-brand-subtle border border-brand-border flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-bold text-brand-subtle-text flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Durasi kalender baseline
                  </h4>
                  <p className="text-[11px] text-ink-secondary mt-0.5">
                    Periode ini otomatis dikunci sebagai jadwal baseline resmi untuk menghitung deviasi fisik.
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xl font-bold font-mono tabular-nums text-ink-primary">
                    {calculatedDuration} hari
                  </span>
                  <span className="text-[11px] text-ink-muted block font-medium tabular-nums">
                    (sekitar {Math.ceil(calculatedDuration / 7)} minggu)
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="new-schedule-notes" className="text-xs font-semibold text-ink-primary mb-1 block">
                  Catatan asumsi jadwal atau kondisi musim
                </label>
                <Textarea
                  id="new-schedule-notes"
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  placeholder="Contoh: Galian tanah diselesaikan sebelum puncak musim hujan pada Desember"
                  rows={3}
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-line-subtle pt-4">
                <div>
                  <label htmlFor="new-unit-count" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Jumlah unit (opsional)
                  </label>
                  <Input
                    id="new-unit-count"
                    type="number"
                    min={0}
                    step={1}
                    value={unitCountInput}
                    onChange={(e) => setUnitCountInput(e.target.value)}
                    placeholder="Contoh: 17"
                    className="text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="new-po-deadline" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Tenggat PO (opsional)
                  </label>
                  <Input
                    id="new-po-deadline"
                    type="date"
                    value={poDeadlineDate}
                    onChange={(e) => setPoDeadlineDate(e.target.value)}
                    className="text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="new-mat-deadline" className="text-xs font-semibold text-ink-primary mb-1 block">
                    Tenggat material (opsional)
                  </label>
                  <Input
                    id="new-mat-deadline"
                    type="date"
                    value={materialDeadlineDate}
                    onChange={(e) => setMaterialDeadlineDate(e.target.value)}
                    className="text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            </CardContent>
          </>
        )}

        {/* Step 3: Work Items & Bobot */}
        {currentStep === 3 && (
          <>
            <CardHeader className="border-b border-line-subtle bg-sidebar pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-bold text-ink-primary flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Langkah 3: Rincian item pekerjaan (WBS)
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-secondary">
                    Rincikan item pekerjaan utama dengan total bobot fisik harus tepat 100%.
                  </CardDescription>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleAddWorkItem}
                  className="gap-1 text-xs shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah item
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              {/* Dynamic Weight Indicator Banner */}
              <div
                className={cn(
                  "p-3 rounded-lg border flex items-center justify-between text-xs transition-colors duration-150",
                  totalWeight === 100
                    ? "bg-status-success-bg text-status-success-text border-status-success-border"
                    : "bg-status-danger-bg text-status-danger-text border-status-danger-border"
                )}
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span className="font-semibold">
                    Total bobot kumulatif:{" "}
                    <span className="font-mono tabular-nums text-sm font-bold">{totalWeight}%</span> / 100%
                  </span>
                </div>
                <span>
                  {totalWeight === 100 ? (
                    <span className="font-semibold text-status-success-text flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" /> Sesuai (tepat 100%)
                    </span>
                  ) : (
                    <span className="font-semibold text-status-danger-text tabular-nums">
                      Harus tepat 100% (selisih {100 - totalWeight}%)
                    </span>
                  )}
                </span>
              </div>

              {errors.weight && (
                <p className="text-xs text-status-danger-text font-medium">{errors.weight}</p>
              )}
              {errors.workItems && (
                <p className="text-xs text-status-danger-text font-medium">{errors.workItems}</p>
              )}

              {/* Work Item List */}
              <div className="space-y-3">
                {workItems.map((wi, index) => (
                  <div
                    key={wi.id}
                    className="p-3.5 rounded-lg border border-line bg-sidebar space-y-3 relative group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-brand text-ink-on-accent flex items-center justify-center text-[10px] font-bold font-mono tabular-nums">
                          {index + 1}
                        </span>
                        Item pekerjaan #{index + 1}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Hapus item pekerjaan ${index + 1}`}
                        onClick={() => handleRemoveWorkItem(wi.id)}
                        className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                      <div className="sm:col-span-6">
                        <label htmlFor={`new-wi-name-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Nama item pekerjaan
                        </label>
                        <Input
                          id={`new-wi-name-${wi.id}`}
                          value={wi.name}
                          onChange={(e) => handleUpdateWorkItem(wi.id, "name", e.target.value)}
                          placeholder="Contoh: Pembersihan trase jalan"
                          className={cn(
                            "text-xs",
                            errors[`wi_name_${index}`] && "border-status-danger-border"
                          )}
                        />
                        {errors[`wi_name_${index}`] && (
                          <p className="text-[11px] text-status-danger-text mt-1">
                            {errors[`wi_name_${index}`]}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-3">
                        <label htmlFor={`new-wi-type-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Tipe
                        </label>
                        <Select
                          value={wi.type}
                          onValueChange={(val) =>
                            handleUpdateWorkItem(wi.id, "type", val as WorkItem["type"])
                          }
                        >
                          <SelectTrigger id={`new-wi-type-${wi.id}`} className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Physical" className="text-xs">Fisik atau jasa</SelectItem>
                            <SelectItem value="Material" className="text-xs">Material atau pengadaan</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-3">
                        <label htmlFor={`new-wi-weight-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Bobot (%)
                        </label>
                        <Input
                          id={`new-wi-weight-${wi.id}`}
                          type="number"
                          min="1"
                          max="100"
                          value={wi.weight}
                          onChange={(e) =>
                            handleUpdateWorkItem(wi.id, "weight", Number(e.target.value))
                          }
                          className={cn(
                            "font-mono tabular-nums font-bold text-xs",
                            errors[`wi_weight_${index}`] && "border-status-danger-border"
                          )}
                        />
                        {errors[`wi_weight_${index}`] && (
                          <p className="text-[11px] text-status-danger-text mt-1">
                            {errors[`wi_weight_${index}`]}
                          </p>
                        )}
                      </div>

                      {/* Procurement Type */}
                      <div className="sm:col-span-4">
                        <label htmlFor={`new-wi-procurement-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Metode pengadaan
                        </label>
                        <Select
                          value={wi.procurementType}
                          onValueChange={(val: ProcurementType) =>
                            handleUpdateWorkItem(wi.id, "procurementType", val)
                          }
                        >
                          <SelectTrigger id={`new-wi-procurement-${wi.id}`} className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Tender" className="text-xs">Tender rekanan</SelectItem>
                            <SelectItem value="Swakelola" className="text-xs">Swakelola kebun</SelectItem>
                            <SelectItem value="Purchase" className="text-xs">Pembelian langsung</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Progress Mode */}
                      <div className="sm:col-span-4">
                        <label htmlFor={`new-wi-progress-mode-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Mode pelaporan
                        </label>
                        <Select
                          value={wi.progressMode}
                          onValueChange={(val: "Daily" | "Weekly") =>
                            handleUpdateWorkItem(wi.id, "progressMode", val)
                          }
                        >
                          <SelectTrigger id={`new-wi-progress-mode-${wi.id}`} className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Daily" className="text-xs">Harian</SelectItem>
                            <SelectItem value="Weekly" className="text-xs">Mingguan</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Phase */}
                      <div className="sm:col-span-4">
                        <label htmlFor={`new-wi-phase-${wi.id}`} className="text-[11px] font-semibold text-ink-secondary block mb-1">
                          Fase Gantt
                        </label>
                        <Select
                          value={wi.phase}
                          onValueChange={(val) =>
                            handleUpdateWorkItem(wi.id, "phase", val as WorkItem["phase"])
                          }
                        >
                          <SelectTrigger id={`new-wi-phase-${wi.id}`} className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Tender" className="text-xs">Tender</SelectItem>
                            <SelectItem value="Physical Execution" className="text-xs">Pelaksanaan fisik</SelectItem>
                            <SelectItem value="Supporting Materials" className="text-xs">Material penunjang</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </>
        )}

        {/* Step 4: Review & Simpan Proyek */}
        {currentStep === 4 && (
          <>
            <CardHeader className="border-b border-line-subtle bg-sidebar pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-ink-primary flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Langkah 4: Konfirmasi dan simpan proyek
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-secondary">
                    Periksa kembali ringkasan proyek, lokasi kebun dan blok, kategori, anggaran AFCE, jadwal baseline, dan bobot sebelum disimpan.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs font-mono tabular-nums font-normal shrink-0 whitespace-nowrap">
                  Tahap 4 dari 4
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              <div className="rounded-lg border border-line p-4 space-y-4 bg-sidebar text-xs">
                {/* General Info Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-line-subtle pb-3.5">
                  <div>
                    <span className="text-ink-muted block text-[11px]">Kode proyek</span>
                    <span className="font-mono tabular-nums font-bold text-sm text-ink-primary">{code}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-[11px]">Perusahaan (PT)</span>
                    <span className="font-semibold text-ink-primary">{selectedCompany?.name || "-"}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-[11px]">Wilayah operasional</span>
                    <span className="font-semibold text-ink-primary">
                      {selectedRegion?.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-[11px]">Kategori dan tipe</span>
                    <span className="font-semibold text-brand-subtle-text block">
                      {selectedCategory?.name || "-"}
                    </span>
                    <span className="text-ink-muted text-[11px] tabular-nums">
                      {projectType} | {calculatedDuration} hari
                    </span>
                  </div>
                </div>

                {/* Project Name */}
                <div>
                  <span className="text-ink-muted block text-[11px]">Nama proyek</span>
                  <span className="font-semibold text-sm text-ink-primary">{name}</span>
                </div>

                {/* Location Estates & Blocks Summary */}
                <div className="p-3 rounded-lg bg-surface border border-line space-y-2">
                  <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                    <span className="font-bold text-ink-primary flex items-center gap-1.5 tabular-nums">
                      <MapPin className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      Lokasi kebun dan blok tanam ({selectedEstates.length} kebun)
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {selectedBlockIds.includes("all") ? "Seluruh areal kebun" : `${selectedBlocks.length} blok spesifik`}
                    </span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-ink-muted text-[11px]">Kebun:</span>
                      {selectedEstates.map((est) => (
                        <span
                          key={est.id}
                          className="px-2 py-0.5 rounded font-medium text-[11px] bg-brand-subtle text-brand-subtle-text border border-brand-border"
                        >
                          {est.name} ({est.code})
                        </span>
                      ))}
                    </div>
                    {!selectedBlockIds.includes("all") && selectedBlocks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-ink-muted text-[11px]">Blok:</span>
                        {selectedBlocks.map((blk) => (
                          <span
                            key={blk.id}
                            className="px-2 py-0.5 rounded font-mono tabular-nums font-medium text-[11px] bg-sidebar border border-line text-ink-primary"
                          >
                            {blk.code} ({blk.afdeling})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* AFCE Summary Box */}
                <div className="p-3.5 rounded-lg bg-surface border border-line space-y-2">
                  <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                    <span className="font-bold text-ink-primary flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      Dokumen AFCE terkait
                    </span>
                    <StatusPill status={newAfceStatus} size="sm" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <span className="text-ink-muted block text-[11px]">Nomor AFCE</span>
                      <span className="font-mono tabular-nums font-bold text-ink-primary">{newAfceNumber}</span>
                    </div>
                    <div>
                      <span className="text-ink-muted block text-[11px]">Nilai anggaran</span>
                      <CurrencyText value={newAfceValue} className="font-mono font-bold text-brand-subtle-text" />
                    </div>
                    <div>
                      <span className="text-ink-muted block text-[11px]">Tanggal pengajuan</span>
                      <span className="font-mono tabular-nums font-semibold text-ink-primary">{afceDate}</span>
                    </div>
                  </div>

                  {/* Matriks SOP Hierarchy Breakdown */}
                  <div className="pt-2 border-t border-line-subtle mt-2 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-secondary font-medium flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                        Jenjang persetujuan ({matchedTier?.tierName || "SOP"}):
                      </span>
                      <span className="font-semibold text-brand-subtle-text tabular-nums">
                        {activeCodes.length} tingkat wajib
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {activeCodes.map((code, idx) => (
                        <React.Fragment key={code}>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-sidebar text-ink-primary border border-line">
                            <span className="font-mono tabular-nums text-[9px] font-bold text-ink-muted">{idx + 1}.</span>
                            <span>{APPROVAL_LEVEL_LABELS[code] || code}</span>
                          </span>
                          {idx < activeCodes.length - 1 && (
                            <span className="text-ink-muted text-[10px]">&rarr;</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Schedule Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-b border-line-subtle pb-3">
                  <div>
                    <span className="text-ink-muted block text-[11px]">Rencana mulai</span>
                    <span className="font-mono tabular-nums font-semibold text-ink-primary">{startDate}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-[11px]">Rencana selesai</span>
                    <span className="font-mono tabular-nums font-semibold text-ink-primary">{endDate}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-[11px]">Durasi baseline</span>
                    <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
                      {calculatedDuration} hari (sekitar {Math.ceil(calculatedDuration / 7)} minggu)
                    </span>
                  </div>
                </div>

                {/* Work Item Weights Summary */}
                <div>
                  <span className="font-semibold text-ink-primary block mb-2 tabular-nums">
                    Daftar item pekerjaan dan bobot ({workItems.length} item, total {totalWeight}%):
                  </span>
                  <div className="space-y-1.5">
                    {workItems.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between p-2 rounded bg-surface border border-line text-xs"
                      >
                        <div>
                          <span className="font-medium text-ink-primary">{it.name}</span>
                          <span className="text-[11px] text-ink-muted ml-2">
                            ({it.procurementType} | {it.phase})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-ink-muted">{it.type}</span>
                          <span className="font-mono tabular-nums font-bold text-brand-subtle-text bg-brand-subtle border border-brand-border px-2 py-0.5 rounded">
                            {it.weight}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </>
        )}

        {/* Footer Navigation */}
        <CardFooter className="flex items-center justify-between border-t border-line-subtle p-3.5 sm:p-4 bg-sidebar">
          <Button
            variant="outline"
            size="sm"
            disabled={currentStep === 1}
            onClick={() => setCurrentStep((s) => s - 1)}
            className="text-xs gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Sebelumnya
          </Button>

          {/* Stepper Dots Indicator in the center */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((stepIdx) => (
              <span
                key={stepIdx}
                className={cn(
                  "h-1.5 rounded-full transition-[width,background-color] duration-150",
                  currentStep === stepIdx
                    ? "w-6 bg-brand"
                    : currentStep > stepIdx
                    ? "w-2 bg-brand/50"
                    : "w-2 bg-line-strong"
                )}
              />
            ))}
          </div>

          {currentStep < 4 ? (
            <div className="flex items-center gap-2">
              {currentStep === 1 && name.trim() && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={handleSaveProject}
                  className="hidden sm:inline-flex gap-1.5 text-xs font-semibold h-9"
                >
                  <Save className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  Simpan cepat
                </Button>
              )}
              <Button
                size="sm"
                onClick={handleNext}
                className="h-9 gap-1 text-xs font-semibold"
              >
                Lanjutkan <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleSaveProject}
              className="h-9 gap-1.5 text-xs font-semibold"
            >
              <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              {isSubmitting
                ? "Menyimpan proyek..."
                : newAfceStatus === "Draft"
                ? "Simpan proyek dan draf AFCE"
                : "Simpan proyek dan ajukan AFCE"}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
