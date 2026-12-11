import type {
  AFCEDocument,
  DailyProgressRecord,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  SPKContract,
  USPKItem,
  WeeklyOutlookStatus,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";
import {
  matchesPortfolioFilter,
  toCalendarDateKey,
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";
import { resolveWorkItemVolumeTarget } from "@/lib/work-item-progress-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";

export type WeeklyDocFlag = "done" | "wip" | "none";
export type WeeklyExecutionStatus = "Done" | "WIP" | "Not Yet" | "Hold";
export type WeeklyVolumeSource = "manual" | "spk" | "project" | "po" | "wbs";

export const WEEKLY_OUTLOOK_OPTIONS: WeeklyOutlookStatus[] = [
  "Selesai",
  "On Target",
  "Potensi Carry Forward",
];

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

export interface WeeklyOutlookInput {
  projects: Project[];
  afces: AFCEDocument[];
  prs: PurchaseRequisition[];
  pos: PurchaseOrder[];
  grs: GoodsReceipt[];
  uspks: USPKItem[];
  spkContracts: SPKContract[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
}

export interface WeeklyOutlookOptions {
  targetYear: string; // "all" atau "2026"
  cutOffDate?: string; // "YYYY-MM-DD"
  outlookFilter?: WeeklyOutlookStatus | "all";
  referenceToday?: string;
}

export interface WeeklyOutlookRow {
  rowNumber: number;
  projectId: string;
  projectCode: string;
  projectName: string;
  companyName: string;
  locationName: string;
  categoryName: string;
  uom: string;
  autoUom: string;
  workVolume: number;
  autoWorkVolume: number;
  volumeSource: WeeklyVolumeSource;
  arStatus: WeeklyDocFlag;
  poStatus: WeeklyDocFlag;
  spkStatus: WeeklyDocFlag;
  targetEndDate: string;
  targetCompletionLabel: string;
  executionStatus: WeeklyExecutionStatus;
  lastWeekProgress: number;
  thisWeekProgress: number;
  outlook: WeeklyOutlookStatus;
  autoOutlook: WeeklyOutlookStatus;
  isOutlookManual: boolean;
  shortRemarks: string;
  autoRemarks: string;
  needsAttentionManual: boolean;
  isAttention: boolean;
  issueText: string;
  isIssueMissing: boolean;
  correctiveActionRaw: string;
  correctiveActionItems: string[];
  rawProject: Project;
}

export interface WeeklyOutlookGroup {
  categoryName: string;
  projectCount: number;
  rows: WeeklyOutlookRow[];
}

export interface WeeklyOutlookCategorySummary {
  categoryName: string;
  total: number;
  selesaiCount: number;
  onTargetCount: number;
  carryForwardCount: number;
  avgProgress: number;
}

export interface WeeklyOutlookSummary {
  totalProjects: number;
  selesaiCount: number;
  onTargetCount: number;
  carryForwardCount: number;
  selesaiPercent: number;
  onTargetPercent: number;
  carryForwardPercent: number;
  avgThisWeekProgress: number;
}

export interface WeeklyOutlookReport {
  reportTitle: string;
  scopeCompanyLabel: string;
  targetYearLabel: string;
  cutOffDate: string;
  lastWeekDate: string;
  lastUpdateLabel: string;
  summary: WeeklyOutlookSummary;
  categorySummaries: WeeklyOutlookCategorySummary[];
  groups: WeeklyOutlookGroup[];
  filteredGroups: WeeklyOutlookGroup[];
  totalFilteredRows: number;
  attentionRows: WeeklyOutlookRow[];
}

function roundToOneDecimal(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(100, Math.max(0, Math.round(val * 10) / 10));
}

export function formatProgressPercent(val: number): string {
  const rounded = roundToOneDecimal(val);
  if (Number.isInteger(rounded)) {
    return `${rounded}%`;
  }
  return `${rounded.toFixed(1)}%`;
}

export function formatWorkVolumeNumber(val: number): string {
  if (!Number.isFinite(val)) return "0";
  const rounded = Math.round(val * 100) / 100;
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(rounded);
}

export function formatMonthYearShort(dateStr?: string | null): string {
  const key = toCalendarDateKey(dateStr);
  if (!key) return "-";
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "-";
  const yearShort = match[1].slice(2);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return "-";
  return `${ID_MONTHS_SHORT[monthIdx]}-${yearShort}`;
}

export function formatLongDateID(dateStr?: string | null): string {
  const key = toCalendarDateKey(dateStr);
  if (!key) return "-";
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "-";
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return "-";
  return `${day} ${ID_MONTHS_SHORT[monthIdx]} ${year}`;
}

function formatCompletionShortNote(dateStr?: string | null): string {
  const key = toCalendarDateKey(dateStr);
  if (!key) return "";
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1) return "";
  const weekInMonth = Math.min(5, Math.floor((day - 1) / 7) + 1);
  return `Selesai W${weekInMonth} ${ID_MONTHS_FULL[monthIdx]}`;
}

function shiftCalendarDays(dateKey: string, deltaDays: number): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;
  const d = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function parseCorrectiveActions(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, "").trim())
    .filter((line) => line.length > 0);
}

export function extractWeeklyOutlookYears(projects: Project[]): string[] {
  const years = new Set<string>();
  for (const p of projects) {
    if (p.deletedAt) continue;
    const targetKey = toCalendarDateKey(p.targetEndDate);
    const baselineKey = toCalendarDateKey(p.baselineEndDate);
    if (targetKey) {
      years.add(targetKey.slice(0, 4));
    }
    if (baselineKey) {
      years.add(baselineKey.slice(0, 4));
    }
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

function isValidWeeklyOutlook(val?: string | null): val is WeeklyOutlookStatus {
  return (
    val === "Selesai" ||
    val === "On Target" ||
    val === "Potensi Carry Forward"
  );
}

function resolveArStatus(project: Project, projectAfces: AFCEDocument[]): WeeklyDocFlag {
  const activeAfces = projectAfces.filter((a) => !a.deletedAt);
  if (
    project.afceStatus === "Approved" ||
    activeAfces.some((a) => a.status === "Approved")
  ) {
    return "done";
  }
  if (activeAfces.some((a) => a.status !== "Rejected")) {
    return "wip";
  }
  if (project.afceNumber && project.afceStatus !== "Rejected") {
    return "wip";
  }
  return "none";
}

function resolvePoStatus(
  project: Project,
  projectPrs: PurchaseRequisition[],
  projectPos: PurchaseOrder[]
): WeeklyDocFlag {
  const activePrs = projectPrs.filter((pr) => !pr.deletedAt && pr.status !== "Cancelled");
  const activePos = projectPos.filter((po) => !po.deletedAt && po.status !== "Cancelled");
  const hasMaterialWorkItem = (project.workItems || []).some(
    (wi) =>
      wi.type === "Material" ||
      wi.phase === "Supporting Materials" ||
      wi.procurementType === "Purchase"
  );

  if (activePrs.length === 0 && activePos.length === 0 && !hasMaterialWorkItem) {
    return "none";
  }

  if (activePos.length === 0) {
    return activePrs.length > 0 ? "wip" : "none";
  }

  const hasDraftPo = activePos.some((po) => po.status === "Draft");
  const convertedPrIds = new Set(
    activePos.map((po) => po.relatedPrId).filter(Boolean)
  );
  const convertedPrNumbers = new Set(
    activePos.map((po) => po.relatedPrNumber).filter(Boolean)
  );
  const hasUnconvertedPr = activePrs.some(
    (pr) =>
      pr.status !== "Closed" &&
      !convertedPrIds.has(pr.id) &&
      (!pr.prNumber || !convertedPrNumbers.has(pr.prNumber))
  );

  if (!hasDraftPo && !hasUnconvertedPr && activePos.some((po) => po.status === "Released" || po.status === "Closed")) {
    return "done";
  }
  return "wip";
}

function resolveSpkStatus(
  project: Project,
  projectUspks: USPKItem[],
  projectSpks: SPKContract[]
): WeeklyDocFlag {
  const activeUspks = projectUspks.filter((u) => !u.deletedAt && u.status !== "REJECTED");
  const activeSpks = projectSpks.filter((s) => !s.deletedAt);
  const hasServiceWorkItem = (project.workItems || []).some(
    (wi) =>
      (wi.type === "Physical" || wi.phase === "Physical Execution") &&
      wi.procurementType === "Tender"
  );

  if (activeUspks.length === 0 && activeSpks.length === 0 && !hasServiceWorkItem) {
    return "none";
  }

  if (activeSpks.length === 0) {
    return activeUspks.length > 0 ? "wip" : "none";
  }

  const hasDraftSpk = activeSpks.some((s) => s.status === "DRAFT");
  const convertedUspkIds = new Set(activeSpks.map((s) => s.uspkId).filter(Boolean));
  const hasUnconvertedUspk = activeUspks.some(
    (u) => !convertedUspkIds.has(u.id)
  );

  if (
    !hasDraftSpk &&
    !hasUnconvertedUspk &&
    activeSpks.some((s) => s.status === "ACTIVE" || s.status === "CLOSED")
  ) {
    return "done";
  }
  return "wip";
}

function resolveProjectUomAndVolume(
  project: Project,
  projectSpks: SPKContract[],
  projectPos: PurchaseOrder[]
): {
  uom: string;
  autoUom: string;
  workVolume: number;
  autoWorkVolume: number;
  volumeSource: WeeklyVolumeSource;
} {
  let autoUom = "Project";
  let autoWorkVolume = Math.max(1, (project.workItems || []).length || 1);
  let autoSource: WeeklyVolumeSource = "wbs";

  const activeSpks = projectSpks.filter((s) => !s.deletedAt && (s.targetVolume ?? 0) > 0);
  if (activeSpks.length > 0) {
    const units = new Set(
      activeSpks.map((s) => (s.unit || "").trim().toLowerCase()).filter(Boolean)
    );
    if (units.size === 1) {
      autoUom = activeSpks[0].unit?.trim() || "Unit";
      autoWorkVolume = activeSpks.reduce(
        (sum, s) => sum + Number(s.targetVolume || 0),
        0
      );
      autoSource = "spk";
    }
  }

  if (autoSource === "wbs" && project.unitCount && project.unitCount > 0) {
    autoUom = "Unit";
    autoWorkVolume = project.unitCount;
    autoSource = "project";
  } else if (autoSource === "wbs" && project.projectType === "Material Purchase") {
    const activePoItems = projectPos
      .filter((po) => !po.deletedAt && po.status !== "Cancelled")
      .flatMap((po) => po.items || [])
      .filter((it) => Number(it.volume || 0) > 0);
    if (activePoItems.length > 0) {
      const units = new Set(
        activePoItems.map((it) => (it.unit || "").trim().toLowerCase()).filter(Boolean)
      );
      if (units.size === 1) {
        autoUom = activePoItems[0].unit.trim();
        autoWorkVolume = activePoItems.reduce(
          (sum, it) => sum + Number(it.volume || 0),
          0
        );
        autoSource = "po";
      }
    }
  }

  const hasManualVolume =
    typeof project.reportVolume === "number" &&
    Number.isFinite(project.reportVolume) &&
    project.reportVolume >= 0;
  const manualUom = (project.reportUom || "").trim();

  return {
    uom: manualUom || autoUom,
    autoUom,
    workVolume: hasManualVolume ? project.reportVolume! : autoWorkVolume,
    autoWorkVolume,
    volumeSource: hasManualVolume || manualUom ? "manual" : autoSource,
  };
}

function isMaterialWorkItem(wi: WorkItem): boolean {
  return (
    wi.type === "Material" ||
    wi.phase === "Supporting Materials" ||
    wi.procurementType === "Purchase"
  );
}

function computeProjectProgressAsOf(params: {
  project: Project;
  projectPos: PurchaseOrder[];
  projectUspks: USPKItem[];
  projectSpks: SPKContract[];
  grsByPoId: Map<string, GoodsReceipt[]>;
  projectDaily: DailyProgressRecord[];
  projectWeekly: WeeklyProgressRecord[];
  asOfKey: string;
  isCurrentCutoff: boolean;
}): number {
  const {
    project,
    projectPos,
    projectUspks,
    projectSpks,
    grsByPoId,
    projectDaily,
    projectWeekly,
    asOfKey,
    isCurrentCutoff,
  } = params;

  if (project.status === "Completed") {
    const completedKey = toCalendarDateKey(project.actualEndDate);
    if (completedKey && completedKey <= asOfKey) {
      return 100;
    }
  }

  const workItems = project.workItems || [];
  if (workItems.length === 0) {
    if (project.status === "Completed") {
      const updatedKey = toCalendarDateKey(project.lastUpdated);
      if (!updatedKey || updatedKey <= asOfKey) return 100;
    }
    return isCurrentCutoff ? roundToOneDecimal(Number(project.progress || 0)) : 0;
  }

  const activePos = projectPos.filter(
    (po) => !po.deletedAt && po.status !== "Cancelled"
  );
  const materialWorkItemCount = workItems.filter(isMaterialWorkItem).length;

  const explicitWeightSum = workItems.reduce(
    (sum, wi) => sum + (Number(wi.weight) || 0),
    0
  );
  const totalWeight = explicitWeightSum > 0 ? explicitWeightSum : workItems.length;

  let hasAnyProjectHistory = false;
  let weightedSum = 0;

  for (const wi of workItems) {
    const wWeight = explicitWeightSum > 0 ? Number(wi.weight) || 0 : 1;
    let wiPct = 0;

    if (isMaterialWorkItem(wi)) {
      const linkedPos = activePos.filter(
        (po) =>
          po.workItemId === wi.id ||
          (materialWorkItemCount === 1 && !po.workItemId)
      );
      const totalOrderedVol = linkedPos.reduce(
        (sum, po) =>
          sum +
          (po.items || []).reduce((s, it) => s + Math.max(0, Number(it.volume || 0)), 0),
        0
      );
      const linkedGrs = linkedPos.flatMap((po) => grsByPoId.get(po.id) || []);
      if (linkedGrs.length > 0) hasAnyProjectHistory = true;

      if (totalOrderedVol > 0 && linkedGrs.length > 0) {
        const receivedAsOf = linkedGrs
          .filter((gr) => {
            const gKey = toCalendarDateKey(gr.receiptDate);
            return Boolean(gKey) && gKey! <= asOfKey;
          })
          .reduce((sum, gr) => sum + Math.max(0, Number(gr.receivedVolume || 0)), 0);
        wiPct = roundToOneDecimal((receivedAsOf / totalOrderedVol) * 100);
      } else if (isCurrentCutoff) {
        wiPct = roundToOneDecimal(Number(wi.progress || 0));
      } else if (wi.status === "Completed") {
        const wiEndKey = toCalendarDateKey(wi.endDate);
        wiPct = wiEndKey && wiEndKey <= asOfKey ? 100 : 0;
      }
    } else {
      const targetMeta = resolveWorkItemVolumeTarget({
        workItemId: wi.id,
        projectId: project.id,
        spkContracts: projectSpks,
        uspks: projectUspks,
        strictSource: true,
      });

      const nonDeletedWiSpks = projectSpks.filter(
        (s) => !s.deletedAt && s.workItemId === wi.id && (Number(s.targetVolume) || 0) > 0
      );
      const activeWiSpks = nonDeletedWiSpks.filter((s) => s.status !== "DRAFT");
      const spkPoolForTarget = activeWiSpks.length > 0 ? activeWiSpks : nonDeletedWiSpks;
      const effectiveTargetVolume =
        spkPoolForTarget.length > 1
          ? spkPoolForTarget.reduce(
              (sum, s) => sum + Math.max(0, Number(s.targetVolume || 0)),
              0
            )
          : targetMeta.targetVolume;

      const isWeeklyMode = wi.progressMode === "Weekly";
      const allWiLogs = isWeeklyMode
        ? projectWeekly.filter((w) => w.workItemId === wi.id)
        : projectDaily.filter(
            (d) => d.workItemId === wi.id && d.periodType !== "WEEKLY"
          );

      if (allWiLogs.length > 0) {
        hasAnyProjectHistory = true;
        if (isWeeklyMode) {
          const logsUpTo = (allWiLogs as WeeklyProgressRecord[]).filter((w) => {
            const wKey = toCalendarDateKey(w.endDate || w.startDate);
            return Boolean(wKey) && wKey! <= asOfKey;
          });
          if (logsUpTo.length > 0) {
            const volSum = logsUpTo.reduce(
              (s, w) => s + Math.max(0, Number(w.actualVolume || 0)),
              0
            );
            if (effectiveTargetVolume > 0 && volSum > 0) {
              wiPct = roundToOneDecimal((volSum / effectiveTargetVolume) * 100);
            } else {
              wiPct = roundToOneDecimal(
                Math.max(0, ...logsUpTo.map((w) => Number(w.actualProgress || 0)))
              );
            }
          }
        } else {
          const logsUpTo = (allWiLogs as DailyProgressRecord[]).filter((d) => {
            const dKey = toCalendarDateKey(d.date);
            return Boolean(dKey) && dKey! <= asOfKey;
          });
          if (logsUpTo.length > 0) {
            const volSum = logsUpTo.reduce(
              (s, d) => s + Math.max(0, Number(d.actualVolume || 0)),
              0
            );
            if (effectiveTargetVolume > 0 && volSum > 0) {
              wiPct = roundToOneDecimal((volSum / effectiveTargetVolume) * 100);
            } else {
              wiPct = roundToOneDecimal(
                Math.max(0, ...logsUpTo.map((d) => Number(d.progressPercent || 0)))
              );
            }
          }
        }
      } else if (isCurrentCutoff) {
        wiPct = roundToOneDecimal(Number(wi.progress || 0));
      } else if (wi.status === "Completed") {
        const wiEndKey = toCalendarDateKey(wi.endDate);
        wiPct = wiEndKey && wiEndKey <= asOfKey ? 100 : 0;
      }
    }

    weightedSum += wiPct * wWeight;
  }

  const computed = roundToOneDecimal(weightedSum / totalWeight);
  if (
    !hasAnyProjectHistory &&
    isCurrentCutoff &&
    computed === 0 &&
    Number(project.progress || 0) > 0
  ) {
    return roundToOneDecimal(Number(project.progress));
  }
  return computed;
}

function resolveExecutionStatus(status: Project["status"]): WeeklyExecutionStatus {
  switch (status) {
    case "Completed":
      return "Done";
    case "In Progress":
      return "WIP";
    case "On Hold":
      return "Hold";
    default:
      return "Not Yet";
  }
}

export function buildWeeklyOutlookReport(
  input: WeeklyOutlookInput,
  filters: PortfolioReportFilter,
  options: WeeklyOutlookOptions
): WeeklyOutlookReport {
  const todayIso =
    toCalendarDateKey(options.referenceToday) || getTodayWibDateKey();
  const cutOffDate = toCalendarDateKey(options.cutOffDate) || todayIso;
  const lastWeekDate = shiftCalendarDays(cutOffDate, -7);
  const isThisWeekCurrent = cutOffDate >= todayIso;
  const isLastWeekCurrent = lastWeekDate >= todayIso;

  const targetYear = (options.targetYear || "all").trim() || "all";
  const outlookFilter = options.outlookFilter || "all";
  const query = filters.search.trim().toLowerCase();
  const fromKey = toCalendarDateKey(filters.dateFrom);
  const toKey = toCalendarDateKey(filters.dateTo);

  const afcesByProject = new Map<string, AFCEDocument[]>();
  for (const a of input.afces) {
    const list = afcesByProject.get(a.projectId) || [];
    list.push(a);
    afcesByProject.set(a.projectId, list);
  }

  const prsByProject = new Map<string, PurchaseRequisition[]>();
  for (const pr of input.prs) {
    const list = prsByProject.get(pr.projectId) || [];
    list.push(pr);
    prsByProject.set(pr.projectId, list);
  }

  const posByProject = new Map<string, PurchaseOrder[]>();
  for (const po of input.pos) {
    const list = posByProject.get(po.projectId) || [];
    list.push(po);
    posByProject.set(po.projectId, list);
  }

  const grsByPoId = new Map<string, GoodsReceipt[]>();
  for (const gr of input.grs) {
    if (!gr.poId) continue;
    const list = grsByPoId.get(gr.poId) || [];
    list.push(gr);
    grsByPoId.set(gr.poId, list);
  }

  const uspksByProject = new Map<string, USPKItem[]>();
  for (const u of input.uspks) {
    const list = uspksByProject.get(u.projectId) || [];
    list.push(u);
    uspksByProject.set(u.projectId, list);
  }

  const spksByProject = new Map<string, SPKContract[]>();
  for (const s of input.spkContracts) {
    const list = spksByProject.get(s.projectId) || [];
    list.push(s);
    spksByProject.set(s.projectId, list);
  }

  const dailyByProject = new Map<string, DailyProgressRecord[]>();
  for (const d of input.dailyProgress) {
    const list = dailyByProject.get(d.projectId) || [];
    list.push(d);
    dailyByProject.set(d.projectId, list);
  }

  const weeklyByProject = new Map<string, WeeklyProgressRecord[]>();
  for (const w of input.weeklyProgress) {
    const list = weeklyByProject.get(w.projectId) || [];
    list.push(w);
    weeklyByProject.set(w.projectId, list);
  }

  const groupedMap = new Map<string, WeeklyOutlookRow[]>();
  const companySet = new Set<string>();

  for (const p of input.projects) {
    if (!matchesPortfolioFilter(p, filters, query, fromKey, toKey)) continue;
    if (p.status === "Cancelled" && filters.status !== "Cancelled") continue;

    const targetEndKey = toCalendarDateKey(p.targetEndDate || p.baselineEndDate);
    const baselineEndKey = toCalendarDateKey(p.baselineEndDate);
    if (targetYear !== "all") {
      const targetEndYear = targetEndKey ? targetEndKey.slice(0, 4) : null;
      const baselineEndYear = baselineEndKey ? baselineEndKey.slice(0, 4) : null;
      if (targetEndYear !== targetYear && baselineEndYear !== targetYear) continue;
    }

    if (p.companyName?.trim()) {
      companySet.add(p.companyName.trim());
    }

    const projectAfces = afcesByProject.get(p.id) || [];
    const projectPrs = prsByProject.get(p.id) || [];
    const projectPos = posByProject.get(p.id) || [];
    const projectUspks = uspksByProject.get(p.id) || [];
    const projectSpks = spksByProject.get(p.id) || [];
    const projectDaily = dailyByProject.get(p.id) || [];
    const projectWeekly = weeklyByProject.get(p.id) || [];

    const arStatus = resolveArStatus(p, projectAfces);
    const poStatus = resolvePoStatus(p, projectPrs, projectPos);
    const spkStatus = resolveSpkStatus(p, projectUspks, projectSpks);
    const volMeta = resolveProjectUomAndVolume(p, projectSpks, projectPos);

    const lastWeekProgress = computeProjectProgressAsOf({
      project: p,
      projectPos,
      projectUspks,
      projectSpks,
      grsByPoId,
      projectDaily,
      projectWeekly,
      asOfKey: lastWeekDate,
      isCurrentCutoff: isLastWeekCurrent,
    });

    const thisWeekProgress = computeProjectProgressAsOf({
      project: p,
      projectPos,
      projectUspks,
      projectSpks,
      grsByPoId,
      projectDaily,
      projectWeekly,
      asOfKey: cutOffDate,
      isCurrentCutoff: isThisWeekCurrent,
    });

    const executionStatus = resolveExecutionStatus(p.status);

    let autoOutlook: WeeklyOutlookStatus = "On Target";
    if (p.status === "Completed" || thisWeekProgress >= 100) {
      autoOutlook = "Selesai";
    } else if (
      p.status === "On Hold" ||
      (targetYear !== "all" &&
        targetEndKey &&
        Number(targetEndKey.slice(0, 4)) > Number(targetYear)) ||
      (p.ewsStatus === "Critical" && thisWeekProgress < 100)
    ) {
      autoOutlook = "Potensi Carry Forward";
    }

    const isOutlookManual = isValidWeeklyOutlook(p.weeklyOutlook);
    const outlook: WeeklyOutlookStatus = isOutlookManual
      ? p.weeklyOutlook!
      : autoOutlook;

    const noteCandidates: Array<{ date: string; text: string }> = [];
    for (const w of projectWeekly) {
      const dKey = toCalendarDateKey(w.endDate || w.startDate) || "";
      const txt = (w.notes || "").trim();
      if (txt && (!dKey || dKey <= cutOffDate)) {
        noteCandidates.push({ date: dKey, text: txt });
      }
    }
    for (const d of projectDaily) {
      const dKey = toCalendarDateKey(d.date) || "";
      const txt = (d.notes || "").trim();
      if (txt && (!dKey || dKey <= cutOffDate)) {
        noteCandidates.push({ date: dKey, text: txt });
      }
    }
    noteCandidates.sort((a, b) => b.date.localeCompare(a.date));

    let autoRemarks = noteCandidates[0]?.text || "";
    if (!autoRemarks && p.status === "Completed") {
      autoRemarks = formatCompletionShortNote(p.actualEndDate || p.targetEndDate);
    }

    const manualRemarks = (p.reportNotes || "").trim();
    const shortRemarks = manualRemarks || autoRemarks;

    const needsAttentionManual = Boolean(p.needsAttention);
    const isAttention =
      needsAttentionManual || outlook === "Potensi Carry Forward";

    const rawIssue = (p.weeklyIssue || "").trim();
    const isIssueMissing = isAttention && !rawIssue;
    const issueText = rawIssue
      ? rawIssue
      : outlook === "Potensi Carry Forward"
      ? "Belum ada uraian issue tercatat (ditandai otomatis karena outlook Potensi Carry Forward)."
      : isAttention
      ? "Belum ada uraian issue tercatat."
      : "";

    const correctiveActionRaw = p.correctiveAction || "";
    const correctiveActionItems = parseCorrectiveActions(correctiveActionRaw);

    const categoryName = (p.projectCategoryName || "").trim() || "Tanpa Kategori";
    const list = groupedMap.get(categoryName) || [];
    list.push({
      rowNumber: 0,
      projectId: p.id,
      projectCode: p.code,
      projectName: p.name,
      companyName: p.companyName || "-",
      locationName: p.locationName || "-",
      categoryName,
      uom: volMeta.uom,
      autoUom: volMeta.autoUom,
      workVolume: volMeta.workVolume,
      autoWorkVolume: volMeta.autoWorkVolume,
      volumeSource: volMeta.volumeSource,
      arStatus,
      poStatus,
      spkStatus,
      targetEndDate: targetEndKey || "",
      targetCompletionLabel: formatMonthYearShort(targetEndKey),
      executionStatus,
      lastWeekProgress,
      thisWeekProgress,
      outlook,
      autoOutlook,
      isOutlookManual,
      shortRemarks,
      autoRemarks,
      needsAttentionManual,
      isAttention,
      issueText,
      isIssueMissing,
      correctiveActionRaw,
      correctiveActionItems,
      rawProject: p,
    });
    groupedMap.set(categoryName, list);
  }

  const sortedCategories = Array.from(groupedMap.keys()).sort((a, b) => {
    if (a === "Tanpa Kategori") return 1;
    if (b === "Tanpa Kategori") return -1;
    return a.localeCompare(b, "id");
  });

  const groups: WeeklyOutlookGroup[] = [];
  const filteredGroups: WeeklyOutlookGroup[] = [];
  const categorySummaries: WeeklyOutlookCategorySummary[] = [];
  const attentionRows: WeeklyOutlookRow[] = [];

  let runningNo = 1;
  let totalProjects = 0;
  let selesaiCount = 0;
  let onTargetCount = 0;
  let carryForwardCount = 0;
  let progressSum = 0;
  let totalFilteredRows = 0;

  for (const cat of sortedCategories) {
    const items = groupedMap.get(cat) || [];
    items.sort(
      (a, b) =>
        a.projectCode.localeCompare(b.projectCode, "id") ||
        a.projectName.localeCompare(b.projectName, "id")
    );

    let catSelesai = 0;
    let catOnTarget = 0;
    let catCarry = 0;
    let catProgressSum = 0;

    const numberedRows = items.map((item) => {
      const row: WeeklyOutlookRow = { ...item, rowNumber: runningNo++ };
      totalProjects += 1;
      progressSum += row.thisWeekProgress;
      catProgressSum += row.thisWeekProgress;

      if (row.outlook === "Selesai") {
        selesaiCount += 1;
        catSelesai += 1;
      } else if (row.outlook === "Potensi Carry Forward") {
        carryForwardCount += 1;
        catCarry += 1;
      } else {
        onTargetCount += 1;
        catOnTarget += 1;
      }

      if (row.isAttention) {
        attentionRows.push(row);
      }
      return row;
    });

    groups.push({
      categoryName: cat,
      projectCount: numberedRows.length,
      rows: numberedRows,
    });

    categorySummaries.push({
      categoryName: cat,
      total: numberedRows.length,
      selesaiCount: catSelesai,
      onTargetCount: catOnTarget,
      carryForwardCount: catCarry,
      avgProgress:
        numberedRows.length > 0
          ? roundToOneDecimal(catProgressSum / numberedRows.length)
          : 0,
    });

    const fRows =
      outlookFilter === "all"
        ? numberedRows
        : numberedRows.filter((r) => r.outlook === outlookFilter);

    if (fRows.length > 0) {
      totalFilteredRows += fRows.length;
      filteredGroups.push({
        categoryName: cat,
        projectCount: fRows.length,
        rows: fRows,
      });
    }
  }

  let scopeCompanyLabel = "Semua PT";
  if (filters.companyNames.length === 1) {
    scopeCompanyLabel = filters.companyNames[0];
  } else if (filters.companyNames.length > 1) {
    scopeCompanyLabel =
      filters.companyNames.length <= 3
        ? filters.companyNames.join(", ")
        : `Multi-PT (${filters.companyNames.length} PT)`;
  } else if (companySet.size === 1) {
    scopeCompanyLabel = Array.from(companySet)[0];
  }

  const targetYearLabel = targetYear === "all" ? "Semua Tahun" : targetYear;
  const yearSuffix = targetYear === "all" ? "" : ` ${targetYear}`;
  const reportTitle = `Laporan outlook proyek WM ${scopeCompanyLabel}${yearSuffix}`;

  const pct = (count: number) =>
    totalProjects > 0 ? Math.round((count / totalProjects) * 100) : 0;

  return {
    reportTitle,
    scopeCompanyLabel,
    targetYearLabel,
    cutOffDate,
    lastWeekDate,
    lastUpdateLabel: formatLongDateID(cutOffDate),
    summary: {
      totalProjects,
      selesaiCount,
      onTargetCount,
      carryForwardCount,
      selesaiPercent: pct(selesaiCount),
      onTargetPercent: pct(onTargetCount),
      carryForwardPercent: pct(carryForwardCount),
      avgThisWeekProgress:
        totalProjects > 0 ? roundToOneDecimal(progressSum / totalProjects) : 0,
    },
    categorySummaries,
    groups,
    filteredGroups,
    totalFilteredRows,
    attentionRows,
  };
}
