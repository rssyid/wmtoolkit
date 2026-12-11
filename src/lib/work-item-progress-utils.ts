import type {
  DailyProgressRecord,
  Project,
  SPKContract,
  USPKItem,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";
import { parseLocalDate } from "@/lib/gantt-matrix-utils";

export interface ResolvedVolumeTarget {
  targetVolume: number;
  unit: string;
  sourceType: "SPK" | "USPK" | "LOG" | "NONE";
  sourceLabel: string;
  spk?: SPKContract;
  uspk?: USPKItem;
}

export interface AutoSCurvePoint {
  week: string;
  plan: number;
  actual: number | null;
  variance: number | null;
}

/**
 * Mengidentifikasi apakah item pekerjaan WBS termasuk kategori pekerjaan fisik.
 */
export function isPhysicalWorkItem(wi: WorkItem): boolean {
  return wi.type === "Physical" || wi.phase === "Physical Execution";
}

/**
 * Menyaring hanya item pekerjaan fisik untuk form input realisasi progres.
 * Item Material berjalan otomatis dari PO/GR/BAST.
 */
export function filterPhysicalWorkItems(workItems: WorkItem[]): WorkItem[] {
  return (workItems || []).filter(isPhysicalWorkItem);
}

/**
 * Menyaring item pekerjaan (WBS) untuk dokumen Purchase Requisition (PR).
 * Item fase Physical Execution dikecualikan karena dikelola melalui jalur jasa (USPK/SPK).
 */
export function filterWorkItemsForPr(workItems: WorkItem[]): WorkItem[] {
  return (workItems || []).filter((wi) => wi.phase !== "Physical Execution");
}

/**
 * Menyaring item pekerjaan (WBS) untuk dokumen Usulan SPK (USPK).
 * Item fase Supporting Materials dan material-only dikecualikan karena dikelola melalui jalur pengadaan barang (PR/PO).
 */
export function filterWorkItemsForUspk(workItems: WorkItem[]): WorkItem[] {
  return (workItems || []).filter(
    (wi) => isPhysicalWorkItem(wi) && wi.phase !== "Supporting Materials"
  );
}

const USPK_STATUS_PRIORITY: Record<USPKItem["status"], number> = {
  APPROVED: 3,
  SUBMITTED: 2,
  DRAFT: 1,
  REJECTED: 0,
};

const SPK_STATUS_PRIORITY: Record<SPKContract["status"], number> = {
  ACTIVE: 3,
  CLOSED: 2,
  DRAFT: 1,
};

/**
 * Mengambil volume target dan satuan secara otomatis untuk suatu item pekerjaan,
 * dengan prioritas: SPK terpilih -> SPK item terkait -> USPK aktif -> log progres harian sebelumnya.
 */
export function resolveWorkItemVolumeTarget(params: {
  workItemId: string;
  projectId: string;
  spkContracts: SPKContract[];
  uspks: USPKItem[];
  dailyProgress?: DailyProgressRecord[];
  selectedSpkId?: string;
  strictSource?: boolean;
}): ResolvedVolumeTarget {
  const {
    workItemId,
    projectId,
    spkContracts,
    uspks,
    dailyProgress = [],
    selectedSpkId,
    strictSource = false,
  } = params;

  const projectSpks = (spkContracts || []).filter(
    (s) => s.projectId === projectId && !s.deletedAt
  );

  // Prioritas 1: SPK yang dipilih langsung pada form (hanya jika sesuai workItemId)
  if (selectedSpkId && selectedSpkId !== "none") {
    const chosenSpk = projectSpks.find((s) => s.id === selectedSpkId);
    if (
      chosenSpk &&
      (!chosenSpk.workItemId || chosenSpk.workItemId === workItemId) &&
      (chosenSpk.targetVolume ?? 0) > 0
    ) {
      return {
        targetVolume: Number(chosenSpk.targetVolume),
        unit: chosenSpk.unit?.trim() || "M3",
        sourceType: "SPK",
        sourceLabel: `SPK ${chosenSpk.spkNumber}`,
        spk: chosenSpk,
      };
    }
  }

  // Prioritas 2: SPK aktif milik workItemId (kecuali pengguna memilih mode Swakelola/"none")
  if (workItemId && selectedSpkId !== "none") {
    const matchingSpks = projectSpks
      .filter((s) => s.workItemId === workItemId && (s.targetVolume ?? 0) > 0)
      .sort((a, b) => {
        const pDiff = (SPK_STATUS_PRIORITY[b.status] || 0) - (SPK_STATUS_PRIORITY[a.status] || 0);
        if (pDiff !== 0) return pDiff;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });

    if (matchingSpks.length > 0) {
      const spk = matchingSpks[0];
      return {
        targetVolume: Number(spk.targetVolume),
        unit: spk.unit?.trim() || "M3",
        sourceType: "SPK",
        sourceLabel: `SPK ${spk.spkNumber}`,
        spk,
      };
    }
  }

  // Prioritas 3: USPK aktif (non-rejected) milik workItemId
  if (workItemId) {
    const matchingUspks = (uspks || [])
      .filter(
        (u) =>
          u.projectId === projectId &&
          !u.deletedAt &&
          u.workItemId === workItemId &&
          u.status !== "REJECTED" &&
          (u.targetVolume ?? 0) > 0
      )
      .sort((a, b) => {
        const pDiff = (USPK_STATUS_PRIORITY[b.status] || 0) - (USPK_STATUS_PRIORITY[a.status] || 0);
        if (pDiff !== 0) return pDiff;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });

    if (matchingUspks.length > 0) {
      const uspk = matchingUspks[0];
      return {
        targetVolume: Number(uspk.targetVolume),
        unit: uspk.unit?.trim() || "M3",
        sourceType: "USPK",
        sourceLabel: `USPK ${uspk.uspkNumber}`,
        uspk,
      };
    }

    // Prioritas 4: Target volume & satuan dari log progres harian terakhir (hanya saat non-strict)
    if (!strictSource) {
      const matchingLogs = dailyProgress
        .filter(
          (dp) =>
            dp.projectId === projectId &&
            dp.workItemId === workItemId &&
            dp.periodType !== "WEEKLY" &&
            (dp.plannedVolume ?? dp.targetVolume ?? 0) > 0
        )
        .sort((a, b) => {
          const dDiff = (b.date || "").localeCompare(a.date || "");
          if (dDiff !== 0) return dDiff;
          return (b.recordedAt || "").localeCompare(a.recordedAt || "");
        });

      if (matchingLogs.length > 0) {
        const latestLog = matchingLogs[0];
        const logVol = Number(latestLog.plannedVolume ?? latestLog.targetVolume ?? 0);
        return {
          targetVolume: logVol,
          unit: latestLog.unit?.trim() || "M3",
          sourceType: "LOG",
          sourceLabel: "Log harian sebelumnya",
        };
      }
    }
  }

  return {
    targetVolume: 0,
    unit: "Unit",
    sourceType: "NONE",
    sourceLabel: "",
  };
}

export interface WorkItemSpkProgressInput {
  id: string;
  status: string;
  targetVolume?: number | null;
  deletedAt?: string | Date | null;
}

export interface WorkItemProgressLogInput {
  spkId?: string | null;
  actualVolume?: number | null;
  targetVolume?: number | null;
  progressPercent?: number | null;
  actualProgress?: number | null;
}

/**
 * Mengagregasikan persentase progres fisik WBS (0-100) dari seluruh SPK aktif/selesai
 * (serta kolam Swakelola non-SPK bila ada) terhadap total target volumenya secara konsisten
 * antara server dan Kurva-S agar tidak terjadi penghitungan ganda pada WBS multi-SPK.
 */
export function computeAggregatedWorkItemProgress(params: {
  spks: ReadonlyArray<WorkItemSpkProgressInput>;
  logs: ReadonlyArray<WorkItemProgressLogInput>;
  fallbackTargetVolume?: number;
  treatClosedSpkAsFull?: boolean;
}): number {
  const { spks, logs, fallbackTargetVolume = 0, treatClosedSpkAsFull = false } = params;

  const eligibleSpks = (spks || []).filter(
    (s) =>
      !s.deletedAt &&
      (s.status === "ACTIVE" || s.status === "CLOSED") &&
      Number(s.targetVolume || 0) > 0
  );

  if (eligibleSpks.length > 0) {
    const eligibleSpkIds = new Set(eligibleSpks.map((s) => s.id));
    const realizedBySpkId = new Map<string, number>();
    const swakelolaLogs: WorkItemProgressLogInput[] = [];

    for (const log of logs || []) {
      const vol = Math.max(0, Number(log.actualVolume || 0));
      if (log.spkId && eligibleSpkIds.has(log.spkId)) {
        realizedBySpkId.set(log.spkId, (realizedBySpkId.get(log.spkId) ?? 0) + vol);
      } else if (!log.spkId) {
        swakelolaLogs.push(log);
      }
    }

    let totalTarget = 0;
    let totalRealized = 0;

    for (const spk of eligibleSpks) {
      const spkTarget = Number(spk.targetVolume || 0);
      if (spkTarget <= 0) continue;
      totalTarget += spkTarget;
      const loggedVol = realizedBySpkId.get(spk.id) ?? 0;
      const effectiveRealized =
        treatClosedSpkAsFull && spk.status === "CLOSED"
          ? spkTarget
          : Math.min(spkTarget, loggedVol);
      totalRealized += effectiveRealized;
    }

    if (swakelolaLogs.length > 0) {
      const swakelolaRealized = swakelolaLogs.reduce(
        (sum, l) => sum + Math.max(0, Number(l.actualVolume || 0)),
        0
      );
      const swakelolaTarget =
        Math.max(0, ...swakelolaLogs.map((l) => Number(l.targetVolume || 0))) ||
        (fallbackTargetVolume > 0 ? fallbackTargetVolume : 0);

      if (swakelolaTarget > 0) {
        totalTarget += swakelolaTarget;
        totalRealized += Math.min(swakelolaTarget, swakelolaRealized);
      }
    }

    if (totalTarget > 0) {
      return calculateVolumeProgressPercent(totalRealized, totalTarget, 0);
    }
  }

  const volSum = (logs || []).reduce(
    (sum, l) => sum + Math.max(0, Number(l.actualVolume || 0)),
    0
  );
  const logTarget = Math.max(0, ...(logs || []).map((l) => Number(l.targetVolume || 0)));
  const effectiveTarget = fallbackTargetVolume > 0 ? fallbackTargetVolume : logTarget;

  if (effectiveTarget > 0 && volSum > 0) {
    return calculateVolumeProgressPercent(volSum, effectiveTarget, 0);
  }

  if ((logs || []).length > 0) {
    const fallbackMax = Math.max(
      0,
      ...(logs || []).map((l) => Number(l.actualProgress ?? l.progressPercent ?? 0))
    );
    return Math.min(100, Math.max(0, Math.round(fallbackMax)));
  }

  return 0;
}

/**
 * Menghitung total volume terealisasi dalam satu kolam terpadu dari gabungan log Harian dan Mingguan.
 */
export function computeUnifiedRealizedVolume(params: {
  workItemId: string;
  projectId: string;
  dailyProgress?: DailyProgressRecord[];
  weeklyProgress?: WeeklyProgressRecord[];
  spkId?: string;
  progressMode?: "Daily" | "Weekly";
}): number {
  const {
    workItemId,
    projectId,
    dailyProgress = [],
    weeklyProgress = [],
    spkId,
    progressMode = "Daily",
  } = params;
  const isSwakelolaScope = spkId === "none";
  const activeSpkId = spkId && spkId !== "none" ? spkId : undefined;
  const matchesSpkScope = (logSpkId?: string) => {
    if (isSwakelolaScope) return !logSpkId;
    if (activeSpkId) return logSpkId === activeSpkId;
    return true;
  };

  if (progressMode === "Weekly") {
    const weeklySum = weeklyProgress
      .filter(
        (w) =>
          w.projectId === projectId &&
          w.workItemId === workItemId &&
          matchesSpkScope(w.spkId)
      )
      .reduce((sum, w) => sum + Number(w.actualVolume || 0), 0);

    return Math.round(weeklySum * 1000) / 1000;
  }

  const dailySum = dailyProgress
    .filter(
      (d) =>
        d.projectId === projectId &&
        d.workItemId === workItemId &&
        d.periodType !== "WEEKLY" &&
        matchesSpkScope(d.spkId)
    )
    .reduce((sum, d) => sum + Number(d.actualVolume || 0), 0);

  return Math.round(dailySum * 1000) / 1000;
}

export function computeDailyVolumeInRange(params: {
  workItemId: string;
  projectId: string;
  startDate: string;
  endDate: string;
  dailyProgress?: DailyProgressRecord[];
  spkId?: string;
}): number {
  const {
    workItemId,
    projectId,
    startDate,
    endDate,
    dailyProgress = [],
    spkId,
  } = params;
  const isSwakelolaScope = spkId === "none";
  const activeSpkId = spkId && spkId !== "none" ? spkId : undefined;
  const startMs = parseLocalDate(startDate).getTime();
  const endMs = parseLocalDate(endDate).getTime();

  const total = dailyProgress
    .filter((d) => {
      if (d.projectId !== projectId || d.workItemId !== workItemId) return false;
      if (d.periodType === "WEEKLY") return false;
      if (isSwakelolaScope && d.spkId) return false;
      if (activeSpkId && d.spkId !== activeSpkId) return false;
      const logMs = parseLocalDate(d.date).getTime();
      return logMs >= startMs && logMs <= endMs;
    })
    .reduce((sum, d) => sum + Number(d.actualVolume || 0), 0);

  return Math.round(total * 1000) / 1000;
}

/**
 * Menghitung persentase rencana linear (0-100) dari rentang tanggal mulai hingga selesai pada tanggal acuan.
 */
export function calculateLinearPlannedProgress(
  startDate?: string,
  endDate?: string,
  asOfDate?: string | Date
): number {
  if (!startDate || !endDate) return 0;
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  const asOf = parseLocalDate(asOfDate ?? new Date());

  const startMs = start.getTime();
  const endMs = end.getTime();
  const asOfMs = asOf.getTime();

  if (asOfMs < startMs) return 0;
  if (endMs <= startMs || asOfMs >= endMs) return 100;

  return Math.min(100, Math.max(0, Math.round(((asOfMs - startMs) / (endMs - startMs)) * 100)));
}

/**
 * Mengagregasikan seri Kurva-S mingguan otomatis dari jadwal WBS fisik dan gabungan log Harian + Mingguan.
 */
export function buildAutoSCurveData(params: {
  project: Project;
  workItems: WorkItem[];
  dailyProgress?: DailyProgressRecord[];
  weeklyProgress?: WeeklyProgressRecord[];
  spkContracts?: SPKContract[];
  uspks?: USPKItem[];
  today?: Date;
}): AutoSCurvePoint[] {
  const {
    project,
    workItems,
    dailyProgress = [],
    weeklyProgress = [],
    spkContracts = [],
    uspks = [],
    today = new Date(),
  } = params;

  const physicalItems = filterPhysicalWorkItems(workItems);
  const scopedItems = physicalItems.length > 0 ? physicalItems : workItems;
  if (scopedItems.length === 0) return [];

  const projectDaily = dailyProgress.filter(
    (d) => d.projectId === project.id && d.periodType !== "WEEKLY"
  );
  const projectWeekly = weeklyProgress.filter((w) => w.projectId === project.id);

  const startTimes: number[] = [];
  const endTimes: number[] = [];
  const logTimes: number[] = [];

  if (project.baselineStartDate) startTimes.push(parseLocalDate(project.baselineStartDate).getTime());
  if (project.baselineEndDate) endTimes.push(parseLocalDate(project.baselineEndDate).getTime());
  if (project.targetEndDate) endTimes.push(parseLocalDate(project.targetEndDate).getTime());

  for (const wi of scopedItems) {
    if (wi.startDate) startTimes.push(parseLocalDate(wi.startDate).getTime());
    if (wi.endDate) endTimes.push(parseLocalDate(wi.endDate).getTime());
  }

  for (const d of projectDaily) {
    if (d.date) {
      const t = parseLocalDate(d.date).getTime();
      startTimes.push(t);
      endTimes.push(t);
      logTimes.push(t);
    }
  }

  for (const w of projectWeekly) {
    if (w.startDate) startTimes.push(parseLocalDate(w.startDate).getTime());
    const endRaw = w.endDate || w.startDate;
    if (endRaw) {
      const t = parseLocalDate(endRaw).getTime();
      endTimes.push(t);
      logTimes.push(t);
    }
  }

  const todayLocal = parseLocalDate(today);
  const minStartMs = startTimes.length > 0 ? Math.min(...startTimes) : todayLocal.getTime();
  const maxEndMs = endTimes.length > 0 ? Math.max(...endTimes) : minStartMs + 7 * 86_400_000;
  const latestLogMs = logTimes.length > 0 ? Math.max(...logTimes) : 0;
  const actualCutoffMs = Math.max(todayLocal.getTime(), latestLogMs);

  const startDateObj = new Date(minStartMs);
  const hasAnyLogs = projectDaily.length > 0 || projectWeekly.length > 0;
  const explicitWeightSum = scopedItems.reduce((sum, wi) => sum + (wi.weight || 0), 0);
  const totalWeight = explicitWeightSum > 0 ? explicitWeightSum : scopedItems.length;

  const points: AutoSCurvePoint[] = [];
  let weekIdx = 1;
  const cursor = new Date(
    startDateObj.getFullYear(),
    startDateObj.getMonth(),
    startDateObj.getDate()
  );

  while (cursor.getTime() <= maxEndMs && weekIdx <= 104) {
    const weekStart = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
    const weekEnd = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 6);

    const weightedPlan = scopedItems.reduce((acc, wi) => {
      const wWeight = explicitWeightSum > 0 ? wi.weight || 0 : 1;
      const wiPlan = calculateLinearPlannedProgress(
        wi.startDate || project.baselineStartDate,
        wi.endDate || project.targetEndDate || project.baselineEndDate,
        weekEnd
      );
      return acc + wiPlan * wWeight;
    }, 0);
    const plan = Math.min(100, Math.max(0, Math.round(weightedPlan / totalWeight)));

    let actual: number | null = null;
    let variance: number | null = null;

    if (weekStart.getTime() <= actualCutoffMs && hasAnyLogs) {
      const weightedActual = scopedItems.reduce((acc, wi) => {
        const wWeight = explicitWeightSum > 0 ? wi.weight || 0 : 1;
        const wiSpks = spkContracts.filter(
          (s) => s.projectId === project.id && !s.deletedAt && s.workItemId === wi.id
        );
        const hasEligibleSpks = wiSpks.some(
          (s) => (s.status === "ACTIVE" || s.status === "CLOSED") && (s.targetVolume ?? 0) > 0
        );
        const fallbackTargetMeta = !hasEligibleSpks
          ? resolveWorkItemVolumeTarget({
              workItemId: wi.id,
              projectId: project.id,
              spkContracts,
              uspks,
              strictSource: true,
            })
          : null;

        const isWeeklyMode = wi.progressMode === "Weekly";
        const wiLogsUpTo: WorkItemProgressLogInput[] = isWeeklyMode
          ? projectWeekly
              .filter(
                (w) =>
                  w.workItemId === wi.id &&
                  parseLocalDate(w.endDate || w.startDate).getTime() <= weekEnd.getTime()
              )
              .map((w) => ({
                spkId: w.spkId,
                actualVolume: w.actualVolume,
                targetVolume: w.targetVolume,
                actualProgress: w.actualProgress,
              }))
          : projectDaily
              .filter(
                (d) =>
                  d.workItemId === wi.id &&
                  d.periodType !== "WEEKLY" &&
                  parseLocalDate(d.date).getTime() <= weekEnd.getTime()
              )
              .map((d) => ({
                spkId: d.spkId,
                actualVolume: d.actualVolume,
                targetVolume: d.targetVolume ?? d.plannedVolume,
                progressPercent: d.progressPercent,
              }));

        const wiActual = computeAggregatedWorkItemProgress({
          spks: wiSpks,
          logs: wiLogsUpTo,
          fallbackTargetVolume: fallbackTargetMeta?.targetVolume ?? 0,
          treatClosedSpkAsFull: false,
        });

        return acc + wiActual * wWeight;
      }, 0);

      actual = Math.min(100, Math.max(0, Math.round(weightedActual / totalWeight)));
      variance = actual - plan;
    }

    points.push({
      week: `M${weekIdx}`,
      plan,
      actual,
      variance,
    });

    cursor.setDate(cursor.getDate() + 7);
    weekIdx += 1;
  }

  return points;
}

/**
 * Menghitung persentase progres kumulatif berdasarkan volume rencana (targetVolume).
 */
export function calculateVolumeProgressPercent(
  cumulativeVolume: number,
  targetVolume: number,
  fallbackPercent = 0
): number {
  if (!Number.isFinite(targetVolume) || targetVolume <= 0) {
    return fallbackPercent;
  }
  if (!Number.isFinite(cumulativeVolume) || cumulativeVolume <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((cumulativeVolume / targetVolume) * 100)));
}
