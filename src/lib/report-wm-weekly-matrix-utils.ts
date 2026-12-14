import type {
  Company,
  DailyProgressRecord,
  EstateLocation,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  ReportingCalendarSetting,
  ReportingWeekDefinition,
  ResolvedReportingWeek,
  SPKContract,
  USPKItem,
  WeeklyProgressRecord,
  WorkItem,
  WorkItemWeeklyEntry,
} from "@/types";
import {
  compareWeekKey,
  resolveWeekForDate,
  resolveWeeksForMonth,
} from "@/lib/reporting-week-utils";
import { getTodayWibDateKey, getWibDateParts, toWibDateKey } from "@/lib/wib-date";

export type WeeklyMatrixStatus = "Done" | "WIP" | "Not yet" | "Hold";

export const WEEKLY_MATRIX_STATUS_LABELS: Record<WeeklyMatrixStatus, string> = {
  Done: "Selesai",
  WIP: "Berjalan",
  "Not yet": "Belum mulai",
  Hold: "Tertahan",
};

/**
 * Mengubah status matriks internal menjadi label Bahasa Indonesia yang ramah operator kebun.
 */
export function formatWeeklyMatrixStatusLabel(status: WeeklyMatrixStatus): string {
  return WEEKLY_MATRIX_STATUS_LABELS[status] ?? status;
}

export interface WeeklyMatrixWeekCell {
  weekOrder: number;
  weekName: string;
  startDate: string;
  endDate: string;
  plan: number;
  real: number;
  hasManualReal: boolean;
  autoReal: number;
  notes: string;
}

export interface WeeklyMatrixRow {
  rowNumber: number;
  projectId: string;
  projectCode: string;
  projectName: string;
  workItemId: string;
  workItemName: string;
  workItemType: WorkItem["type"];
  uo: string;
  uom: string;
  planQty: number;
  weeks: WeeklyMatrixWeekCell[];
  monthPlan: number;
  monthReal: number;
  toDatePlan: number;
  toDateReal: number;
  achievMi: number | null;
  achievSdMi: number | null;
  achievYtd: number | null;
  status: WeeklyMatrixStatus;
  targetEndDate: string;
  targetEndDateLabel: string;
  remarks: string;
  rawProject: Project;
  rawWorkItem: WorkItem;
}

export interface WeeklyMatrixProjectGroup {
  projectId: string;
  projectCode: string;
  projectName: string;
  title: string;
  rows: WeeklyMatrixRow[];
  rawProject: Project;
}

export interface WeeklyMatrixReport {
  reportTitle: string;
  companyCode: string;
  companyName: string;
  year: number;
  month: number;
  monthLabel: string;
  activeWeekOrder: number;
  activeWeek: ResolvedReportingWeek | null;
  weeks: ResolvedReportingWeek[];
  lastUpdateDate: string;
  lastUpdateLabel: string;
  groups: WeeklyMatrixProjectGroup[];
  totalProjects: number;
  totalRows: number;
}

export interface BuildWeeklyMatrixInput {
  projects: Project[];
  companies: Company[];
  locations: EstateLocation[];
  pos: PurchaseOrder[];
  grs: GoodsReceipt[];
  uspks: USPKItem[];
  spkContracts: SPKContract[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
  workItemWeeklyEntries: WorkItemWeeklyEntry[];
  calendarSetting?: ReportingCalendarSetting | null;
  weekDefinitions?: ReportingWeekDefinition[];
  year: number;
  month: number;
  activeWeekOrder: number;
  selectedCompanyName?: string;
  referenceDate?: string;
}

const ID_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ags",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const ID_MONTHS_FULL = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const SPK_STATUS_PRIORITY: Record<SPKContract["status"], number> = {
  ACTIVE: 3,
  CLOSED: 2,
  DRAFT: 1,
};

const USPK_STATUS_PRIORITY: Record<USPKItem["status"], number> = {
  APPROVED: 3,
  SUBMITTED: 2,
  DRAFT: 1,
  REJECTED: 0,
};

function roundVolume(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 1000) / 1000;
}

/**
 * Memformat angka kuantitas atau persentase matriks mingguan ke format lokal Indonesia
 * dengan presisi seragam maksimal 2 angka di belakang koma.
 */
export function formatMatrixNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  const rounded = Math.round(value * 100) / 100;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(normalized);
}

function formatLongFullDateID(dateStr?: string | null): string {
  const key = toWibDateKey(dateStr);
  const parts = key ? getWibDateParts(key) : null;
  if (!parts) return "-";
  return `${parts.day} ${ID_MONTHS_FULL[parts.month - 1]} ${parts.year}`;
}

function formatMonthYearShort(dateStr?: string | null): string {
  const key = toWibDateKey(dateStr);
  const parts = key ? getWibDateParts(key) : null;
  if (!parts) return "-";
  const yearShort = String(parts.year).slice(-2);
  return `${ID_MONTHS_SHORT[parts.month - 1]}-${yearShort}`;
}

function mapWorkItemStatusToMatrixStatus(status: WorkItem["status"]): WeeklyMatrixStatus {
  switch (status) {
    case "Completed":
      return "Done";
    case "In Progress":
      return "WIP";
    case "On Hold":
    case "Cancelled":
      return "Hold";
    case "Planned":
    default:
      return "Not yet";
  }
}

function computeAchievement(
  real: number,
  plan: number,
  status: WeeklyMatrixStatus,
  isYtd = false
): number | null {
  if (isYtd && status === "Not yet" && real === 0) {
    return null;
  }
  if (plan > 0) {
    return Math.round((real / plan) * 100);
  }
  if (status === "WIP" && real === 0) {
    return 0;
  }
  return null;
}

function makeWeekKeyStr(year: number, month: number, weekOrder: number): string {
  return `${year}-${month}-${weekOrder}`;
}

function resolveHeaderCompany(
  companies: Company[],
  activeProjects: Project[],
  selectedCompanyName?: string
): { companyCode: string; companyName: string } {
  const trimmedSelected = (selectedCompanyName || "").trim();
  const isAllSelected =
    !trimmedSelected ||
    trimmedSelected.toLowerCase() === "all" ||
    trimmedSelected.toLowerCase() === "semua entitas";

  if (!isAllSelected) {
    const matched = companies.find(
      (c) =>
        c.name.trim().toLowerCase() === trimmedSelected.toLowerCase() ||
        c.code.trim().toLowerCase() === trimmedSelected.toLowerCase()
    );
    if (matched) {
      return { companyCode: matched.code, companyName: matched.name };
    }
    return { companyCode: trimmedSelected, companyName: trimmedSelected };
  }

  const companyById = new Map(companies.map((c) => [c.id, c]));
  const distinctCompanies = new Map<string, { code: string; name: string }>();

  for (const p of activeProjects) {
    if (p.companyId && companyById.has(p.companyId)) {
      const c = companyById.get(p.companyId)!;
      distinctCompanies.set(c.id, { code: c.code, name: c.name });
    } else if (p.companyName?.trim()) {
      const matched = companies.find(
        (c) => c.name.trim().toLowerCase() === p.companyName!.trim().toLowerCase()
      );
      if (matched) {
        distinctCompanies.set(matched.id, { code: matched.code, name: matched.name });
      } else {
        distinctCompanies.set(p.companyName.trim(), {
          code: p.companyName.trim(),
          name: p.companyName.trim(),
        });
      }
    }
  }

  if (distinctCompanies.size === 1) {
    const single = Array.from(distinctCompanies.values())[0];
    return { companyCode: single.code, companyName: single.name };
  }

  return { companyCode: "Semua Entitas", companyName: "Semua Entitas" };
}

function resolveRowUo(
  workItem: WorkItem,
  project: Project,
  locationCodeById: Map<string, string>
): string {
  if (workItem.locationId) {
    const wiLocCode = locationCodeById.get(workItem.locationId);
    if (wiLocCode) return wiLocCode;
  }
  if (project.locationId) {
    const projLocCode = locationCodeById.get(project.locationId);
    if (projLocCode) return projLocCode;
  }
  if (project.locationIds && project.locationIds.length > 0) {
    for (const lid of project.locationIds) {
      const code = locationCodeById.get(lid);
      if (code) return code;
    }
  }
  if (project.locationName?.trim()) {
    return project.locationName.trim();
  }
  return "-";
}

function resolveRowUomAndPlanQty(params: {
  workItem: WorkItem;
  workItemSpks: SPKContract[];
  workItemUspks: USPKItem[];
  workItemPos: PurchaseOrder[];
}): { uom: string; planQty: number } {
  const { workItem, workItemSpks, workItemUspks, workItemPos } = params;
  const isPhysical = workItem.type !== "Material";

  const sortedSpks = [...workItemSpks].sort((a, b) => {
    const pDiff = (SPK_STATUS_PRIORITY[b.status] || 0) - (SPK_STATUS_PRIORITY[a.status] || 0);
    if (pDiff !== 0) return pDiff;
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });
  const sortedUspks = [...workItemUspks]
    .filter((u) => u.status !== "REJECTED")
    .sort((a, b) => {
      const pDiff = (USPK_STATUS_PRIORITY[b.status] || 0) - (USPK_STATUS_PRIORITY[a.status] || 0);
      if (pDiff !== 0) return pDiff;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

  const spkUnit = sortedSpks.find((s) => s.unit?.trim())?.unit?.trim();
  const uspkUnit = sortedUspks.find((u) => u.unit?.trim())?.unit?.trim();
  let poUnit = "";
  let poTotalVolume = 0;
  for (const po of workItemPos) {
    for (const item of po.items || []) {
      if (!poUnit && item.unit?.trim()) {
        poUnit = item.unit.trim();
      }
      poTotalVolume += Math.max(0, Number(item.volume || 0));
    }
  }

  const uom =
    workItem.unit?.trim() ||
    (isPhysical ? spkUnit || uspkUnit || poUnit : poUnit || spkUnit || uspkUnit) ||
    workItem.unitLabel?.trim() ||
    "-";

  let planQty = 0;
  if (typeof workItem.plannedVolume === "number" && Number.isFinite(workItem.plannedVolume)) {
    planQty = workItem.plannedVolume;
  } else if (isPhysical) {
    const activeClosedSpks = sortedSpks.filter(
      (s) => (s.status === "ACTIVE" || s.status === "CLOSED") && (s.targetVolume ?? 0) > 0
    );
    const spksWithVolume =
      activeClosedSpks.length > 0
        ? activeClosedSpks
        : sortedSpks.filter((s) => (s.targetVolume ?? 0) > 0);
    const spkSum = spksWithVolume.reduce((acc, s) => acc + Number(s.targetVolume || 0), 0);
    if (spkSum > 0) {
      planQty = spkSum;
    } else if ((sortedUspks.find((u) => (u.targetVolume ?? 0) > 0)?.targetVolume ?? 0) > 0) {
      planQty = Number(sortedUspks.find((u) => (u.targetVolume ?? 0) > 0)!.targetVolume);
    } else if (poTotalVolume > 0) {
      planQty = poTotalVolume;
    } else if (typeof workItem.unitCount === "number" && Number.isFinite(workItem.unitCount)) {
      planQty = workItem.unitCount;
    }
  } else {
    if (poTotalVolume > 0) {
      planQty = poTotalVolume;
    } else if (typeof workItem.unitCount === "number" && Number.isFinite(workItem.unitCount)) {
      planQty = workItem.unitCount;
    } else {
      const spkSum = sortedSpks.reduce((acc, s) => acc + Number(s.targetVolume || 0), 0);
      if (spkSum > 0) {
        planQty = spkSum;
      }
    }
  }

  return { uom, planQty: roundVolume(planQty) };
}

/**
 * Menyusun data laporan Weekly Matrix Proyek (Matriks Mingguan Proyek WM)
 * berdasarkan WorkItem per proyek, kalender siklus minggu, realisasi otomatis
 * dari ProgressLog/GoodsReceipt, serta override manual WorkItemWeeklyEntry.
 */
export function buildWeeklyMatrixReport(input: BuildWeeklyMatrixInput): WeeklyMatrixReport {
  const {
    projects,
    companies,
    locations,
    pos,
    grs,
    uspks,
    spkContracts,
    dailyProgress,
    weeklyProgress,
    workItemWeeklyEntries,
    calendarSetting = null,
    weekDefinitions = [],
    year,
    month,
    activeWeekOrder,
    selectedCompanyName,
    referenceDate,
  } = input;

  const weeks = resolveWeeksForMonth(year, month, calendarSetting, weekDefinitions);
  const clampedActiveWeekOrder =
    weeks.length > 0
      ? Math.min(Math.max(1, activeWeekOrder || 1), weeks[weeks.length - 1].weekOrder)
      : Math.max(1, activeWeekOrder || 1);
  const activeWeek =
    weeks.find((w) => w.weekOrder === clampedActiveWeekOrder) ??
    weeks[weeks.length - 1] ??
    null;

  const activeWeekKey = {
    year,
    month,
    weekOrder: activeWeek?.weekOrder ?? clampedActiveWeekOrder,
  };

  const activeProjects = projects
    .filter((p) => !p.deletedAt)
    .sort((a, b) => a.code.localeCompare(b.code, "id", { numeric: true }));

  const locationCodeById = new Map<string, string>();
  for (const loc of locations) {
    if (loc.id && loc.code) {
      locationCodeById.set(loc.id, loc.code);
    }
  }

  const spksByWorkItem = new Map<string, SPKContract[]>();
  for (const spk of spkContracts) {
    if (spk.deletedAt || !spk.workItemId) continue;
    const key = `${spk.projectId}:${spk.workItemId}`;
    const list = spksByWorkItem.get(key) || [];
    list.push(spk);
    spksByWorkItem.set(key, list);
  }

  const uspksByWorkItem = new Map<string, USPKItem[]>();
  for (const uspk of uspks) {
    if (uspk.deletedAt || !uspk.workItemId) continue;
    const key = `${uspk.projectId}:${uspk.workItemId}`;
    const list = uspksByWorkItem.get(key) || [];
    list.push(uspk);
    uspksByWorkItem.set(key, list);
  }

  const activePosByWorkItem = new Map<string, PurchaseOrder[]>();
  const workItemKeyByPoId = new Map<string, string>();
  for (const po of pos) {
    if (po.deletedAt || po.status === "Cancelled" || !po.workItemId) continue;
    const key = `${po.projectId}:${po.workItemId}`;
    const list = activePosByWorkItem.get(key) || [];
    list.push(po);
    activePosByWorkItem.set(key, list);
    workItemKeyByPoId.set(po.id, key);
  }

  const grsByWorkItem = new Map<string, GoodsReceipt[]>();
  for (const gr of grs) {
    const key = workItemKeyByPoId.get(gr.poId);
    if (!key) continue;
    const list = grsByWorkItem.get(key) || [];
    list.push(gr);
    grsByWorkItem.set(key, list);
  }

  const dailyByWorkItem = new Map<string, DailyProgressRecord[]>();
  for (const dp of dailyProgress) {
    if (!dp.projectId || !dp.workItemId || dp.periodType === "WEEKLY") continue;
    const key = `${dp.projectId}:${dp.workItemId}`;
    const list = dailyByWorkItem.get(key) || [];
    list.push(dp);
    dailyByWorkItem.set(key, list);
  }

  const weeklyByWorkItem = new Map<string, WeeklyProgressRecord[]>();
  for (const wp of weeklyProgress) {
    if (!wp.projectId || !wp.workItemId) continue;
    const key = `${wp.projectId}:${wp.workItemId}`;
    const list = weeklyByWorkItem.get(key) || [];
    list.push(wp);
    weeklyByWorkItem.set(key, list);
  }

  const entriesByWorkItem = new Map<string, WorkItemWeeklyEntry[]>();
  for (const entry of workItemWeeklyEntries) {
    const list = entriesByWorkItem.get(entry.workItemId) || [];
    list.push(entry);
    entriesByWorkItem.set(entry.workItemId, list);
  }

  const resolvedDateCache = new Map<string, ResolvedReportingWeek | null>();
  const resolveCachedWeekForDate = (dateStr?: string | null): ResolvedReportingWeek | null => {
    const key = toWibDateKey(dateStr);
    if (!key) return null;
    if (resolvedDateCache.has(key)) {
      return resolvedDateCache.get(key)!;
    }
    const resolved = resolveWeekForDate(key, calendarSetting, weekDefinitions);
    resolvedDateCache.set(key, resolved);
    return resolved;
  };

  const lastUpdateCandidates: string[] = [];
  for (const p of activeProjects) {
    if (p.lastUpdated) lastUpdateCandidates.push(p.lastUpdated);
  }
  for (const entry of workItemWeeklyEntries) {
    if (entry.updatedAt) lastUpdateCandidates.push(entry.updatedAt);
  }

  let lastUpdateDate = toWibDateKey(referenceDate) || "";
  if (!lastUpdateDate) {
    for (const candidate of lastUpdateCandidates) {
      const k = toWibDateKey(candidate);
      if (k && (!lastUpdateDate || k > lastUpdateDate)) {
        lastUpdateDate = k;
      }
    }
  }
  if (!lastUpdateDate) {
    lastUpdateDate = getTodayWibDateKey();
  }

  const groups: WeeklyMatrixProjectGroup[] = [];
  let totalRows = 0;

  for (const project of activeProjects) {
    const workItems = project.workItems || [];
    const rows: WeeklyMatrixRow[] = [];

    for (let wiIdx = 0; wiIdx < workItems.length; wiIdx += 1) {
      const wi = workItems[wiIdx];
      const compositeKey = `${project.id}:${wi.id}`;

      const wiSpks = spksByWorkItem.get(compositeKey) || [];
      const wiUspks = uspksByWorkItem.get(compositeKey) || [];
      const wiPos = activePosByWorkItem.get(compositeKey) || [];
      const wiGrs = grsByWorkItem.get(compositeKey) || [];
      const wiDaily = dailyByWorkItem.get(compositeKey) || [];
      const wiWeekly = weeklyByWorkItem.get(compositeKey) || [];
      const wiEntries = entriesByWorkItem.get(wi.id) || [];

      const uo = resolveRowUo(wi, project, locationCodeById);
      const { uom, planQty } = resolveRowUomAndPlanQty({
        workItem: wi,
        workItemSpks: wiSpks,
        workItemUspks: wiUspks,
        workItemPos: wiPos,
      });

      const autoRealByWeekKey = new Map<string, number>();
      const toDateAutoRealByWeekKey = new Map<string, number>();
      const addAutoVolume = (dateStr: string | undefined, volume: number) => {
        if (!Number.isFinite(volume) || volume === 0) return;
        const dateKey = toWibDateKey(dateStr);
        if (!dateKey) return;
        const resolved = resolveCachedWeekForDate(dateKey);
        if (!resolved) return;

        const wkStr = makeWeekKeyStr(resolved.year, resolved.month, resolved.weekOrder);
        autoRealByWeekKey.set(wkStr, (autoRealByWeekKey.get(wkStr) ?? 0) + volume);

        if (
          compareWeekKey(resolved, activeWeekKey) <= 0 &&
          (!activeWeek || dateKey <= activeWeek.endDate)
        ) {
          toDateAutoRealByWeekKey.set(
            wkStr,
            (toDateAutoRealByWeekKey.get(wkStr) ?? 0) + volume
          );
        }
      };

      const isMaterial = wi.type === "Material";
      if (isMaterial) {
        for (const gr of wiGrs) {
          addAutoVolume(gr.receiptDate, Number(gr.receivedVolume || 0));
        }
      } else {
        const useWeeklyLogs =
          wi.progressMode === "Weekly"
            ? wiWeekly.length > 0 || wiDaily.length === 0
            : wiDaily.length === 0 && wiWeekly.length > 0;

        if (useWeeklyLogs) {
          for (const wp of wiWeekly) {
            addAutoVolume(wp.endDate || wp.startDate, Number(wp.actualVolume || 0));
          }
        } else {
          for (const dp of wiDaily) {
            addAutoVolume(dp.date, Number(dp.actualVolume || 0));
          }
        }
      }

      const entryByWeekKey = new Map<string, WorkItemWeeklyEntry>();
      const toDateWeekKeys = new Map<
        string,
        { year: number; month: number; weekOrder: number }
      >();

      for (const entry of wiEntries) {
        const wkStr = makeWeekKeyStr(entry.year, entry.month, entry.weekOrder);
        entryByWeekKey.set(wkStr, entry);
        if (compareWeekKey(entry, activeWeekKey) <= 0) {
          toDateWeekKeys.set(wkStr, {
            year: entry.year,
            month: entry.month,
            weekOrder: entry.weekOrder,
          });
        }
      }

      for (const [wkStr] of toDateAutoRealByWeekKey) {
        if (!toDateWeekKeys.has(wkStr)) {
          const [yStr, mStr, wStr] = wkStr.split("-");
          toDateWeekKeys.set(wkStr, {
            year: Number(yStr),
            month: Number(mStr),
            weekOrder: Number(wStr),
          });
        }
      }

      const weekCells: WeeklyMatrixWeekCell[] = weeks.map((w) => {
        const wkStr = makeWeekKeyStr(w.year, w.month, w.weekOrder);
        const entry = entryByWeekKey.get(wkStr);
        const autoReal = roundVolume(autoRealByWeekKey.get(wkStr) ?? 0);
        const hasManualReal =
          entry?.manualActualVolume !== null &&
          entry?.manualActualVolume !== undefined &&
          Number.isFinite(entry.manualActualVolume);
        const real = hasManualReal
          ? roundVolume(Number(entry!.manualActualVolume))
          : autoReal;
        const plan = entry ? roundVolume(Number(entry.plannedVolume || 0)) : 0;

        return {
          weekOrder: w.weekOrder,
          weekName: w.weekName,
          startDate: w.startDate,
          endDate: w.endDate,
          plan,
          real,
          hasManualReal,
          autoReal,
          notes: entry?.notes || "",
        };
      });

      const monthPlan = roundVolume(weekCells.reduce((acc, c) => acc + c.plan, 0));
      const monthReal = roundVolume(weekCells.reduce((acc, c) => acc + c.real, 0));

      let toDatePlanRaw = 0;
      for (const entry of wiEntries) {
        if (compareWeekKey(entry, activeWeekKey) <= 0) {
          toDatePlanRaw += Number(entry.plannedVolume || 0);
        }
      }
      const toDatePlan = roundVolume(toDatePlanRaw);

      let toDateRealRaw = 0;
      for (const [wkStr] of toDateWeekKeys) {
        const entry = entryByWeekKey.get(wkStr);
        if (
          entry?.manualActualVolume !== null &&
          entry?.manualActualVolume !== undefined &&
          Number.isFinite(entry.manualActualVolume)
        ) {
          toDateRealRaw += Number(entry.manualActualVolume);
        } else {
          toDateRealRaw += toDateAutoRealByWeekKey.get(wkStr) ?? 0;
        }
      }
      const toDateReal = roundVolume(toDateRealRaw);

      const status = mapWorkItemStatusToMatrixStatus(wi.status);
      const activeCell = weekCells.find((c) => c.weekOrder === activeWeekKey.weekOrder);
      const activeWeekPlan = activeCell?.plan ?? 0;
      const activeWeekReal = activeCell?.real ?? 0;

      const achievMi = computeAchievement(activeWeekReal, activeWeekPlan, status, false);
      const achievSdMi = computeAchievement(toDateReal, toDatePlan, status, false);
      const achievYtd = computeAchievement(toDateReal, planQty, status, true);

      const targetEndDate = toWibDateKey(wi.endDate || project.targetEndDate) || "";
      const targetEndDateLabel = formatMonthYearShort(targetEndDate);
      const remarks = (wi.reportNotes || wi.notes || "").trim();

      totalRows += 1;
      rows.push({
        rowNumber: wiIdx + 1,
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        workItemId: wi.id,
        workItemName: wi.name,
        workItemType: wi.type,
        uo,
        uom,
        planQty,
        weeks: weekCells,
        monthPlan,
        monthReal,
        toDatePlan,
        toDateReal,
        achievMi,
        achievSdMi,
        achievYtd,
        status,
        targetEndDate,
        targetEndDateLabel,
        remarks,
        rawProject: project,
        rawWorkItem: wi,
      });
    }

    if (rows.length > 0) {
      groups.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        title: `${project.code} ${project.name}`,
        rows,
        rawProject: project,
      });
    }
  }

  const { companyCode, companyName } = resolveHeaderCompany(
    companies,
    activeProjects,
    selectedCompanyName
  );
  const monthLabel =
    month >= 1 && month <= 12 ? `${ID_MONTHS_FULL[month - 1]} ${year}` : `${month}/${year}`;

  return {
    reportTitle: "Weekly Matrix Report",
    companyCode,
    companyName,
    year,
    month,
    monthLabel,
    activeWeekOrder: activeWeekKey.weekOrder,
    activeWeek,
    weeks,
    lastUpdateDate,
    lastUpdateLabel: formatLongFullDateID(lastUpdateDate),
    groups,
    totalProjects: groups.length,
    totalRows,
  };
}
