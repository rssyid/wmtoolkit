import type {
  AFCEDocument,
  DailyProgressRecord,
  GoodsReceipt,
  MonthlyRiskStatus,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  SPKContract,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";
import {
  matchesPortfolioFilter,
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";

export type WmDeadlineSource =
  | "manual"
  | "pr"
  | "po"
  | "work_item"
  | "project"
  | "wbs"
  | "none";
export type WmRemarksSource =
  | "manual"
  | "gr"
  | "progress"
  | "work_item_notes"
  | "none";
export type WmQuantitySource = "manual" | "po" | "spk" | "none";

export interface WmQuantityEntry {
  unit: string;
  quantity: number;
}

export const MONTHLY_RISK_OPTIONS: MonthlyRiskStatus[] = [
  "Done",
  "On Track",
  "WIP",
  "Delay",
  "Postpone",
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

export interface WmSummaryInput {
  projects: Project[];
  afces: AFCEDocument[];
  prs: PurchaseRequisition[];
  pos: PurchaseOrder[];
  grs: GoodsReceipt[];
  spkContracts: SPKContract[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
}

export interface WmSummaryRow {
  workItemId: string;
  itemName: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  categoryName: string;
  locationName: string;
  companyName: string;
  rowNumber: number;
  unitCount: number | null;
  unitLabel: string | null;
  quantities: WmQuantityEntry[];
  autoQuantities: WmQuantityEntry[];
  unitDisplay: string;
  autoUnitDisplay: string;
  unitSource: WmQuantitySource;
  afceReleaseDate: string | null;
  prCreateDate: string | null;
  prCount: number;
  prNumbersSummary: string;
  poSpkDate: string | null;
  poSpkCount: number;
  poSpkDocsSummary: string;
  materialOnsitePercent: number | null;
  poDeadlineDate: string | null;
  poDeadlineSource: WmDeadlineSource;
  fallbackPoDeadlineDate: string | null;
  materialDeadlineDate: string | null;
  materialDeadlineSource: WmDeadlineSource;
  fallbackMaterialDeadlineDate: string | null;
  targetEndDate: string | null;
  riskStatus: MonthlyRiskStatus;
  autoRiskStatus: MonthlyRiskStatus;
  isRiskManual: boolean;
  remarks: string;
  autoRemarks: string;
  remarksSource: WmRemarksSource;
  lastUpdated: string;
  rawProject: Project;
  rawWorkItem: WorkItem;
}

export interface WmSummaryGroup {
  categoryName: string;
  rows: WmSummaryRow[];
  subtotalUnits: number;
  subtotalQuantities: WmQuantityEntry[];
  subtotalUnitsDisplay: string;
}

export interface WmSummaryReport {
  reportTitle: string;
  scopeLabel: string;
  lastUpdateDate: string;
  lastUpdateLabel: string;
  groups: WmSummaryGroup[];
  totalItems: number;
  totalProjects: number;
  grandTotalUnits: number;
  grandTotalQuantities: WmQuantityEntry[];
  grandTotalUnitsDisplay: string;
}

export function formatQuantityNumber(qty: number): string {
  const rounded = Math.round(qty * 100) / 100;
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(rounded);
}

/**
 * Menggabungkan daftar entri kuantitas berdasarkan satuan (case-insensitive) dengan mempertahankan casing pertama.
 */
export function mergeQuantityEntries(
  entries: WmQuantityEntry[]
): WmQuantityEntry[] {
  const map = new Map<string, WmQuantityEntry>();
  for (const entry of entries) {
    const qty = Number(entry.quantity || 0);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const rawUnit = (entry.unit || "").trim() || "Unit";
    const key = rawUnit.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.quantity += qty;
    } else {
      map.set(key, { unit: rawUnit, quantity: qty });
    }
  }
  return Array.from(map.values());
}

export function formatQuantityBreakdown(entries: WmQuantityEntry[]): string {
  if (entries.length === 0) return "-";
  return entries
    .map((e) => `${formatQuantityNumber(e.quantity)} ${e.unit}`)
    .join(", ");
}

/**
 * Memformat tanggal YYYY-MM-DD / ISO menjadi format ringkas "dd/MM" (contoh: "07/04").
 */
export function formatShortDayMonth(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const trimmed = dateStr.trim();
  if (!trimmed) return "-";
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "-";
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

/**
 * Memformat tanggal menjadi label "DD MMMM" Bahasa Indonesia (contoh: "30 November").
 */
export function formatLastUpdateLabel(dateStr?: string | null): string {
  const trimmed = (dateStr || "").trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const monthIdx = Number(isoMatch[2]) - 1;
    const dayNum = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && dayNum >= 1 && dayNum <= 31) {
      return `${dayNum} ${ID_MONTHS_FULL[monthIdx]}`;
    }
  }
  const parsed = trimmed ? new Date(trimmed) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return `${safeDate.getDate()} ${ID_MONTHS_FULL[safeDate.getMonth()]}`;
}

function normalizeDateKey(val?: string | null): string {
  if (!val) return "";
  const trimmed = val.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function pickEarliestDate(candidates: string[]): string | null {
  let best = "";
  for (const raw of candidates) {
    const d = normalizeDateKey(raw);
    if (!d) continue;
    if (!best || d < best) {
      best = d;
    }
  }
  return best || null;
}

function pickLatestDate(candidates: Array<string | undefined | null>): string | null {
  let best = "";
  for (const raw of candidates) {
    const d = normalizeDateKey(raw);
    if (!d) continue;
    if (!best || d > best) {
      best = d;
    }
  }
  return best || null;
}

function computeMaterialOnsitePercent(activePos: PurchaseOrder[]): number | null {
  if (activePos.length === 0) return null;

  let totalVolume = 0;
  let totalReceived = 0;
  for (const po of activePos) {
    for (const item of po.items || []) {
      const vol = Number(item.volume || 0);
      const rec = Number(item.receivedVolume || 0);
      if (vol > 0) {
        totalVolume += vol;
        totalReceived += Math.min(vol, Math.max(0, rec));
      }
    }
  }

  if (totalVolume > 0) {
    return Math.min(100, Math.max(0, Math.round((totalReceived / totalVolume) * 100)));
  }

  const avgReceipt =
    activePos.reduce((acc, po) => acc + Number(po.receiptProgressPercent || 0), 0) /
    activePos.length;
  return Math.min(100, Math.max(0, Math.round(avgReceipt)));
}

function computeWorkItemAutoRiskStatus(
  workItem: WorkItem,
  project: Project,
  wiEndDate: string | null,
  referenceDate: string
): MonthlyRiskStatus {
  if (workItem.status === "Completed") return "Done";
  if (
    workItem.status === "On Hold" ||
    workItem.status === "Cancelled" ||
    project.status === "On Hold" ||
    project.status === "Cancelled"
  ) {
    return "Postpone";
  }
  if (
    project.ewsStatus === "Critical" ||
    (Boolean(wiEndDate) && wiEndDate! < referenceDate)
  ) {
    return "Delay";
  }
  return "WIP";
}

function isValidRiskStatus(val?: string | null): val is MonthlyRiskStatus {
  return (
    val === "Done" ||
    val === "On Track" ||
    val === "WIP" ||
    val === "Delay" ||
    val === "Postpone"
  );
}

/**
 * Menyusun data laporan Summary Project WM berbasis Item Pembelian (WorkItem Material / pengadaan barang)
 * di dalam proyek, terkelompok per Kategori Proyek.
 */
export function buildWmSummaryReport(
  input: WmSummaryInput,
  filters: PortfolioReportFilter,
  referenceDate?: string
): WmSummaryReport {
  const {
    projects,
    afces,
    prs,
    pos,
    grs,
    spkContracts,
    dailyProgress,
    weeklyProgress,
  } = input;

  const todayIso = normalizeDateKey(referenceDate) || new Date().toISOString().slice(0, 10);
  const query = filters.search.trim().toLowerCase();
  const fromTime = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null;
  const toTime = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59`).getTime() : null;

  const approvedAfceByProject = new Map<string, AFCEDocument>();
  for (const a of afces) {
    if (a.deletedAt || a.status !== "Approved") continue;
    const prev = approvedAfceByProject.get(a.projectId);
    if (!prev || (!prev.approvedAt && a.approvedAt)) {
      approvedAfceByProject.set(a.projectId, a);
    }
  }

  const prsByProject = new Map<string, PurchaseRequisition[]>();
  for (const pr of prs) {
    if (pr.deletedAt || pr.status === "Cancelled") continue;
    const list = prsByProject.get(pr.projectId) || [];
    list.push(pr);
    prsByProject.set(pr.projectId, list);
  }

  const activePosByProject = new Map<string, PurchaseOrder[]>();
  const allPosByProject = new Map<string, PurchaseOrder[]>();
  for (const po of pos) {
    if (!po.deletedAt) {
      const allList = allPosByProject.get(po.projectId) || [];
      allList.push(po);
      allPosByProject.set(po.projectId, allList);
    }
    if (po.deletedAt || po.status === "Cancelled") continue;
    const list = activePosByProject.get(po.projectId) || [];
    list.push(po);
    activePosByProject.set(po.projectId, list);
  }

  const activeSpksByProject = new Map<string, SPKContract[]>();
  for (const spk of spkContracts) {
    if (spk.deletedAt) continue;
    const list = activeSpksByProject.get(spk.projectId) || [];
    list.push(spk);
    activeSpksByProject.set(spk.projectId, list);
  }

  const dailyByProject = new Map<string, DailyProgressRecord[]>();
  for (const d of dailyProgress) {
    const list = dailyByProject.get(d.projectId) || [];
    list.push(d);
    dailyByProject.set(d.projectId, list);
  }

  const weeklyByProject = new Map<string, WeeklyProgressRecord[]>();
  for (const w of weeklyProgress) {
    const list = weeklyByProject.get(w.projectId) || [];
    list.push(w);
    weeklyByProject.set(w.projectId, list);
  }

  const groupedMap = new Map<string, WmSummaryRow[]>();
  const companySet = new Set<string>();
  const contributingProjectIds = new Set<string>();
  const lastUpdateCandidates: string[] = [];

  for (const p of projects) {
    if (!matchesPortfolioFilter(p, filters, query, fromTime, toTime)) continue;

    const projectPrs = prsByProject.get(p.id) || [];
    const projectPos = activePosByProject.get(p.id) || [];
    const projectAllPos = allPosByProject.get(p.id) || [];
    const projectSpks = activeSpksByProject.get(p.id) || [];

    const prWorkItemIds = new Set(
      projectPrs.map((pr) => pr.workItemId).filter(Boolean)
    );
    const poWorkItemIds = new Set(
      projectPos.map((po) => po.workItemId).filter(Boolean)
    );

    const purchaseItems = (p.workItems || []).filter(
      (wi) =>
        wi.type === "Material" ||
        wi.phase === "Supporting Materials" ||
        wi.procurementType === "Purchase" ||
        prWorkItemIds.has(wi.id) ||
        poWorkItemIds.has(wi.id)
    );

    if (purchaseItems.length === 0) continue;

    contributingProjectIds.add(p.id);
    if (p.companyName?.trim()) {
      companySet.add(p.companyName.trim());
    }
    if (p.lastUpdated) {
      lastUpdateCandidates.push(p.lastUpdated);
    }

    const categoryName = (p.projectCategoryName || "").trim() || "Tanpa Kategori";
    const approvedAfce = approvedAfceByProject.get(p.id);
    const afceReleaseDate = approvedAfce?.approvedAt
      ? normalizeDateKey(approvedAfce.approvedAt) || null
      : null;

    const wbsTenderEndDate = pickLatestDate(
      (p.workItems || [])
        .filter((w) => w.phase === "Tender")
        .map((w) => w.endDate)
    );
    const projectPoDeadline = normalizeDateKey(p.poDeadlineDate) || null;
    const fallbackPoDeadlineDate = projectPoDeadline || wbsTenderEndDate || null;
    const projectMatDeadline = normalizeDateKey(p.materialDeadlineDate) || null;

    const projectDaily = dailyByProject.get(p.id) || [];
    const projectWeekly = weeklyByProject.get(p.id) || [];

    for (const wi of purchaseItems) {
      const linkedPrs = projectPrs.filter(
        (pr) => pr.workItemId === wi.id || (purchaseItems.length === 1 && !pr.workItemId)
      );
      const prCreateDate = pickEarliestDate(
        linkedPrs.map((pr) => pr.releaseDate || pr.createdAt)
      );
      const prNumbersSummary = linkedPrs
        .map((pr) => pr.prNumber)
        .filter(Boolean)
        .join(", ");

      const linkedPos = projectPos.filter(
        (po) => po.workItemId === wi.id || (purchaseItems.length === 1 && !po.workItemId)
      );
      const linkedSpks = projectSpks.filter((spk) => spk.workItemId === wi.id);

      const poSpkDate = pickEarliestDate([
        ...linkedPos.map((po) => po.poDate || po.releaseDate),
        ...linkedSpks.map((spk) => spk.releasedAt || spk.startDate || spk.createdAt),
      ]);
      const poSpkDocsSummary = [
        ...linkedPos.map((po) => po.poNumber),
        ...linkedSpks.map((spk) => spk.spkNumber),
      ]
        .filter(Boolean)
        .join(", ");

      const materialOnsitePercent = computeMaterialOnsitePercent(linkedPos);

      // Penarikan kuantitas & satuan (Manual override -> PO items -> SPK targetVolume)
      const poQuantities = mergeQuantityEntries(
        linkedPos.flatMap((po) =>
          (po.items || [])
            .filter((it) => Number(it.volume || 0) > 0)
            .map((it) => ({
              quantity: Number(it.volume),
              unit: (it.unit || "").trim() || "Unit",
            }))
        )
      );
      const spkQuantities = mergeQuantityEntries(
        linkedSpks
          .filter((spk) => Number(spk.targetVolume || 0) > 0)
          .map((spk) => ({
            quantity: Number(spk.targetVolume),
            unit: (spk.unit || "").trim() || "Unit",
          }))
      );

      let autoQuantities: WmQuantityEntry[] = [];
      let autoQuantitySource: WmQuantitySource = "none";
      if (poQuantities.length > 0) {
        autoQuantities = poQuantities;
        autoQuantitySource = "po";
      } else if (spkQuantities.length > 0) {
        autoQuantities = spkQuantities;
        autoQuantitySource = "spk";
      }
      const autoUnitDisplay = formatQuantityBreakdown(autoQuantities);

      const unitCount =
        typeof wi.unitCount === "number" && Number.isFinite(wi.unitCount)
          ? wi.unitCount
          : null;
      const unitLabel = wi.unitLabel ? wi.unitLabel.trim() : null;

      let quantities: WmQuantityEntry[];
      let unitDisplay: string;
      let unitSource: WmQuantitySource;

      if (unitCount !== null) {
        const resolvedUnit = unitLabel || "Unit";
        quantities = unitCount > 0 ? [{ quantity: unitCount, unit: resolvedUnit }] : [];
        unitDisplay = `${formatQuantityNumber(unitCount)} ${resolvedUnit}`;
        unitSource = "manual";
      } else {
        quantities = autoQuantities;
        unitDisplay = autoUnitDisplay;
        unitSource = autoQuantitySource;
      }

      const prPoDeadlineDate = pickLatestDate(
        linkedPrs.map((pr) => pr.poDeadlineDate)
      );
      const effectiveFallbackPoDeadline =
        prPoDeadlineDate || fallbackPoDeadlineDate;
      const manualItemPoDeadline = normalizeDateKey(wi.poDeadlineDate) || null;
      const poDeadlineDate = manualItemPoDeadline || effectiveFallbackPoDeadline;
      const poDeadlineSource: WmDeadlineSource = manualItemPoDeadline
        ? "manual"
        : prPoDeadlineDate
        ? "pr"
        : projectPoDeadline
        ? "project"
        : wbsTenderEndDate
        ? "wbs"
        : "none";

      const wiEndDate = normalizeDateKey(wi.endDate) || null;
      const poMatDeadlineDate = pickLatestDate(
        linkedPos.map((po) => po.materialDeadlineDate)
      );
      const fallbackMaterialDeadlineDate =
        poMatDeadlineDate || wiEndDate || projectMatDeadline || null;
      const manualItemMatDeadline = normalizeDateKey(wi.materialDeadlineDate) || null;
      const materialDeadlineDate = manualItemMatDeadline || fallbackMaterialDeadlineDate;
      const materialDeadlineSource: WmDeadlineSource = manualItemMatDeadline
        ? "manual"
        : poMatDeadlineDate
        ? "po"
        : wiEndDate
        ? "work_item"
        : projectMatDeadline
        ? "project"
        : "none";

      const targetEndDate = wiEndDate || normalizeDateKey(p.targetEndDate) || null;

      const autoRiskStatus = computeWorkItemAutoRiskStatus(
        wi,
        p,
        wiEndDate,
        todayIso
      );
      const isRiskManual = isValidRiskStatus(wi.monthlyRiskStatus);
      const riskStatus = isRiskManual ? wi.monthlyRiskStatus! : autoRiskStatus;

      const linkedAllPoIds = new Set(
        projectAllPos
          .filter(
            (po) =>
              po.workItemId === wi.id || (purchaseItems.length === 1 && !po.workItemId)
          )
          .map((po) => po.id)
      );

      const remarkCandidates: Array<{
        date: string;
        text: string;
        source: "gr" | "progress";
      }> = [];

      for (const gr of grs) {
        if (!linkedAllPoIds.has(gr.poId)) continue;
        const text = (gr.notes || "").trim();
        if (!text) continue;
        remarkCandidates.push({
          date: normalizeDateKey(gr.receiptDate),
          text,
          source: "gr",
        });
      }
      for (const d of projectDaily) {
        if (d.workItemId !== wi.id) continue;
        const text = (d.notes || "").trim();
        if (!text) continue;
        remarkCandidates.push({
          date: normalizeDateKey(d.date),
          text,
          source: "progress",
        });
      }
      for (const w of projectWeekly) {
        if (w.workItemId !== wi.id) continue;
        const text = (w.notes || "").trim();
        if (!text) continue;
        remarkCandidates.push({
          date: normalizeDateKey(w.endDate || w.startDate),
          text,
          source: "progress",
        });
      }

      remarkCandidates.sort((a, b) => b.date.localeCompare(a.date));
      const latestCandidate = remarkCandidates[0];
      const fallbackWiNotes = (wi.notes || "").trim();

      let autoRemarks = "";
      let autoRemarksSource: WmRemarksSource = "none";
      if (latestCandidate) {
        autoRemarks = latestCandidate.text;
        autoRemarksSource = latestCandidate.source;
      } else if (fallbackWiNotes) {
        autoRemarks = fallbackWiNotes;
        autoRemarksSource = "work_item_notes";
      }

      const manualNotes = (wi.reportNotes || "").trim();
      const remarks = manualNotes || autoRemarks;
      const remarksSource: WmRemarksSource = manualNotes
        ? "manual"
        : autoRemarksSource;

      const row: WmSummaryRow = {
        workItemId: wi.id,
        itemName: wi.name,
        projectId: p.id,
        projectCode: p.code,
        projectName: p.name,
        categoryName,
        locationName: p.locationName || "-",
        companyName: p.companyName || "-",
        rowNumber: 0,
        unitCount,
        unitLabel,
        quantities,
        autoQuantities,
        unitDisplay,
        autoUnitDisplay,
        unitSource,
        afceReleaseDate,
        prCreateDate,
        prCount: linkedPrs.length,
        prNumbersSummary,
        poSpkDate,
        poSpkCount: linkedPos.length + linkedSpks.length,
        poSpkDocsSummary,
        materialOnsitePercent,
        poDeadlineDate,
        poDeadlineSource,
        fallbackPoDeadlineDate: effectiveFallbackPoDeadline,
        materialDeadlineDate,
        materialDeadlineSource,
        fallbackMaterialDeadlineDate,
        targetEndDate,
        riskStatus,
        autoRiskStatus,
        isRiskManual,
        remarks,
        autoRemarks,
        remarksSource,
        lastUpdated: normalizeDateKey(p.lastUpdated),
        rawProject: p,
        rawWorkItem: wi,
      };

      const existingList = groupedMap.get(categoryName) || [];
      existingList.push(row);
      groupedMap.set(categoryName, existingList);
    }
  }

  const sortedCategories = Array.from(groupedMap.keys()).sort((a, b) => {
    if (a === "Tanpa Kategori") return 1;
    if (b === "Tanpa Kategori") return -1;
    return a.localeCompare(b, "id");
  });

  const groups: WmSummaryGroup[] = [];
  let totalItems = 0;
  const allQuantityEntries: WmQuantityEntry[] = [];

  for (const cat of sortedCategories) {
    const items = groupedMap.get(cat) || [];
    items.sort(
      (a, b) =>
        a.projectCode.localeCompare(b.projectCode, "id") ||
        a.itemName.localeCompare(b.itemName, "id")
    );
    const groupQuantityEntries: WmQuantityEntry[] = [];
    const numberedRows = items.map((item, idx) => {
      groupQuantityEntries.push(...item.quantities);
      allQuantityEntries.push(...item.quantities);
      return {
        ...item,
        rowNumber: idx + 1,
      };
    });
    const subtotalQuantities = mergeQuantityEntries(groupQuantityEntries);
    const subtotalUnits = subtotalQuantities.reduce((sum, q) => sum + q.quantity, 0);
    totalItems += numberedRows.length;
    groups.push({
      categoryName: cat,
      rows: numberedRows,
      subtotalUnits,
      subtotalQuantities,
      subtotalUnitsDisplay: formatQuantityBreakdown(subtotalQuantities),
    });
  }

  const grandTotalQuantities = mergeQuantityEntries(allQuantityEntries);
  const grandTotalUnits = grandTotalQuantities.reduce((sum, q) => sum + q.quantity, 0);

  let scopeLabel = "Semua Unit";
  if (filters.locationName !== "all") {
    scopeLabel = filters.locationName;
  } else if (filters.companyName !== "all") {
    scopeLabel = filters.companyName;
  } else if (companySet.size === 1) {
    scopeLabel = Array.from(companySet)[0];
  }

  const lastUpdateDate = pickLatestDate(lastUpdateCandidates) || todayIso;

  return {
    reportTitle: `Summary Project WM - ${scopeLabel}`,
    scopeLabel,
    lastUpdateDate,
    lastUpdateLabel: formatLastUpdateLabel(lastUpdateDate),
    groups,
    totalItems,
    totalProjects: contributingProjectIds.size,
    grandTotalUnits,
    grandTotalQuantities,
    grandTotalUnitsDisplay: formatQuantityBreakdown(grandTotalQuantities),
  };
}
