"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  TrendingUp,
  HardHat,
  CloudSun,
  Sun,
  CloudRain,
  Activity,
  Layers,
  AlertTriangle,
  Plus,
  Send,
  CalendarClock,
  ClipboardList,
  Edit2,
  Trash2,
  History,
  MapPin,
  Search,
  RotateCcw,
  X,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

const SCurveChart = dynamic(
  () => import("@/components/progress/scurve-chart").then((m) => m.SCurveChart),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat grafik Kurva-S"
        className="h-64 w-full rounded-md border border-line-subtle bg-surface-active/60 animate-pulse"
      />
    ),
  }
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogBody,
  DialogTitle,
} from "@/components/ui/dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { CurrencyText } from "@/components/shared/currency-text";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { EmptyState } from "@/components/shared/empty-state";

import { DailyProgressDialog } from "@/components/progress/daily-progress-dialog";
import { WeeklyProgressDialog } from "@/components/progress/weekly-progress-dialog";
import {
  ProgressLogTables,
  ProgressPeriodTab,
} from "@/components/progress/progress-log-tables";
import { ScheduleGanttMatrix } from "@/components/workspace/schedule-gantt-matrix";
import { ScheduleRevisionDialog } from "@/components/workspace/schedule-revision-dialog";

import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { formatIDDate, formatIDR, calculateDaysBetween, cn } from "@/lib/utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import {
  buildAutoSCurveData,
  calculateVolumeProgressPercent,
  computeUnifiedRealizedVolume,
  filterPhysicalWorkItems,
  resolveWorkItemVolumeTarget,
} from "@/lib/work-item-progress-utils";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BOQItem,
  DailyProgressRecord,
  ProcurementType,
  ScheduleRevision,
  ScheduleGanttGroup,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";
import { toast } from "sonner";

function normalizeExecutionTab(raw: string | null): string {
  if (raw === "work-items" || raw === "workitems") return "work-items";
  if (raw === "schedule" || raw === "gantt") return "schedule";
  if (raw === "boq" || raw === "survey-boq") return "boq";
  return "progress";
}

function UnifiedExecutionHubContent() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = params?.projectId as string;
  const tabParam = normalizeExecutionTab(searchParams?.get("tab") ?? null);

  const {
    isLoading,
    loadError,
    tableDensity,
    canManageProject,
    userProfile,
  } = useUserUiState();
  const { locations } = useMasterDataState();
  const {
    projects,
    updateProject,
    dailyProgress,
    weeklyProgress,
    pos,
    grs,
    goodsHandovers,
    uspks,
    spkContracts,
    addDailyProgress,
    updateProgressLog,
    deleteProgressLog,
    addWorkItem,
    updateWorkItem,
    deleteWorkItem,
    addBoqItem,
    updateBoqItem,
    deleteBoqItem,
    refreshProjectsSlice,
  } = useProjectsWorkflowState();

  const project = projects.find((p) => p.id === projectId);
  const canEditProjects = canManageProject(project);

  const [activeTab, setActiveTab] = useState(tabParam);
  const [dailyDialogOpen, setDailyDialogOpen] = useState(false);
  const [weeklyDialogOpen, setWeeklyDialogOpen] = useState(false);
  const [dialogPreselectedWorkItemId, setDialogPreselectedWorkItemId] = useState<string | undefined>(
    undefined
  );
  const [wbsPeriodTab, setWbsPeriodTab] = useState<ProgressPeriodTab>("DAILY");
  const [wbsLogWorkItemFilter, setWbsLogWorkItemFilter] = useState<string>("ALL");
  const [wbsLogSearch, setWbsLogSearch] = useState<string>("");
  const [revisionDialogOpen, setRevisionDialogOpen] = useState(false);

  // Quick Progress Form State
  const [quickWorkItemId, setQuickWorkItemId] = useState("");
  const [quickActivity, setQuickActivity] = useState("");
  const [quickVolume, setQuickVolume] = useState<number | "">("");
  const [quickProgressPercent, setQuickProgressPercent] = useState<string>("");
  const [quickManpower, setQuickManpower] = useState<number | "">("");
  const [quickWeather, setQuickWeather] = useState<"Cerah" | "Hujan" | "Berawan">("Cerah");
  const [quickNotes, setQuickNotes] = useState("");
  const [quickDate, setQuickDate] = useState(() => getTodayWibDateKey());
  const [isQuickSubmitting, setIsQuickSubmitting] = useState(false);

  // Paginasi log harian
  const [dailyPage, setDailyPage] = useState(1);
  const pageSize = 10;

  // WBS Dialog State
  const [wbsDialogOpen, setWbsDialogOpen] = useState(false);
  const [editingWorkItem, setEditingWorkItem] = useState<WorkItem | null>(null);
  const [wiName, setWiName] = useState("");
  const [wiType, setWiType] = useState<"Physical" | "Material">("Physical");
  const [wiWeight, setWiWeight] = useState<number>(20);
  const [wiStartDate, setWiStartDate] = useState("");
  const [wiEndDate, setWiEndDate] = useState("");
  const [wiProcurementType, setWiProcurementType] = useState<ProcurementType>("Tender");
  const [wiProgressMode, setWiProgressMode] = useState<"Daily" | "Weekly">("Daily");
  const [wiPhase, setWiPhase] = useState<WorkItem["phase"]>("Physical Execution");
  const [wiLocationId, setWiLocationId] = useState("");
  const [wiUnit, setWiUnit] = useState("");
  const [wiPlannedVolume, setWiPlannedVolume] = useState("");
  const [isSavingWbs, setIsSavingWbs] = useState(false);

  // BOQ Dialog State
  const [boqDialogOpen, setBoqDialogOpen] = useState(false);
  const [editingBoqItem, setEditingBoqItem] = useState<BOQItem | null>(null);
  const [boqCode, setBoqCode] = useState("");
  const [boqName, setBoqName] = useState("");
  const [boqVolume, setBoqVolume] = useState<number>(1);
  const [boqUnit, setBoqUnit] = useState("M3");
  const [boqUnitPrice, setBoqUnitPrice] = useState<number>(100000);
  const [boqWeight, setBoqWeight] = useState<number>(5);
  const [isSavingBoq, setIsSavingBoq] = useState(false);

  // Edit Log Progres State
  const [editingProgressLog, setEditingProgressLog] = useState<
    | { kind: "daily"; log: DailyProgressRecord }
    | { kind: "weekly"; log: WeeklyProgressRecord }
    | null
  >(null);
  const [editLogDate, setEditLogDate] = useState("");
  const [editLogActivity, setEditLogActivity] = useState("");
  const [editLogActualVolume, setEditLogActualVolume] = useState<number | "">("");
  const [editLogManpower, setEditLogManpower] = useState<number | "">("");
  const [editLogWeather, setEditLogWeather] = useState<"Cerah" | "Hujan" | "Berawan">("Cerah");
  const [editLogPeriod, setEditLogPeriod] = useState("");
  const [editLogStartDate, setEditLogStartDate] = useState("");
  const [editLogEndDate, setEditLogEndDate] = useState("");
  const [editLogPlannedProgress, setEditLogPlannedProgress] = useState<number>(0);
  const [editLogNotes, setEditLogNotes] = useState("");
  const [isSavingProgressEdit, setIsSavingProgressEdit] = useState(false);

  // Konfirmasi hapus WBS / BOQ / Log Progres
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "workItem" | "boqItem" | "dailyLog" | "weeklyLog"; id: string; label: string } | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setActiveTab(tabParam);
  }, [tabParam]);

  const workItems = useMemo(() => project?.workItems || [], [project?.workItems]);
  const physicalWorkItems = useMemo(() => filterPhysicalWorkItems(workItems), [workItems]);
  const boqList = project?.surveyAndBoq || [];

  const wbsLocationOptions = useMemo(() => {
    const activeOrSelected = locations.filter(
      (loc) => loc.status === "Active" || loc.id === wiLocationId
    );
    return [...activeOrSelected].sort((a, b) => {
      const aCompany = project?.companyId ? a.companyId === project.companyId : false;
      const bCompany = project?.companyId ? b.companyId === project.companyId : false;
      if (aCompany !== bCompany) return aCompany ? -1 : 1;
      return a.code.localeCompare(b.code, "id", { numeric: true });
    });
  }, [locations, wiLocationId, project?.companyId]);

  useEffect(() => {
    if (
      physicalWorkItems.length > 0 &&
      (!quickWorkItemId || !physicalWorkItems.some((wi) => wi.id === quickWorkItemId))
    ) {
      setQuickWorkItemId(physicalWorkItems[0].id);
      setQuickProgressPercent(String(physicalWorkItems[0].progress));
    }
  }, [quickWorkItemId, physicalWorkItems]);

  const projectDaily = useMemo(
    () => dailyProgress.filter((d) => d.projectId === projectId),
    [dailyProgress, projectId]
  );
  const projectWeekly = useMemo(
    () => weeklyProgress.filter((w) => w.projectId === projectId),
    [weeklyProgress, projectId]
  );

  const activeQuickWorkItemId =
    physicalWorkItems.some((w) => w.id === quickWorkItemId)
      ? quickWorkItemId
      : physicalWorkItems[0]?.id || "";
  const selectedQuickWi = physicalWorkItems.find((w) => w.id === activeQuickWorkItemId);

  const quickVolumeMeta = useMemo(
    () =>
      resolveWorkItemVolumeTarget({
        workItemId: activeQuickWorkItemId,
        projectId,
        spkContracts,
        uspks,
        strictSource: true,
      }),
    [activeQuickWorkItemId, projectId, spkContracts, uspks]
  );

  const quickPriorCumulative = useMemo(
    () =>
      computeUnifiedRealizedVolume({
        workItemId: activeQuickWorkItemId,
        projectId,
        dailyProgress: projectDaily,
        weeklyProgress: projectWeekly,
        spkId: quickVolumeMeta.spk?.id,
        progressMode: selectedQuickWi?.progressMode,
      }),
    [
      activeQuickWorkItemId,
      projectId,
      projectDaily,
      projectWeekly,
      quickVolumeMeta.spk?.id,
      selectedQuickWi?.progressMode,
    ]
  );

  const quickInputVolNum = typeof quickVolume === "number" ? quickVolume : 0;
  const quickIsWeeklyOnly = selectedQuickWi?.progressMode === "Weekly";
  const quickHasTargetVolume =
    quickVolumeMeta.targetVolume > 0 && quickVolumeMeta.spk?.status === "ACTIVE";
  const quickCurrentRemaining = quickHasTargetVolume
    ? Math.max(0, quickVolumeMeta.targetVolume - quickPriorCumulative)
    : 0;
  const quickNextRemaining = quickHasTargetVolume
    ? Math.max(0, quickCurrentRemaining - quickInputVolNum)
    : 0;
  const quickAutoPercent = calculateVolumeProgressPercent(
    quickPriorCumulative + quickInputVolNum,
    quickVolumeMeta.targetVolume,
    0
  );
  const quickDisplayedPercent = quickHasTargetVolume
    ? String(quickAutoPercent)
    : quickProgressPercent;

  const projectByIdMap = useMemo(() => {
    const map = new Map<string, typeof project>();
    if (project) map.set(project.id, project);
    return map as Map<string, NonNullable<typeof project>>;
  }, [project]);

  const wbsLogCounts = useMemo(() => {
    const map = new Map<string, { daily: number; weekly: number }>();
    for (const d of projectDaily) {
      const curr = map.get(d.workItemId) || { daily: 0, weekly: 0 };
      curr.daily += 1;
      map.set(d.workItemId, curr);
    }
    for (const w of projectWeekly) {
      const curr = map.get(w.workItemId) || { daily: 0, weekly: 0 };
      curr.weekly += 1;
      map.set(w.workItemId, curr);
    }
    return map;
  }, [projectDaily, projectWeekly]);

  const filteredWbsDaily = useMemo(() => {
    const q = wbsLogSearch.trim().toLowerCase();
    return projectDaily.filter((d) => {
      if (wbsLogWorkItemFilter !== "ALL" && d.workItemId !== wbsLogWorkItemFilter) return false;
      if (q) {
        const hay = [d.workItemName, d.activity, d.notes, d.createdBy, d.spkNumber]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectDaily, wbsLogWorkItemFilter, wbsLogSearch]);

  const filteredWbsWeekly = useMemo(() => {
    const q = wbsLogSearch.trim().toLowerCase();
    return projectWeekly.filter((w) => {
      if (wbsLogWorkItemFilter !== "ALL" && w.workItemId !== wbsLogWorkItemFilter) return false;
      if (q) {
        const hay = [w.workItemName, w.period, w.notes, w.createdBy, w.spkNumber]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectWeekly, wbsLogWorkItemFilter, wbsLogSearch]);

  const handleOpenDailyDialog = (workItemId?: string) => {
    setDialogPreselectedWorkItemId(workItemId);
    setDailyDialogOpen(true);
  };

  const handleOpenWeeklyDialog = (workItemId?: string) => {
    setDialogPreselectedWorkItemId(workItemId);
    setWeeklyDialogOpen(true);
  };

  const chartData = useMemo(() => {
    if (!project) return [];
    return buildAutoSCurveData({
      project,
      workItems,
      dailyProgress: projectDaily,
      weeklyProgress: projectWeekly,
      spkContracts,
      uspks,
    });
  }, [project, workItems, projectDaily, projectWeekly, spkContracts, uspks]);

  if (!project) return null;

  const isAfceApproved = project.afceStatus === "Approved";
  const canRecordProgress = canEditProjects && isAfceApproved;

  const totalWeight = workItems.reduce((acc, it) => acc + (it.weight || 0), 0);
  const totalBoqValue = boqList.reduce((acc, it) => acc + it.totalPrice, 0);
  const totalBoqWeight = boqList.reduce((acc, it) => acc + it.weight, 0);

  const totalDailyPages = Math.max(1, Math.ceil(projectDaily.length / pageSize));
  const pagedDaily = projectDaily.slice((dailyPage - 1) * pageSize, dailyPage * pageSize);

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    router.replace(`/workspace/${projectId}/execution?tab=${nextTab}`, {
      scroll: false,
    });
  };

  const handleQuickWorkItemSelect = (nextId: string) => {
    setQuickWorkItemId(nextId);
    setQuickVolume("");
    const wi = physicalWorkItems.find((w) => w.id === nextId);
    if (wi) {
      setQuickProgressPercent(String(wi.progress));
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecordProgress) {
      toast.error("Hanya PIC atau Admin yang dapat mencatat progres setelah AFCE disetujui.");
      return;
    }
    const targetWiId = activeQuickWorkItemId;
    const selectedWi = physicalWorkItems.find((w) => w.id === targetWiId);
    if (!selectedWi) {
      toast.error("Proyek ini belum memiliki item pekerjaan fisik.");
      return;
    }

    const resolved = resolveWorkItemVolumeTarget({
      workItemId: targetWiId,
      projectId,
      spkContracts,
      uspks,
      strictSource: true,
    });
    if (selectedWi.progressMode === "Weekly") {
      toast.error("Item pekerjaan ini memakai mode mingguan. Catat melalui dialog Log mingguan.");
      return;
    }
    if (resolved.targetVolume <= 0 || resolved.spk?.status !== "ACTIVE") {
      toast.error("Item pekerjaan fisik ini belum memiliki SPK aktif dengan target volume.");
      return;
    }

    const volNum = Number(quickVolume);
    if (!volNum || volNum <= 0) {
      toast.error("Volume realisasi harian harus lebih dari 0.");
      return;
    }

    const spk = resolved.spk;
    const priorCumulative = computeUnifiedRealizedVolume({
      workItemId: targetWiId,
      projectId,
      dailyProgress: projectDaily,
      weeklyProgress: projectWeekly,
      spkId: spk?.id,
      progressMode: selectedWi.progressMode,
    });
    const cumulativeVolume = priorCumulative + volNum;
    const targetVol = resolved.targetVolume;
    const remainingVolume = Math.max(0, targetVol - cumulativeVolume);
    const effectiveUnit = resolved.unit;

    const computedPercent = calculateVolumeProgressPercent(cumulativeVolume, targetVol, 0);

    if (Number.isNaN(computedPercent) || computedPercent < 0 || computedPercent > 100) {
      toast.error("Persentase progres kumulatif harus antara 0 sampai 100%.");
      return;
    }

    setIsQuickSubmitting(true);
    try {
      const ok = await addDailyProgress({
        projectId: project.id,
        workItemId: targetWiId,
        workItemName: selectedWi.name,
        spkId: spk?.id,
        spkNumber: spk?.spkNumber,
        contractorName: spk?.vendorName || resolved.uspk?.vendorName || "Tim Swakelola Kebun",
        date: quickDate,
        weather: quickWeather,
        activity: quickActivity.trim() || `Pelaksanaan harian ${selectedWi.name}`,
        targetVolume: targetVol > 0 ? targetVol : undefined,
        actualVolume: volNum,
        plannedVolume: targetVol > 0 ? targetVol : volNum,
        cumulativeVolume,
        remainingVolume,
        unit: effectiveUnit,
        progressPercent: computedPercent,
        manpower: typeof quickManpower === "number" ? quickManpower : undefined,
        notes: quickNotes.trim(),
        createdBy: userProfile.fullName || "PIC Proyek",
      });
      if (ok) {
        toast.success("Catatan progres harian berhasil disimpan.");
        setQuickActivity("");
        setQuickVolume("");
        setQuickManpower("");
        setQuickNotes("");
        setDailyPage(1);
      }
    } finally {
      setIsQuickSubmitting(false);
    }
  };

  const handleOpenAddWbs = () => {
    setEditingWorkItem(null);
    setWiName("");
    setWiType("Physical");
    setWiWeight(10);
    setWiStartDate(project.baselineStartDate);
    setWiEndDate(project.baselineEndDate);
    setWiProcurementType(project.procurementType || "Tender");
    setWiProgressMode("Daily");
    setWiPhase("Physical Execution");
    setWiLocationId("");
    setWiUnit("");
    setWiPlannedVolume("");
    setWbsDialogOpen(true);
  };

  const handleOpenEditWbs = (wi: WorkItem) => {
    setEditingWorkItem(wi);
    setWiName(wi.name);
    setWiType(wi.type);
    setWiWeight(wi.weight);
    setWiStartDate(wi.startDate);
    setWiEndDate(wi.endDate);
    setWiProcurementType(wi.procurementType);
    setWiProgressMode(wi.progressMode);
    setWiPhase(wi.phase);
    setWiLocationId(wi.locationId || "");
    setWiUnit(wi.unit || "");
    setWiPlannedVolume(
      wi.plannedVolume !== null && wi.plannedVolume !== undefined
        ? String(wi.plannedVolume)
        : ""
    );
    setWbsDialogOpen(true);
  };

  const handleSaveWbs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wiName.trim()) {
      toast.error("Nama item pekerjaan wajib diisi.");
      return;
    }
    if (wiWeight <= 0 || wiWeight > 100) {
      toast.error("Bobot item pekerjaan harus antara 1% hingga 100%.");
      return;
    }
    if (wiStartDate && wiEndDate && wiEndDate < wiStartDate) {
      toast.error("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }

    let parsedPlannedVolume: number | null = null;
    if (wiPlannedVolume.trim() !== "") {
      const numericVolume = Number(wiPlannedVolume.trim().replace(",", "."));
      if (!Number.isFinite(numericVolume) || numericVolume < 0) {
        toast.error("Target volume (Plan Qty) harus berupa angka 0 atau lebih.");
        return;
      }
      parsedPlannedVolume = numericVolume;
    }

    setIsSavingWbs(true);
    try {
      const ok = editingWorkItem
        ? await updateWorkItem(editingWorkItem.id, project.id, {
            name: wiName.trim(),
            type: wiType,
            weight: wiWeight,
            startDate: wiStartDate,
            endDate: wiEndDate,
            procurementType: wiProcurementType,
            progressMode: wiProgressMode,
            phase: wiPhase,
            locationId: wiLocationId || null,
            unit: wiUnit.trim() || null,
            plannedVolume: parsedPlannedVolume,
          })
        : await addWorkItem(project.id, {
            name: wiName.trim(),
            type: wiType,
            weight: wiWeight,
            startDate: wiStartDate,
            endDate: wiEndDate,
            procurementType: wiProcurementType,
            progressMode: wiProgressMode,
            phase: wiPhase,
            locationId: wiLocationId || null,
            unit: wiUnit.trim() || null,
            plannedVolume: parsedPlannedVolume,
            status: "Planned",
            progress: 0,
          });
      if (ok) {
        setWbsDialogOpen(false);
      }
    } finally {
      setIsSavingWbs(false);
    }
  };

  const handleOpenEditBoq = (boq: BOQItem) => {
    setEditingBoqItem(boq);
    setBoqCode(boq.itemCode);
    setBoqName(boq.name);
    setBoqVolume(boq.volume);
    setBoqUnit(boq.unit);
    setBoqUnitPrice(boq.unitPrice);
    setBoqWeight(boq.weight);
    setBoqDialogOpen(true);
  };

  const handleSaveBoq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boqName.trim()) {
      toast.error("Nama uraian pekerjaan BOQ wajib diisi.");
      return;
    }
    if (boqVolume <= 0) {
      toast.error("Volume BOQ harus lebih besar dari 0.");
      return;
    }
    if (boqUnitPrice < 0) {
      toast.error("Harga satuan tidak boleh negatif.");
      return;
    }

    setIsSavingBoq(true);
    try {
      const ok = editingBoqItem
        ? await updateBoqItem(editingBoqItem.id, project.id, {
            itemCode: boqCode.trim() || editingBoqItem.itemCode,
            name: boqName.trim(),
            volume: boqVolume,
            unit: boqUnit.trim() || "Unit",
            unitPrice: boqUnitPrice,
            totalPrice: boqVolume * boqUnitPrice,
            weight: boqWeight,
          })
        : await addBoqItem(project.id, {
            itemCode: boqCode.trim() || `BOQ-${String(boqList.length + 1).padStart(3, "0")}`,
            name: boqName.trim(),
            volume: boqVolume,
            unit: boqUnit.trim() || "Unit",
            unitPrice: boqUnitPrice,
            totalPrice: boqVolume * boqUnitPrice,
            weight: boqWeight,
            status: "Draft",
          });
      if (ok) {
        setBoqDialogOpen(false);
        setEditingBoqItem(null);
      }
    } finally {
      setIsSavingBoq(false);
    }
  };

  const handleOpenEditDailyLog = (log: DailyProgressRecord) => {
    setEditingProgressLog({ kind: "daily", log });
    setEditLogDate(log.date);
    setEditLogActivity(log.activity || "");
    setEditLogActualVolume(log.actualVolume ?? "");
    setEditLogManpower(log.manpower ?? "");
    setEditLogWeather(log.weather || "Cerah");
    setEditLogNotes(log.notes || "");
  };

  const handleOpenEditWeeklyLog = (log: WeeklyProgressRecord) => {
    setEditingProgressLog({ kind: "weekly", log });
    setEditLogPeriod(log.period || "");
    setEditLogStartDate(log.startDate || "");
    setEditLogEndDate(log.endDate || "");
    setEditLogActualVolume(log.actualVolume ?? "");
    setEditLogPlannedProgress(log.plannedProgress ?? 0);
    setEditLogNotes(log.notes || "");
  };

  const handleSaveProgressEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProgressLog) return;
    setIsSavingProgressEdit(true);
    try {
      const ok =
        editingProgressLog.kind === "daily"
          ? await updateProgressLog(editingProgressLog.log.id, {
              logDate: editLogDate || undefined,
              activity: editLogActivity.trim() || undefined,
              actualVolume:
                typeof editLogActualVolume === "number" ? editLogActualVolume : undefined,
              manpower: editLogManpower === "" ? null : Number(editLogManpower),
              weather: editLogWeather,
              notes: editLogNotes.trim(),
            })
          : await updateProgressLog(editingProgressLog.log.id, {
              period: editLogPeriod.trim() || undefined,
              startDate: editLogStartDate || undefined,
              endDate: editLogEndDate || undefined,
              actualVolume:
                typeof editLogActualVolume === "number" ? editLogActualVolume : undefined,
              plannedProgress: editLogPlannedProgress,
              notes: editLogNotes.trim(),
            });
      if (ok) {
        setEditingProgressLog(null);
      }
    } finally {
      setIsSavingProgressEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      let ok = false;
      if (deleteTarget.kind === "workItem") {
        ok = await deleteWorkItem(deleteTarget.id, project.id);
      } else if (deleteTarget.kind === "boqItem") {
        ok = await deleteBoqItem(deleteTarget.id, project.id);
      } else {
        ok = await deleteProgressLog(deleteTarget.id);
      }
      if (ok) {
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUpdateSchedule = async (updatedGroups: ScheduleGanttGroup[]) => {
    return updateProject(projectId, {
      scheduleMatrix: updatedGroups,
    });
  };

  const baselineDays = calculateDaysBetween(project.baselineStartDate, project.baselineEndDate);
  const targetDays = calculateDaysBetween(project.baselineStartDate, project.targetEndDate);

  const dailyColumns: CompactColumn<DailyProgressRecord>[] = [
    {
      key: "date",
      header: "Tanggal",
      numeric: true,
      accessor: (log) => (
        <span className="font-mono tabular-nums font-medium whitespace-nowrap text-xs text-ink-primary">
          {formatIDDate(log.date)}
        </span>
      ),
    },
    {
      key: "workItemName",
      header: "Komponen kerja",
      accessor: (log) => <span className="font-medium text-xs text-ink-primary">{log.workItemName}</span>,
    },
    {
      key: "activity",
      header: "Aktivitas",
      accessor: (log) => (
        <span className="max-w-xs truncate block text-xs text-ink-secondary">{log.activity}</span>
      ),
    },
    {
      key: "volume",
      header: "Volume",
      numeric: true,
      accessor: (log) => (
        <span className="font-mono tabular-nums text-xs text-ink-primary">
          {log.actualVolume} {log.unit}
        </span>
      ),
    },
    {
      key: "weather",
      header: "Cuaca",
      accessor: (log) => (
        <StatusPill
          status={log.weather}
          tone={
            log.weather === "Cerah"
              ? "success"
              : log.weather === "Hujan"
              ? "danger"
              : "neutral"
          }
          size="sm"
        />
      ),
    },
    {
      key: "createdBy",
      header: "Pencatat",
      accessor: (log) => <span className="text-xs text-ink-secondary">{log.createdBy}</span>,
    },
    {
      key: "photo",
      header: "Dokumen",
      accessor: (log) =>
        log.photoUrl ? (
          <AttachmentPreview
            filename={log.photoName || log.photoUrl}
            fileUrl={
              log.photoUrl.startsWith("/") || log.photoUrl.startsWith("http")
                ? log.photoUrl
                : undefined
            }
            title="Dokumentasi fisik lapangan"
          />
        ) : (
          <span className="text-ink-muted text-[11px]">-</span>
        ),
    },
    ...(canRecordProgress
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (log: DailyProgressRecord) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Ubah log harian ${log.workItemName}`}
                  onClick={() => handleOpenEditDailyLog(log)}
                  className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                >
                  <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Hapus log harian ${log.workItemName}`}
                  onClick={() =>
                    setDeleteTarget({
                      kind: "dailyLog",
                      id: log.id,
                      label: `Log harian ${formatIDDate(log.date)} (${log.workItemName})`,
                    })
                  }
                  className="h-7 w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ),
          } satisfies CompactColumn<DailyProgressRecord>,
        ]
      : []),
  ];

  const weeklyColumns: CompactColumn<WeeklyProgressRecord>[] = [
    {
      key: "period",
      header: "Periode",
      accessor: (wp) => <span className="font-semibold text-xs text-ink-primary">{wp.period}</span>,
    },
    {
      key: "dateRange",
      header: "Rentang tanggal",
      numeric: true,
      accessor: (wp) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary whitespace-nowrap">
          {formatIDDate(wp.startDate)} sampai {formatIDDate(wp.endDate)}
        </span>
      ),
    },
    {
      key: "workItemName",
      header: "Komponen kerja",
      accessor: (wp) => <span className="text-xs text-ink-primary">{wp.workItemName}</span>,
    },
    {
      key: "plannedProgress",
      header: "Rencana (%)",
      align: "right",
      numeric: true,
      accessor: (wp) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {wp.plannedProgress}%
        </span>
      ),
    },
    {
      key: "actualProgress",
      header: "Realisasi (%)",
      align: "right",
      numeric: true,
      accessor: (wp) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          {wp.actualProgress}%
        </span>
      ),
    },
    {
      key: "variance",
      header: "Deviasi (%)",
      align: "right",
      numeric: true,
      accessor: (wp) => (
        <span
          className={cn(
            "font-mono tabular-nums font-semibold text-xs",
            wp.variance < 0 ? "text-status-danger-text" : "text-brand-subtle-text"
          )}
        >
          {wp.variance > 0 ? `+${wp.variance}%` : `${wp.variance}%`}
        </span>
      ),
    },
    {
      key: "notes",
      header: "Catatan",
      accessor: (wp) => (
        <span className="max-w-xs truncate block text-xs text-ink-secondary">
          {wp.notes || "-"}
        </span>
      ),
    },
    ...(canRecordProgress
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (wp: WeeklyProgressRecord) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Ubah laporan mingguan ${wp.period}`}
                  onClick={() => handleOpenEditWeeklyLog(wp)}
                  className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                >
                  <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Hapus laporan mingguan ${wp.period}`}
                  onClick={() =>
                    setDeleteTarget({
                      kind: "weeklyLog",
                      id: wp.id,
                      label: `Laporan mingguan "${wp.period}"`,
                    })
                  }
                  className="h-7 w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ),
          } satisfies CompactColumn<WeeklyProgressRecord>,
        ]
      : []),
  ];

  const wbsColumns: CompactColumn<WorkItem>[] = [
    {
      key: "name",
      header: "Nama item pekerjaan",
      accessor: (wi) => (
        <div>
          <div className="font-semibold text-xs text-ink-primary">{wi.name}</div>
          <div className="text-[11px] text-ink-muted">
            Fase: {wi.phase} | Mode: {wi.progressMode === "Weekly" ? "Mingguan" : "Harian"}
          </div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Tipe",
      accessor: (wi) => <Badge variant="outline" className="text-[11px]">{wi.type}</Badge>,
    },
    {
      key: "procurementType",
      header: "Pengadaan",
      accessor: (wi) => <span className="text-xs text-ink-primary">{wi.procurementType}</span>,
    },
    {
      key: "weight",
      header: "Bobot",
      numeric: true,
      accessor: (wi) => (
        <span className="font-mono tabular-nums font-bold text-xs text-ink-primary">
          {wi.weight}%
        </span>
      ),
    },
    {
      key: "schedule",
      header: "Jadwal rencana",
      numeric: true,
      accessor: (wi) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary whitespace-nowrap">
          {formatIDDate(wi.startDate)} sampai {formatIDDate(wi.endDate)}
        </span>
      ),
    },
    {
      key: "progress",
      header: "Progres",
      cellClassName: "min-w-[120px]",
      accessor: (wi) => (
        <div className="flex items-center gap-2">
          <Progress value={wi.progress} className="h-2 flex-1" />
          <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
            {wi.progress}%
          </span>
        </div>
      ),
    },
    {
      key: "logs",
      header: "Log tercatat",
      accessor: (wi) => {
        const counts = wbsLogCounts.get(wi.id) || { daily: 0, weekly: 0 };
        const isSelectedFilter = wbsLogWorkItemFilter === wi.id;
        return (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setWbsLogWorkItemFilter(isSelectedFilter ? "ALL" : wi.id);
                setWbsPeriodTab("DAILY");
              }}
              className={cn(
                "px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                isSelectedFilter && wbsPeriodTab === "DAILY"
                  ? "bg-brand text-ink-on-accent border-brand-border"
                  : "bg-sidebar hover:bg-surface-hover text-ink-primary border-line-subtle"
              )}
              title="Saring daftar ke progres harian item ini"
            >
              {counts.daily} harian
            </button>
            <button
              type="button"
              onClick={() => {
                setWbsLogWorkItemFilter(isSelectedFilter ? "ALL" : wi.id);
                setWbsPeriodTab("WEEKLY");
              }}
              className={cn(
                "px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                isSelectedFilter && wbsPeriodTab === "WEEKLY"
                  ? "bg-brand text-ink-on-accent border-brand-border"
                  : "bg-sidebar hover:bg-surface-hover text-ink-primary border-line-subtle"
              )}
              title="Saring daftar ke progres mingguan item ini"
            >
              {counts.weekly} mingguan
            </button>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      accessor: (wi) => <StatusPill status={wi.status} size="sm" showDot={false} />,
    },
    ...(canEditProjects
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (wi: WorkItem) => (
              <div className="flex items-center justify-end gap-1">
                {canRecordProgress && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      wi.progressMode === "Weekly"
                        ? handleOpenWeeklyDialog(wi.id)
                        : handleOpenDailyDialog(wi.id)
                    }
                    className="h-8 px-2 text-[11px] gap-1"
                    title={`Catat progres ${wi.progressMode === "Weekly" ? "mingguan" : "harian"} untuk ${wi.name}`}
                  >
                    <Plus className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>Input</span>
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Ubah item pekerjaan ${wi.name}`}
                  onClick={() => handleOpenEditWbs(wi)}
                  className="h-8 w-8"
                >
                  <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Hapus item pekerjaan ${wi.name}`}
                  onClick={() =>
                    setDeleteTarget({
                      kind: "workItem",
                      id: wi.id,
                      label: `Item WBS "${wi.name}"`,
                    })
                  }
                  className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const revisionColumns: CompactColumn<ScheduleRevision>[] = [
    {
      key: "revisionNumber",
      header: "Revisi",
      accessor: (rev) => (
        <span className="font-mono tabular-nums font-bold text-xs text-ink-primary">
          Rev #{rev.revisionNumber}
        </span>
      ),
    },
    {
      key: "previousEndDate",
      header: "Target lama",
      numeric: true,
      accessor: (rev) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(rev.previousEndDate)}
        </span>
      ),
    },
    {
      key: "newEndDate",
      header: "Target baru",
      numeric: true,
      accessor: (rev) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          {formatIDDate(rev.newEndDate)}
        </span>
      ),
    },
    {
      key: "extendedWeeks",
      header: "Perpanjangan",
      numeric: true,
      accessor: (rev) => (
        <span className="font-mono tabular-nums font-semibold text-xs text-status-warning-text">
          +{rev.extendedWeeks} minggu
        </span>
      ),
    },
    {
      key: "reason",
      header: "Alasan",
      accessor: (rev) => <span className="text-xs text-ink-primary">{rev.reason}</span>,
    },
    {
      key: "actor",
      header: "Pengaju dan penyetuju",
      accessor: (rev) => (
        <div>
          <span className="font-semibold text-xs text-ink-primary block">
            {rev.approvedBy || rev.revisedBy}
          </span>
          <span className="text-[11px] text-ink-muted">Diajukan: {rev.revisedBy}</span>
        </div>
      ),
    },
    {
      key: "approvalDate",
      header: "Tanggal",
      numeric: true,
      accessor: (rev) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(rev.approvalDate || rev.revisedAt)}
        </span>
      ),
    },
    {
      key: "attachment",
      header: "Lampiran",
      align: "right",
      accessor: (rev) =>
        rev.attachmentName ? (
          <AttachmentPreview
            filename={rev.attachmentName}
            title={`Berita Acara Revisi Rev #${rev.revisionNumber}`}
            description={rev.reason}
          />
        ) : (
          <span className="text-ink-muted text-[11px]">-</span>
        ),
    },
  ];

  const boqColumns: CompactColumn<BOQItem>[] = [
    {
      key: "itemCode",
      header: "Kode item",
      accessor: (boq) => (
        <span className="font-mono tabular-nums font-semibold text-xs text-ink-primary">
          {boq.itemCode}
        </span>
      ),
    },
    {
      key: "name",
      header: "Uraian pekerjaan atau material",
      accessor: (boq) => <span className="font-medium text-xs text-ink-primary">{boq.name}</span>,
    },
    {
      key: "volume",
      header: "Volume",
      align: "right",
      numeric: true,
      accessor: (boq) => (
        <span className="font-mono tabular-nums text-xs text-ink-primary">
          {boq.volume.toLocaleString("id-ID")}
        </span>
      ),
    },
    {
      key: "unit",
      header: "Satuan",
      accessor: (boq) => <span className="text-xs text-ink-secondary">{boq.unit}</span>,
    },
    {
      key: "unitPrice",
      header: "Harga satuan",
      align: "right",
      numeric: true,
      accessor: (boq) => (
        <span className="font-mono text-xs text-ink-primary">
          <CurrencyText value={boq.unitPrice} />
        </span>
      ),
    },
    {
      key: "totalPrice",
      header: "Total harga",
      align: "right",
      numeric: true,
      accessor: (boq) => (
        <span className="font-mono font-bold text-xs text-ink-primary">
          <CurrencyText value={boq.totalPrice} />
        </span>
      ),
    },
    {
      key: "weight",
      header: "Bobot (%)",
      align: "right",
      numeric: true,
      accessor: (boq) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          {boq.weight}%
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (boq) => <StatusPill status={boq.status} size="sm" />,
    },
    ...(canEditProjects
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (boq: BOQItem) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Ubah item BOQ ${boq.name}`}
                  onClick={() => handleOpenEditBoq(boq)}
                  className="h-8 w-8 text-ink-muted hover:text-ink-primary"
                >
                  <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Hapus item BOQ ${boq.name}`}
                  onClick={() =>
                    setDeleteTarget({
                      kind: "boqItem",
                      id: boq.id,
                      label: `Item BOQ "${boq.name}"`,
                    })
                  }
                  className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {!isAfceApproved && (
        <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="font-semibold text-status-warning-text">
              Dokumen AFCE belum disetujui
            </p>
            <p className="text-status-warning-text/90 mt-0.5">
              Pencatatan progres harian dan mingguan dikunci sampai persetujuan AFCE SAP dicatat.
            </p>
          </div>
        </div>
      )}

      {/* Header & Ringkasan */}
      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <div className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-md bg-brand-subtle border border-brand-border text-brand-subtle-text">
                  <HardHat className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h2 className="text-base font-semibold text-ink-primary">
                  Pelaksanaan dan progres fisik
                </h2>
              </div>
              <p className="text-xs text-ink-secondary mt-0.5">
                Pantau Kurva-S, catat log progres, dan kelola WBS, jadwal Gantt, serta BOQ proyek.
              </p>
            </div>

            {canEditProjects && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canRecordProgress}
                  onClick={() => setDailyDialogOpen(true)}
                  className="h-9 text-xs gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Log harian
                </Button>
                <Button
                  size="sm"
                  disabled={!canRecordProgress}
                  onClick={() => setWeeklyDialogOpen(true)}
                  className="h-9 text-xs gap-1.5 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Log mingguan
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-line-subtle text-xs">
            <div>
              <span className="text-ink-muted block text-[11px]">Realisasi fisik total</span>
              <span className="text-lg font-bold font-mono tabular-nums text-brand-subtle-text">
                {project.progress}%
              </span>
            </div>
            <div>
              <span className="text-ink-muted block text-[11px]">Durasi kontrak</span>
              <span className="text-lg font-bold font-mono tabular-nums text-ink-primary">
                {project.durationDays} hari
              </span>
            </div>
            <div>
              <span className="text-ink-muted block text-[11px]">Deviasi jadwal</span>
              <span
                className={cn(
                  "text-lg font-bold font-mono tabular-nums",
                  project.scheduleVarianceDays > 7
                    ? "text-status-danger-text"
                    : "text-brand-subtle-text"
                )}
              >
                {project.scheduleVarianceDays > 0
                  ? `+${project.scheduleVarianceDays} hari (terlambat)`
                  : "Tepat waktu"}
              </span>
            </div>
            <div>
              <span className="text-ink-muted block text-[11px]">Item pekerjaan WBS</span>
              <span className="text-lg font-bold font-mono tabular-nums text-ink-primary">
                {workItems.length} komponen
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-line-subtle px-4 bg-surface">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList variant="view-switcher" className="h-11 w-full justify-start overflow-x-auto no-scrollbar">
              <TabsTrigger variant="view-switcher" value="progress" className="gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Kurva-S dan log fisik ({projectDaily.length})</span>
              </TabsTrigger>
              <TabsTrigger variant="view-switcher" value="work-items" className="gap-1.5">
                <Layers className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Item pekerjaan WBS ({workItems.length})</span>
              </TabsTrigger>
              <TabsTrigger variant="view-switcher" value="schedule" className="gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Jadwal dan matriks Gantt</span>
              </TabsTrigger>
              <TabsTrigger variant="view-switcher" value="boq" className="gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Survei dan BOQ ({boqList.length})</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* TAB 1: KURVA S & LOG FISIK */}
      {activeTab === "progress" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 border-line bg-surface">
              <CardHeader className="pb-2 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-ink-primary">
                    Kurva-S rencana vs realisasi aktual
                  </CardTitle>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    Dihitung otomatis per minggu dari jadwal WBS fisik serta log harian dan mingguan.
                  </p>
                </div>
                <Badge variant="outline" className="text-[11px] font-mono tabular-nums">
                  {chartData.filter((d) => d.actual !== null).length} / {chartData.length} minggu
                </Badge>
              </CardHeader>
              <CardContent className="p-4">
                {chartData.length === 0 ? (
                  <EmptyState
                    icon={<TrendingUp className="w-8 h-8 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />}
                    title="Belum ada jadwal WBS untuk Kurva-S"
                    description="Tambahkan item pekerjaan fisik beserta rentang tanggal di tab Item pekerjaan WBS untuk menampilkan Kurva-S."
                  />
                ) : (
                  <SCurveChart
                    data={chartData}
                    prefersReducedMotion={prefersReducedMotion}
                  />
                )}
              </CardContent>
            </Card>

            {canEditProjects ? (
              <Card className="border-brand-border bg-brand-subtle/40">
                <CardHeader className="pb-2 border-b border-brand-border/60">
                  <div className="flex items-center gap-1.5 text-brand-subtle-text font-semibold text-xs">
                    <Activity className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    Catat progres harian cepat
                  </div>
                  <p className="text-[11px] text-ink-secondary">
                    Catat progres lapangan harian ke item WBS proyek.
                  </p>
                </CardHeader>
                <CardContent className="p-3.5">
                  <form onSubmit={handleQuickSubmit} className="space-y-2.5 text-xs">
                    <div>
                      <label htmlFor="quick-wi" className="text-[11px] font-medium text-ink-primary block mb-1">
                        Pekerjaan fisik (WBS)
                      </label>
                      <Select
                        value={activeQuickWorkItemId}
                        onValueChange={handleQuickWorkItemSelect}
                        disabled={!canRecordProgress || physicalWorkItems.length === 0}
                      >
                        <SelectTrigger id="quick-wi" className="h-9 text-xs">
                          <SelectValue placeholder="Pilih pekerjaan fisik" />
                        </SelectTrigger>
                        <SelectContent>
                          {physicalWorkItems.map((wi) => (
                            <SelectItem key={wi.id} value={wi.id}>
                              {wi.name} ({wi.weight}%)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="quick-date" className="text-[11px] font-medium text-ink-primary block mb-1">
                          Tanggal
                        </label>
                        <Input
                          id="quick-date"
                          type="date"
                          value={quickDate}
                          onChange={(e) => setQuickDate(e.target.value)}
                          disabled={!canRecordProgress}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="quick-weather" className="text-[11px] font-medium text-ink-primary block mb-1">
                          Cuaca
                        </label>
                        <Select
                          value={quickWeather}
                          onValueChange={(v: "Cerah" | "Hujan" | "Berawan") => setQuickWeather(v)}
                          disabled={!canRecordProgress}
                        >
                          <SelectTrigger id="quick-weather" className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Cerah">
                              <span className="flex items-center gap-1.5">
                                <Sun className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                                <span>Cerah</span>
                              </span>
                            </SelectItem>
                            <SelectItem value="Berawan">
                              <span className="flex items-center gap-1.5">
                                <CloudSun className="w-3.5 h-3.5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                                <span>Berawan</span>
                              </span>
                            </SelectItem>
                            <SelectItem value="Hujan">
                              <span className="flex items-center gap-1.5">
                                <CloudRain className="w-3.5 h-3.5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                                <span>Hujan</span>
                              </span>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quick-activity" className="text-[11px] font-medium text-ink-primary block mb-1">
                        Aktivitas lapangan
                      </label>
                      <Input
                        id="quick-activity"
                        placeholder="Contoh: Pemasangan bronjong dan cerucuk"
                        value={quickActivity}
                        onChange={(e) => setQuickActivity(e.target.value)}
                        disabled={!canRecordProgress}
                        className="h-9 text-xs"
                      />
                    </div>

                    {physicalWorkItems.length === 0 ? (
                      <div className="p-2.5 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-[11px] space-y-1">
                        <p className="font-semibold">Belum ada item pekerjaan fisik.</p>
                        <p>Progres item material dihitung otomatis melalui alur PO, GR, dan BAST.</p>
                      </div>
                    ) : quickIsWeeklyOnly ? (
                      <div className="p-2.5 rounded-md border bg-status-info-bg border-status-info-border text-status-info-text text-[11px] space-y-1">
                        <p className="font-semibold">Mode pelaporan mingguan</p>
                        <p>Item WBS ini dicatat lewat Log mingguan agar progres tidak terhitung ganda.</p>
                      </div>
                    ) : quickHasTargetVolume ? (
                      <div className="px-2.5 py-2 rounded-md border border-brand-border bg-surface text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-brand-subtle-text font-mono tabular-nums">
                            {quickVolumeMeta.sourceLabel}
                          </span>
                          <span className="font-mono tabular-nums text-ink-secondary">
                            Target: <strong className="text-ink-primary">{quickVolumeMeta.targetVolume} {quickVolumeMeta.unit}</strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-ink-secondary">
                          <span>
                            Terealisasi: <strong className="text-ink-primary">{quickPriorCumulative} {quickVolumeMeta.unit}</strong>
                          </span>
                          <span>
                            Sisa: <strong className="text-status-warning-text">{quickCurrentRemaining} {quickVolumeMeta.unit}</strong>
                            {quickInputVolNum > 0 && (
                              <span className="text-brand-subtle-text font-semibold">
                                {" -> "}{quickNextRemaining} {quickVolumeMeta.unit}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-[11px] space-y-1.5">
                        <p className="font-semibold">
                          Wajib ada USPK atau SPK terlebih dahulu.
                        </p>
                        <p>
                          Target volume dan satuan item fisik ini ditarik otomatis dari USPK/SPK (termasuk Swakelola).
                        </p>
                        <Link
                          href={`/workspace/${projectId}/procurement?track=jasa`}
                          className="inline-flex items-center font-semibold underline hover:opacity-80"
                        >
                          Buka pengadaan jasa (USPK dan SPK)
                        </Link>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="quick-volume" className="text-[11px] font-medium text-ink-primary flex items-center justify-between mb-1">
                          <span>Volume hari ini</span>
                          {quickHasTargetVolume && (
                            <span className="text-[10px] font-mono text-ink-muted">
                              ({quickVolumeMeta.unit})
                            </span>
                          )}
                        </label>
                        <div className="flex items-center gap-1">
                          <Input
                            id="quick-volume"
                            type="number"
                            min="0.01"
                            step="any"
                            placeholder="0"
                            value={quickVolume}
                            onChange={(e) =>
                              setQuickVolume(e.target.value === "" ? "" : Number(e.target.value))
                            }
                            disabled={!canRecordProgress || !quickHasTargetVolume || quickIsWeeklyOnly}
                            className="h-9 text-xs font-mono tabular-nums"
                          />
                          {quickHasTargetVolume && (
                            <span className="h-9 px-2 rounded-md border border-line bg-surface text-[11px] font-mono font-semibold text-ink-secondary flex items-center shrink-0">
                              {quickVolumeMeta.unit}
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <label htmlFor="quick-percent" className="text-[11px] font-medium text-ink-primary flex items-center justify-between mb-1">
                          <span>Progres item (%)</span>
                          {quickHasTargetVolume && (
                            <span className="text-[10px] font-mono font-semibold text-brand-subtle-text">
                              Otomatis
                            </span>
                          )}
                        </label>
                        <Input
                          id="quick-percent"
                          type="number"
                          min="0"
                          max="100"
                          placeholder="0 sampai 100"
                          value={quickDisplayedPercent}
                          readOnly
                          disabled={!canRecordProgress || !quickHasTargetVolume}
                          className="h-9 text-xs font-mono tabular-nums bg-surface-hover font-semibold text-brand-subtle-text"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="quick-manpower" className="text-[11px] font-medium text-ink-primary block mb-1">
                          Tenaga kerja
                        </label>
                        <Input
                          id="quick-manpower"
                          type="number"
                          min="0"
                          step="1"
                          placeholder="Contoh: 8"
                          value={quickManpower}
                          onChange={(e) =>
                            setQuickManpower(
                              e.target.value === "" ? "" : Math.max(0, Math.round(Number(e.target.value)))
                            )
                          }
                          disabled={!canRecordProgress || quickIsWeeklyOnly}
                          className="h-9 text-xs font-mono tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="quick-notes" className="text-[11px] font-medium text-ink-primary block mb-1">
                          Catatan kendala atau alat
                        </label>
                        <Input
                          id="quick-notes"
                          placeholder="Contoh: Alat berat siap"
                          value={quickNotes}
                          onChange={(e) => setQuickNotes(e.target.value)}
                          disabled={!canRecordProgress || quickIsWeeklyOnly}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        !canRecordProgress ||
                        isQuickSubmitting ||
                        physicalWorkItems.length === 0 ||
                        !quickHasTargetVolume ||
                        quickIsWeeklyOnly
                      }
                      className="w-full h-9 text-xs font-medium gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {isQuickSubmitting ? "Menyimpan progres..." : "Simpan progres harian"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : (
              <Card className="border-line bg-surface p-4 text-xs text-ink-secondary text-center flex flex-col items-center justify-center">
                <HardHat className="w-8 h-8 text-ink-muted mb-2" strokeWidth={1.75} aria-hidden="true" />
                <p className="font-semibold text-ink-primary">Akses baca saja</p>
                <p className="text-[11px] mt-1">
                  Hanya PIC proyek atau Admin yang dapat mencatat progres harian.
                </p>
              </Card>
            )}
          </div>

          {/* Tabel Log Harian Berpaginasi */}
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat progres harian ({projectDaily.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Daftar realisasi volume harian dan kondisi cuaca lapangan.
                </p>
              </div>
              {canRecordProgress && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDailyDialogOpen(true)}
                  className="h-9 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buka form harian
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={dailyColumns}
                data={pagedDaily}
                keyExtractor={(log) => log.id}
                emptyState={{
                  title: "Belum ada laporan progres harian",
                  description: "Catat laporan harian untuk memantau perkembangan volume pekerjaan di lapangan.",
                }}
                className="border-0 rounded-none"
              />

              {projectDaily.length > 0 && totalDailyPages > 1 && (
                <div className="p-3 border-t border-line-subtle flex items-center justify-between text-xs text-ink-secondary tabular-nums">
                  <span>
                    Halaman {dailyPage} dari {totalDailyPages} ({projectDaily.length} log)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={dailyPage <= 1}
                      onClick={() => setDailyPage((p) => Math.max(1, p - 1))}
                      className="h-8 text-xs"
                    >
                      Sebelumnya
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={dailyPage >= totalDailyPages}
                      onClick={() => setDailyPage((p) => Math.min(totalDailyPages, p + 1))}
                      className="h-8 text-xs"
                    >
                      Berikutnya
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tabel Log Mingguan */}
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Evaluasi Kurva-S mingguan ({projectWeekly.length})
                </CardTitle>
              </div>
              {canRecordProgress && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWeeklyDialogOpen(true)}
                  className="h-9 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat log mingguan
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={weeklyColumns}
                data={projectWeekly}
                keyExtractor={(wp) => wp.id}
                emptyState={{
                  title: "Belum ada evaluasi mingguan tercatat",
                  description: "Catat laporan mingguan untuk melacak rencana terhadap realisasi progres proyek.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: ITEM PEKERJAAN (WBS CRUD) & LIST HASIL INPUT PROGRES */}
      {activeTab === "work-items" && (
        <div className="space-y-4">
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="p-4 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Daftar item pekerjaan (WBS)
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Kelola tugas fisik dan material, jadwal rencana, serta bobot kontribusi proyek (target total 100%).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono tabular-nums font-medium px-2.5 py-1.5 rounded bg-sidebar border border-line-subtle text-ink-secondary">
                  Total bobot:{" "}
                  <b
                    className={
                      totalWeight === 100
                        ? "text-brand-subtle-text"
                        : "text-status-warning-text"
                    }
                  >
                    {totalWeight}%
                  </b>
                </span>
                {canEditProjects && (
                  <Button
                    size="sm"
                    onClick={handleOpenAddWbs}
                    className="h-9 gap-1.5 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah item WBS
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={wbsColumns}
                data={workItems}
                keyExtractor={(wi) => wi.id}
                getRowClassName={(wi) =>
                  wbsLogWorkItemFilter === wi.id ? "bg-brand-subtle" : undefined
                }
                emptyState={{
                  title: "Belum ada item pekerjaan WBS",
                  description: "Tambahkan item pekerjaan untuk mengukur progres fisik proyek secara terstruktur.",
                  actionLabel: canEditProjects ? "Tambah item WBS" : undefined,
                  onAction: canEditProjects ? handleOpenAddWbs : undefined,
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* List Hasil Input Progres Harian & Mingguan per Proyek / Item WBS */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-surface p-4 rounded-lg border border-line">
              <div>
                <h3 className="text-sm font-semibold text-ink-primary">
                  Daftar hasil input progres harian dan mingguan
                </h3>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Pantau seluruh catatan realisasi harian dan evaluasi mingguan pada item pekerjaan proyek ini.
                </p>
              </div>

              {canRecordProgress && workItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleOpenDailyDialog(
                        wbsLogWorkItemFilter !== "ALL" ? wbsLogWorkItemFilter : undefined
                      )
                    }
                    className="h-9 text-xs gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Log harian
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      handleOpenWeeklyDialog(
                        wbsLogWorkItemFilter !== "ALL" ? wbsLogWorkItemFilter : undefined
                      )
                    }
                    className="h-9 text-xs gap-1.5 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Log mingguan
                  </Button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 bg-surface p-3 rounded-lg border border-line">
              <div className="relative flex-1">
                <label htmlFor="wbs-log-search" className="text-[11px] font-medium text-ink-secondary block mb-1">
                  Cari catatan progres
                </label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                  <Input
                    id="wbs-log-search"
                    type="text"
                    placeholder="Contoh: galian, minggu 1, atau nama pencatat"
                    value={wbsLogSearch}
                    onChange={(e) => setWbsLogSearch(e.target.value)}
                    className="pl-9 pr-8 text-xs h-9"
                  />
                  {wbsLogSearch && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian log progres"
                      onClick={() => setWbsLogSearch("")}
                      className="absolute right-2.5 top-2.5 rounded text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full sm:w-[260px]">
                <label htmlFor="wbs-log-item-filter" className="text-[11px] font-medium text-ink-secondary block mb-1">
                  Saring item pekerjaan WBS
                </label>
                <Select value={wbsLogWorkItemFilter} onValueChange={setWbsLogWorkItemFilter}>
                  <SelectTrigger id="wbs-log-item-filter" className="h-9 text-xs">
                    <SelectValue placeholder="Semua item WBS" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua item WBS ({workItems.length})</SelectItem>
                    {workItems.map((wi) => (
                      <SelectItem key={wi.id} value={wi.id}>
                        {wi.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(wbsLogWorkItemFilter !== "ALL" || Boolean(wbsLogSearch.trim())) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setWbsLogWorkItemFilter("ALL");
                    setWbsLogSearch("");
                  }}
                  className="h-9 text-xs text-ink-secondary hover:text-ink-primary gap-1.5 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Atur ulang</span>
                </Button>
              )}
            </div>

            <ProgressLogTables
              dailyLogs={filteredWbsDaily}
              weeklyLogs={filteredWbsWeekly}
              projectById={projectByIdMap}
              activePeriodTab={wbsPeriodTab}
              onPeriodTabChange={setWbsPeriodTab}
              showProjectColumn={false}
              tableDensity={tableDensity}
              isLoading={isLoading}
              loadError={loadError}
              onRetryLoad={() => void refreshProjectsSlice({ broadcast: false })}
              hasActiveFilters={wbsLogWorkItemFilter !== "ALL" || Boolean(wbsLogSearch.trim())}
              onResetFilters={() => {
                setWbsLogWorkItemFilter("ALL");
                setWbsLogSearch("");
              }}
              canEdit={canRecordProgress}
              onEditDaily={handleOpenEditDailyLog}
              onDeleteDaily={(log) =>
                setDeleteTarget({
                  kind: "dailyLog",
                  id: log.id,
                  label: `Log harian ${formatIDDate(log.date)} (${log.workItemName})`,
                })
              }
              onEditWeekly={handleOpenEditWeeklyLog}
              onDeleteWeekly={(wp) =>
                setDeleteTarget({
                  kind: "weeklyLog",
                  id: wp.id,
                  label: `Laporan mingguan "${wp.period}"`,
                })
              }
            />
          </div>
        </div>
      )}

      {/* TAB 3: JADWAL & MATRIKS GANTT */}
      {activeTab === "schedule" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4 border-line bg-surface">
              <span className="text-xs text-ink-secondary font-medium block">
                Jadwal baseline awal
              </span>
              <div className="mt-1 font-mono tabular-nums text-sm font-bold text-ink-primary">
                {formatIDDate(project.baselineStartDate)} sampai {formatIDDate(project.baselineEndDate)}
              </div>
              <span className="text-[11px] text-ink-muted tabular-nums block mt-1">
                Durasi baseline: {baselineDays} hari
              </span>
            </Card>

            <Card className="p-4 border-brand-border bg-brand-subtle">
              <span className="text-xs text-brand-subtle-text font-semibold block">
                Target selesai saat ini
              </span>
              <div className="mt-1 font-mono tabular-nums text-sm font-bold text-brand-subtle-text">
                {formatIDDate(project.targetEndDate)}
              </div>
              <span className="text-[11px] text-ink-secondary tabular-nums block mt-1">
                Total durasi berjalan: {targetDays} hari
              </span>
            </Card>

            <Card className="p-4 border-line bg-surface flex flex-col justify-between gap-2">
              <div>
                <span className="text-xs text-ink-secondary font-medium block">
                  Deviasi dan riwayat adendum
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className={cn(
                      "font-mono tabular-nums text-sm font-bold",
                      project.scheduleVarianceDays > 0
                        ? "text-status-danger-text"
                        : "text-brand-subtle-text"
                    )}
                  >
                    {project.scheduleVarianceDays > 0
                      ? `+${project.scheduleVarianceDays} hari deviasi`
                      : "Sesuai jadwal"}
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    ({(project.revisions || []).length}x revisi)
                  </span>
                </div>
              </div>
              {canEditProjects && (
                <Button
                  size="sm"
                  onClick={() => setRevisionDialogOpen(true)}
                  className="w-full text-xs h-9 border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
                >
                  <CalendarClock className="w-3.5 h-3.5 mr-1.5" strokeWidth={1.75} aria-hidden="true" /> Ajukan revisi jadwal
                </Button>
              )}
            </Card>
          </div>

          <ScheduleGanttMatrix
            project={project}
            dailyProgress={projectDaily}
            weeklyProgress={projectWeekly}
            pos={pos}
            grs={grs}
            goodsHandovers={goodsHandovers}
            spkContracts={spkContracts}
            canEdit={canEditProjects}
            onGoToWorkItems={() => handleTabChange("work-items")}
            onUpdateSchedule={handleUpdateSchedule}
          />

          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="p-4 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat perubahan jadwal (adendum)
                </CardTitle>
              </div>
              <span className="text-xs text-ink-secondary font-mono tabular-nums">
                {(project.revisions || []).length} catatan riwayat
              </span>
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={revisionColumns}
                data={project.revisions || []}
                keyExtractor={(rev) => rev.id}
                emptyState={{
                  title: "Belum pernah dilakukan revisi jadwal",
                  description: "Proyek masih berjalan sesuai baseline awal.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: SURVEY & BOQ (CRUD REAL DB) */}
      {activeTab === "boq" && (
        <div className="space-y-4">
          <Card className="p-4 bg-sidebar border-line">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-brand-subtle-text tracking-wider">
                  <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Informasi lokasi dan survei teknis proyek</span>
                </div>
                <p className="text-ink-primary font-medium">
                  Lokasi kebun: {project.locationName || "-"}
                  {project.blockCode ? ` | Blok: ${project.blockCode}` : ""}
                </p>
              </div>
              <div className="text-[11px] text-ink-secondary font-mono tabular-nums">
                Tanggal baseline: {formatIDDate(project.baselineStartDate)} | PIC: {project.picName || "-"}
              </div>
            </div>
          </Card>

          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="p-4 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Rencana anggaran BOQ ({boqList.length} item)
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Rincian volume, satuan, harga satuan, dan nilai total pekerjaan.
                </p>
              </div>
              {canEditProjects && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingBoqItem(null);
                    setBoqCode(`BOQ-${String(boqList.length + 1).padStart(3, "0")}`);
                    setBoqName("");
                    setBoqVolume(1);
                    setBoqUnit("M3");
                    setBoqUnitPrice(100000);
                    setBoqWeight(5);
                    setBoqDialogOpen(true);
                  }}
                  className="h-9 gap-1.5 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah item BOQ
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={boqColumns}
                data={boqList}
                keyExtractor={(boq) => boq.id}
                emptyState={{
                  title: "Belum ada rincian BOQ terdaftar",
                  description: "Tambahkan item BOQ untuk mencatat estimasi volume dan biaya pekerjaan secara rinci.",
                }}
                className="border-0 rounded-none"
              />

              {boqList.length > 0 && (
                <div className="p-4 border-t border-line-subtle bg-sidebar flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-ink-secondary font-medium tabular-nums">
                    Total nilai BOQ ({boqList.length} item):
                  </span>
                  <div className="flex items-center gap-4 font-mono tabular-nums">
                    <span>
                      Total bobot: <strong className="text-ink-primary">{totalBoqWeight}%</strong>
                    </span>
                    <strong className="text-base text-brand-subtle-text">
                      <CurrencyText value={totalBoqValue} />
                    </strong>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Dialog Tambah / Edit WBS */}
      <Dialog open={wbsDialogOpen} onOpenChange={setWbsDialogOpen}>
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {editingWorkItem ? "Ubah item pekerjaan (WBS)" : "Tambah item pekerjaan (WBS)"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tentukan komponen pekerjaan dan bobot kontribusi progres terhadap proyek.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveWbs} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
            <div>
              <label htmlFor="wbs-name" className="font-semibold block mb-1 text-ink-primary">
                Nama item pekerjaan <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="wbs-name"
                value={wiName}
                onChange={(e) => setWiName(e.target.value)}
                placeholder="Contoh: Galian saluran utama"
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wbs-type" className="font-semibold block mb-1 text-ink-primary">
                  Tipe pekerjaan
                </label>
                <Select value={wiType} onValueChange={(v: "Physical" | "Material") => setWiType(v)}>
                  <SelectTrigger id="wbs-type" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Physical">Pekerjaan fisik</SelectItem>
                    <SelectItem value="Material">Komponen material</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label htmlFor="wbs-weight" className="font-semibold block mb-1 text-ink-primary">
                  Bobot (%) <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id="wbs-weight"
                  type="number"
                  min="1"
                  max="100"
                  value={wiWeight}
                  onChange={(e) => setWiWeight(Number(e.target.value))}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wbs-start" className="font-semibold block mb-1">
                  Tanggal mulai
                </label>
                <Input
                  id="wbs-start"
                  type="date"
                  value={wiStartDate}
                  onChange={(e) => setWiStartDate(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="wbs-end" className="font-semibold block mb-1">
                  Tanggal selesai
                </label>
                <Input
                  id="wbs-end"
                  type="date"
                  value={wiEndDate}
                  onChange={(e) => setWiEndDate(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wbs-proc" className="font-semibold block mb-1">
                  Metode pengadaan
                </label>
                <Select
                  value={wiProcurementType}
                  onValueChange={(v: ProcurementType) => setWiProcurementType(v)}
                >
                  <SelectTrigger id="wbs-proc" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Tender">Tender</SelectItem>
                    <SelectItem value="Swakelola">Swakelola</SelectItem>
                    <SelectItem value="Purchase">Pembelian langsung</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label htmlFor="wbs-mode" className="font-semibold block mb-1">
                  Mode pelaporan
                </label>
                <Select
                  value={wiProgressMode}
                  onValueChange={(v: "Daily" | "Weekly") => setWiProgressMode(v)}
                >
                  <SelectTrigger id="wbs-mode" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Daily">Harian</SelectItem>
                    <SelectItem value="Weekly">Mingguan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label htmlFor="wbs-phase" className="font-semibold block mb-1">
                Fase pelaksanaan
              </label>
              <Select
                value={wiPhase}
                onValueChange={(v: WorkItem["phase"]) => setWiPhase(v)}
              >
                <SelectTrigger id="wbs-phase" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Tender">Persiapan dan tender</SelectItem>
                  <SelectItem value="Physical Execution">Pelaksanaan fisik</SelectItem>
                  <SelectItem value="Supporting Materials">Material pendukung</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="border-t border-line-subtle pt-3 space-y-3">
              <div>
                <label htmlFor="wbs-location" className="font-semibold block mb-1 text-ink-primary">
                  Unit operasional (UO)
                </label>
                <Select
                  value={wiLocationId || "__project_default__"}
                  onValueChange={(v) => setWiLocationId(v === "__project_default__" ? "" : v)}
                >
                  <SelectTrigger id="wbs-location" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__project_default__">
                      Ikuti lokasi proyek ({project.locationName || "Belum ditentukan"})
                    </SelectItem>
                    {wbsLocationOptions.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.code} - {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="wbs-unit" className="font-semibold block mb-1 text-ink-primary">
                    Satuan (UoM)
                  </label>
                  <Input
                    id="wbs-unit"
                    type="text"
                    maxLength={30}
                    value={wiUnit}
                    onChange={(e) => setWiUnit(e.target.value)}
                    placeholder="M atau U"
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="wbs-planned-volume" className="font-semibold block mb-1 text-ink-primary">
                    Target volume (Plan Qty)
                  </label>
                  <Input
                    id="wbs-planned-volume"
                    type="number"
                    min={0}
                    step="any"
                    value={wiPlannedVolume}
                    onChange={(e) => setWiPlannedVolume(e.target.value)}
                    placeholder="0"
                    className="h-9 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWbsDialogOpen(false)}
                className="h-9 text-xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingWbs}
                className="h-9 text-xs"
              >
                {isSavingWbs ? "Menyimpan item WBS..." : "Simpan item WBS"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Tambah / Ubah BOQ */}
      <Dialog
        open={boqDialogOpen}
        onOpenChange={(open) => {
          setBoqDialogOpen(open);
          if (!open) setEditingBoqItem(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {editingBoqItem ? "Ubah item survei dan BOQ" : "Tambah item survei dan BOQ"}
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary">
              Tambahkan rincian item kuantitas dan harga satuan anggaran proyek.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveBoq} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="boq-code" className="font-semibold block mb-1">
                  Kode item
                </label>
                <Input
                  id="boq-code"
                  value={boqCode}
                  onChange={(e) => setBoqCode(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="boq-name" className="font-semibold block mb-1 text-ink-primary">
                  Uraian pekerjaan <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id="boq-name"
                  value={boqName}
                  onChange={(e) => setBoqName(e.target.value)}
                  placeholder="Contoh: Beton K-225 gorong-gorong"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="boq-vol" className="font-semibold block mb-1">
                  Volume
                </label>
                <Input
                  id="boq-vol"
                  type="number"
                  min="0.01"
                  step="any"
                  value={boqVolume}
                  onChange={(e) => setBoqVolume(Number(e.target.value))}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="boq-unit" className="font-semibold block mb-1">
                  Satuan
                </label>
                <Input
                  id="boq-unit"
                  value={boqUnit}
                  onChange={(e) => setBoqUnit(e.target.value)}
                  placeholder="Contoh: M3, M1, Unit"
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label htmlFor="boq-weight" className="font-semibold block mb-1">
                  Bobot (%)
                </label>
                <Input
                  id="boq-weight"
                  type="number"
                  min="0"
                  max="100"
                  value={boqWeight}
                  onChange={(e) => setBoqWeight(Number(e.target.value))}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="boq-price" className="font-semibold block mb-1">
                Harga satuan (Rp)
              </label>
              <Input
                id="boq-price"
                type="number"
                min="0"
                value={boqUnitPrice}
                onChange={(e) => setBoqUnitPrice(Number(e.target.value))}
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-ink-muted mt-1">
                Estimasi total: <strong className="text-ink-primary font-mono tabular-nums">{formatIDR(boqVolume * boqUnitPrice)}</strong>
              </p>
            </div>

            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBoqDialogOpen(false)}
                className="h-9 text-xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingBoq}
                className="h-9 text-xs"
              >
                {isSavingBoq ? "Menyimpan item BOQ..." : "Simpan item BOQ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit Log Progres Harian / Mingguan */}
      <Dialog
        open={!!editingProgressLog}
        onOpenChange={(open) => {
          if (!open) setEditingProgressLog(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {editingProgressLog?.kind === "weekly"
                ? "Ubah evaluasi progres mingguan"
                : "Ubah log progres harian"}
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary">
              Perubahan volume atau periode akan menghitung ulang progres kumulatif WBS dan proyek secara otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProgressEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              {editingProgressLog?.kind === "daily" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-daily-date" className="font-semibold block mb-1">
                        Tanggal kegiatan
                      </label>
                      <Input
                        id="edit-daily-date"
                        type="date"
                        value={editLogDate}
                        onChange={(e) => setEditLogDate(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-daily-weather" className="font-semibold block mb-1">
                        Cuaca
                      </label>
                      <Select
                        value={editLogWeather}
                        onValueChange={(v: "Cerah" | "Hujan" | "Berawan") => setEditLogWeather(v)}
                      >
                        <SelectTrigger id="edit-daily-weather" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Cerah">Cerah</SelectItem>
                          <SelectItem value="Berawan">Berawan</SelectItem>
                          <SelectItem value="Hujan">Hujan</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="edit-daily-activity" className="font-semibold block mb-1">
                      Uraian aktivitas
                    </label>
                    <Input
                      id="edit-daily-activity"
                      value={editLogActivity}
                      onChange={(e) => setEditLogActivity(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-daily-vol" className="font-semibold block mb-1">
                        Volume ({editingProgressLog.log.unit || "Unit"})
                      </label>
                      <Input
                        id="edit-daily-vol"
                        type="number"
                        min="0"
                        step="any"
                        value={editLogActualVolume}
                        onChange={(e) =>
                          setEditLogActualVolume(e.target.value === "" ? "" : Number(e.target.value))
                        }
                        className="h-9 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-daily-manpower" className="font-semibold block mb-1">
                        Tenaga kerja (orang)
                      </label>
                      <Input
                        id="edit-daily-manpower"
                        type="number"
                        min="0"
                        step="1"
                        value={editLogManpower}
                        onChange={(e) =>
                          setEditLogManpower(
                            e.target.value === "" ? "" : Math.max(0, Math.round(Number(e.target.value)))
                          )
                        }
                        className="h-9 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </>
              ) : editingProgressLog?.kind === "weekly" ? (
                <>
                  <div>
                    <label htmlFor="edit-weekly-period" className="font-semibold block mb-1">
                      Nama periode
                    </label>
                    <Input
                      id="edit-weekly-period"
                      value={editLogPeriod}
                      onChange={(e) => setEditLogPeriod(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-weekly-start" className="font-semibold block mb-1">
                        Tanggal mulai
                      </label>
                      <Input
                        id="edit-weekly-start"
                        type="date"
                        value={editLogStartDate}
                        onChange={(e) => setEditLogStartDate(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-weekly-end" className="font-semibold block mb-1">
                        Tanggal selesai
                      </label>
                      <Input
                        id="edit-weekly-end"
                        type="date"
                        value={editLogEndDate}
                        onChange={(e) => setEditLogEndDate(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-weekly-planned" className="font-semibold block mb-1">
                        Rencana baseline (%)
                      </label>
                      <Input
                        id="edit-weekly-planned"
                        type="number"
                        min="0"
                        max="100"
                        value={editLogPlannedProgress}
                        onChange={(e) => setEditLogPlannedProgress(Number(e.target.value))}
                        className="h-9 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-weekly-vol" className="font-semibold block mb-1">
                        Volume ({editingProgressLog.log.unit || "Unit"})
                      </label>
                      <Input
                        id="edit-weekly-vol"
                        type="number"
                        min="0"
                        step="any"
                        value={editLogActualVolume}
                        onChange={(e) =>
                          setEditLogActualVolume(e.target.value === "" ? "" : Number(e.target.value))
                        }
                        className="h-9 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </>
              ) : null}
              <div>
                <label htmlFor="edit-log-notes" className="font-semibold block mb-1">
                  Catatan evaluasi atau kendala
                </label>
                <Input
                  id="edit-log-notes"
                  value={editLogNotes}
                  onChange={(e) => setEditLogNotes(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingProgressLog(null)}
                disabled={isSavingProgressEdit}
                className="h-9 text-xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingProgressEdit}
                className="h-9 text-xs"
              >
                {isSavingProgressEdit ? "Menyimpan perubahan..." : "Simpan perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Hapus WBS / BOQ / Log Progres */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Hapus data proyek</DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-1">
              Data {deleteTarget?.label} akan dihapus permanen dari proyek ini dan tidak dapat dikembalikan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="h-9 text-xs"
            >
              Hapus data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Modals Progres & Revisi */}
      <DailyProgressDialog
        open={dailyDialogOpen}
        onOpenChange={(open) => {
          setDailyDialogOpen(open);
          if (!open) setDialogPreselectedWorkItemId(undefined);
        }}
        project={project}
        preselectedWorkItemId={dialogPreselectedWorkItemId}
      />
      <WeeklyProgressDialog
        open={weeklyDialogOpen}
        onOpenChange={(open) => {
          setWeeklyDialogOpen(open);
          if (!open) setDialogPreselectedWorkItemId(undefined);
        }}
        project={project}
        preselectedWorkItemId={dialogPreselectedWorkItemId}
      />
      <ScheduleRevisionDialog
        open={revisionDialogOpen}
        onOpenChange={setRevisionDialogOpen}
        project={project}
      />
    </div>
  );
}

export default function UnifiedExecutionHub() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-ink-secondary">
          Memuat data pelaksanaan proyek...
        </div>
      }
    >
      <UnifiedExecutionHubContent />
    </Suspense>
  );
}
