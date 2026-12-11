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
  toCalendarDateKey,
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";
import {
  getTodayWibDateKey,
  getWibDateParts,
  toWibDateKey,
} from "@/lib/wib-date";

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
export type WmSummaryRowKind = "po" | "pr" | "work_item";

export interface WmPoItemDetail {
  materialName: string;
  quantity: number;
  unit: string;
  receivedVolume: number;
}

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
  rowKey: string;
  rowKind: WmSummaryRowKind;
  workItemId: string;
  workItemName: string;
  itemName: string;
  poId: string | null;
  poNumber: string | null;
  supplierName: string | null;
  prId: string | null;
  prNumber: string | null;
  poItemDetails: WmPoItemDetail[];
  siblingRowCount: number;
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
 * Memformat tanggal YYYY-MM-DD / ISO menjadi format ringkas "dd/MM" (contoh: "07/04")
 * berbasis kalender WIB agar konsisten pada pukul 00:00-06:59 WIB.
 */
export function formatShortDayMonth(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const parts = getWibDateParts(dateStr);
  if (!parts) return "-";
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  return `${dd}/${mm}`;
}

/**
 * Memformat tanggal menjadi label "DD MMMM" Bahasa Indonesia (contoh: "30 November")
 * berbasis kalender WIB.
 */
export function formatLastUpdateLabel(dateStr?: string | null): string {
  const trimmed = (dateStr || "").trim();
  const parts = (trimmed ? getWibDateParts(trimmed) : null) || getWibDateParts(new Date());
  if (!parts) return "-";
  return `${parts.day} ${ID_MONTHS_FULL[parts.month - 1]}`;
}

function normalizeDateKey(val?: string | null): string {
  return toWibDateKey(val) || "";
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

function computePoAutoRiskStatus(
  po: PurchaseOrder,
  workItem: WorkItem,
  project: Project,
  onsitePercent: number | null,
  deadlineDate: string | null,
  referenceDate: string
): MonthlyRiskStatus {
  if (
    onsitePercent === 100 ||
    po.status === "Closed" ||
    workItem.status === "Completed"
  ) {
    return "Done";
  }
  if (
    po.status === "Cancelled" ||
    workItem.status === "On Hold" ||
    workItem.status === "Cancelled" ||
    project.status === "On Hold" ||
    project.status === "Cancelled"
  ) {
    return "Postpone";
  }
  if (
    project.ewsStatus === "Critical" ||
    (Boolean(deadlineDate) && deadlineDate! < referenceDate)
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

  const todayIso = normalizeDateKey(referenceDate) || getTodayWibDateKey();
  const query = filters.search.trim().toLowerCase();
  const fromKey = toCalendarDateKey(filters.dateFrom);
  const toKey = toCalendarDateKey(filters.dateTo);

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

  const grsByPoId = new Map<string, GoodsReceipt[]>();
  for (const gr of grs) {
    if (!gr.poId) continue;
    const list = grsByPoId.get(gr.poId) || [];
    list.push(gr);
    grsByPoId.set(gr.poId, list);
  }

  const dailyByProjectWorkItem = new Map<string, DailyProgressRecord[]>();
  for (const d of dailyProgress) {
    if (!d.projectId || !d.workItemId) continue;
    const key = `${d.projectId}:${d.workItemId}`;
    const list = dailyByProjectWorkItem.get(key) || [];
    list.push(d);
    dailyByProjectWorkItem.set(key, list);
  }

  const weeklyByProjectWorkItem = new Map<string, WeeklyProgressRecord[]>();
  for (const w of weeklyProgress) {
    if (!w.projectId || !w.workItemId) continue;
    const key = `${w.projectId}:${w.workItemId}`;
    const list = weeklyByProjectWorkItem.get(key) || [];
    list.push(w);
    weeklyByProjectWorkItem.set(key, list);
  }

  const groupedMap = new Map<string, WmSummaryRow[]>();
  const companySet = new Set<string>();
  const contributingProjectIds = new Set<string>();
  const lastUpdateCandidates: string[] = [];

  for (const p of projects) {
    if (!matchesPortfolioFilter(p, filters, query, fromKey, toKey)) continue;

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
    const purchaseItemIdSet = new Set(purchaseItems.map((wi) => wi.id));

    const projectPrById = new Map<string, PurchaseRequisition>();
    const projectPrByNumber = new Map<string, PurchaseRequisition>();
    for (const pr of projectPrs) {
      projectPrById.set(pr.id, pr);
      if (pr.prNumber) {
        projectPrByNumber.set(pr.prNumber, pr);
      }
    }

    const projectConvertedPrIds = new Set(
      projectPos.map((po) => po.relatedPrId).filter(Boolean)
    );
    const projectConvertedPrNumbers = new Set(
      projectPos.map((po) => po.relatedPrNumber).filter(Boolean)
    );

    const unassignedPos =
      purchaseItems.length === 1
        ? projectPos.filter(
            (po) => Boolean(po.workItemId) && !purchaseItemIdSet.has(po.workItemId!)
          )
        : projectPos.filter(
            (po) => !po.workItemId || !purchaseItemIdSet.has(po.workItemId)
          );
    const unassignedPrs =
      purchaseItems.length === 1
        ? projectPrs.filter(
            (pr) => Boolean(pr.workItemId) && !purchaseItemIdSet.has(pr.workItemId!)
          )
        : projectPrs.filter(
            (pr) => !pr.workItemId || !purchaseItemIdSet.has(pr.workItemId)
          );
    const unconvertedUnassignedPrs = unassignedPrs.filter(
      (pr) =>
        !projectConvertedPrIds.has(pr.id) &&
        (!pr.prNumber || !projectConvertedPrNumbers.has(pr.prNumber))
    );
    const hasUnassignedProcurement =
      unassignedPos.length > 0 || unconvertedUnassignedPrs.length > 0;

    if (purchaseItems.length === 0 && !hasUnassignedProcurement) continue;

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

    const workItemBuckets: Array<{
      wi: WorkItem;
      linkedPrs: PurchaseRequisition[];
      linkedPos: PurchaseOrder[];
      linkedSpks: SPKContract[];
      isFallbackUnassigned: boolean;
    }> = purchaseItems.map((wi) => ({
      wi,
      linkedPrs: projectPrs.filter(
        (pr) => pr.workItemId === wi.id || (purchaseItems.length === 1 && !pr.workItemId)
      ),
      linkedPos: projectPos.filter(
        (po) => po.workItemId === wi.id || (purchaseItems.length === 1 && !po.workItemId)
      ),
      linkedSpks: projectSpks.filter((spk) => spk.workItemId === wi.id),
      isFallbackUnassigned: false,
    }));

    if (hasUnassignedProcurement) {
      const fallbackWorkItem: WorkItem = {
        id: `unassigned:${p.id}`,
        projectId: p.id,
        name: "Pengadaan Umum (Tanpa WBS)",
        type: "Material",
        weight: 0,
        startDate: p.baselineStartDate,
        endDate: p.targetEndDate || p.baselineEndDate,
        procurementType: p.procurementType || "Purchase",
        progressMode: "Daily",
        progress: 0,
        status: p.status,
        phase: "Supporting Materials",
      };
      workItemBuckets.push({
        wi: fallbackWorkItem,
        linkedPrs: unconvertedUnassignedPrs,
        linkedPos: unassignedPos,
        linkedSpks: [],
        isFallbackUnassigned: true,
      });
    }

    for (const bucket of workItemBuckets) {
      const { wi, linkedPrs, linkedPos, linkedSpks, isFallbackUnassigned } = bucket;

      const prById = new Map<string, PurchaseRequisition>();
      const prByNumber = new Map<string, PurchaseRequisition>();
      for (const pr of linkedPrs) {
        prById.set(pr.id, pr);
        if (pr.prNumber) {
          prByNumber.set(pr.prNumber, pr);
        }
      }

      const convertedPrIds = new Set(
        linkedPos.map((po) => po.relatedPrId).filter(Boolean)
      );
      const convertedPrNumbers = new Set(
        linkedPos.map((po) => po.relatedPrNumber).filter(Boolean)
      );
      const unconvertedPrs = linkedPrs.filter(
        (pr) =>
          !convertedPrIds.has(pr.id) &&
          !projectConvertedPrIds.has(pr.id) &&
          (!pr.prNumber ||
            (!convertedPrNumbers.has(pr.prNumber) &&
              !projectConvertedPrNumbers.has(pr.prNumber)))
      );

      const totalRowsForWi = linkedPos.length + unconvertedPrs.length;
      const siblingRowCount = totalRowsForWi > 0 ? totalRowsForWi : 1;

      const wiEndDate = normalizeDateKey(wi.endDate) || null;
      const targetEndDate = wiEndDate || normalizeDateKey(p.targetEndDate) || null;
      const manualItemPoDeadline = normalizeDateKey(wi.poDeadlineDate) || null;
      const manualItemMatDeadline = normalizeDateKey(wi.materialDeadlineDate) || null;

      const unitCount =
        typeof wi.unitCount === "number" && Number.isFinite(wi.unitCount)
          ? wi.unitCount
          : null;
      const unitLabel = wi.unitLabel ? wi.unitLabel.trim() : null;
      const allowWorkItemManualUnit = unitCount !== null && siblingRowCount === 1;

      const isRiskManual = isValidRiskStatus(wi.monthlyRiskStatus);
      const manualNotes = (wi.reportNotes || "").trim();
      const fallbackWiNotes = (wi.notes || "").trim();

      const progressRemarkCandidates: Array<{
        date: string;
        text: string;
        source: "progress";
      }> = [];
      const wiDailyLogs = dailyByProjectWorkItem.get(`${p.id}:${wi.id}`) || [];
      for (const d of wiDailyLogs) {
        const text = (d.notes || "").trim();
        if (!text) continue;
        progressRemarkCandidates.push({
          date: normalizeDateKey(d.date),
          text,
          source: "progress",
        });
      }
      const wiWeeklyLogs = weeklyByProjectWorkItem.get(`${p.id}:${wi.id}`) || [];
      for (const w of wiWeeklyLogs) {
        const text = (w.notes || "").trim();
        if (!text) continue;
        progressRemarkCandidates.push({
          date: normalizeDateKey(w.endDate || w.startDate),
          text,
          source: "progress",
        });
      }

      const resolveRemarksForPoIds = (
        poIds: Set<string>
      ): {
        remarks: string;
        autoRemarks: string;
        remarksSource: WmRemarksSource;
      } => {
        const candidates: Array<{
          date: string;
          text: string;
          source: "gr" | "progress";
        }> = [...progressRemarkCandidates];

        for (const poId of poIds) {
          const poGrs = grsByPoId.get(poId);
          if (!poGrs) continue;
          for (const gr of poGrs) {
            const text = (gr.notes || "").trim();
            if (!text) continue;
            candidates.push({
              date: normalizeDateKey(gr.receiptDate),
              text,
              source: "gr",
            });
          }
        }

        candidates.sort((a, b) => b.date.localeCompare(a.date));
        const latestCandidate = candidates[0];

        let autoRemarks = "";
        let autoRemarksSource: WmRemarksSource = "none";
        if (latestCandidate) {
          autoRemarks = latestCandidate.text;
          autoRemarksSource = latestCandidate.source;
        } else if (fallbackWiNotes) {
          autoRemarks = fallbackWiNotes;
          autoRemarksSource = "work_item_notes";
        }

        const remarks = manualNotes || autoRemarks;
        const remarksSource: WmRemarksSource = manualNotes
          ? "manual"
          : autoRemarksSource;
        return { remarks, autoRemarks, remarksSource };
      };

      const pushRowToCategory = (row: WmSummaryRow) => {
        const existingList = groupedMap.get(categoryName) || [];
        existingList.push(row);
        groupedMap.set(categoryName, existingList);
      };

      // A. Setiap PO aktif tampil sebagai 1 baris detail (memuat item material PO terkait)
      for (const po of linkedPos) {
        const directPr =
          (po.relatedPrId
            ? prById.get(po.relatedPrId) || projectPrById.get(po.relatedPrId)
            : undefined) ||
          (po.relatedPrNumber
            ? prByNumber.get(po.relatedPrNumber) || projectPrByNumber.get(po.relatedPrNumber)
            : undefined) ||
          null;

        const poItemDetails: WmPoItemDetail[] = (po.items || []).map((it) => ({
          materialName: (it.materialName || "").trim() || wi.name,
          quantity: Number(it.volume || 0),
          unit: (it.unit || "").trim() || "Unit",
          receivedVolume: Number(it.receivedVolume || 0),
        }));

        const uniqueMaterialNames: string[] = [];
        const seenMatNames = new Set<string>();
        for (const d of poItemDetails) {
          const cleanName = d.materialName.trim();
          if (!cleanName) continue;
          const lower = cleanName.toLowerCase();
          if (!seenMatNames.has(lower)) {
            seenMatNames.add(lower);
            uniqueMaterialNames.push(cleanName);
          }
        }
        const itemName =
          uniqueMaterialNames.length > 0 ? uniqueMaterialNames.join(", ") : wi.name;

        const poQuantities = mergeQuantityEntries(
          poItemDetails
            .filter((it) => Number.isFinite(it.quantity) && it.quantity > 0)
            .map((it) => ({
              quantity: it.quantity,
              unit: it.unit,
            }))
        );
        const autoQuantities = poQuantities;
        const autoUnitDisplay = formatQuantityBreakdown(autoQuantities);

        let quantities: WmQuantityEntry[];
        let unitDisplay: string;
        let unitSource: WmQuantitySource;

        if (allowWorkItemManualUnit && unitCount !== null) {
          const resolvedUnit = unitLabel || "Unit";
          quantities = unitCount > 0 ? [{ quantity: unitCount, unit: resolvedUnit }] : [];
          unitDisplay = `${formatQuantityNumber(unitCount)} ${resolvedUnit}`;
          unitSource = "manual";
        } else if (autoQuantities.length > 0) {
          quantities = autoQuantities;
          unitDisplay = autoUnitDisplay;
          unitSource = "po";
        } else {
          quantities = [];
          unitDisplay = "-";
          unitSource = "none";
        }

        const prCreateDate = directPr
          ? normalizeDateKey(directPr.releaseDate || directPr.createdAt) || null
          : null;
        const prNumber = directPr?.prNumber || po.relatedPrNumber || null;
        const poSpkDate = normalizeDateKey(po.poDate || po.releaseDate) || null;
        const materialOnsitePercent = computeMaterialOnsitePercent([po]);

        const prPoDeadlineDate = directPr
          ? normalizeDateKey(directPr.poDeadlineDate) || null
          : null;
        const effectiveFallbackPoDeadline =
          prPoDeadlineDate || fallbackPoDeadlineDate;
        const poDeadlineDate =
          prPoDeadlineDate || manualItemPoDeadline || fallbackPoDeadlineDate;
        const poDeadlineSource: WmDeadlineSource = prPoDeadlineDate
          ? "pr"
          : manualItemPoDeadline
          ? "manual"
          : projectPoDeadline
          ? "project"
          : wbsTenderEndDate
          ? "wbs"
          : "none";

        const poMatDeadlineDate = normalizeDateKey(po.materialDeadlineDate) || null;
        const fallbackMaterialDeadlineDate =
          poMatDeadlineDate || wiEndDate || projectMatDeadline || null;
        const materialDeadlineDate =
          poMatDeadlineDate || manualItemMatDeadline || fallbackMaterialDeadlineDate;
        const materialDeadlineSource: WmDeadlineSource = poMatDeadlineDate
          ? "po"
          : manualItemMatDeadline
          ? "manual"
          : wiEndDate
          ? "work_item"
          : projectMatDeadline
          ? "project"
          : "none";

        const autoRiskStatus = computePoAutoRiskStatus(
          po,
          wi,
          p,
          materialOnsitePercent,
          materialDeadlineDate,
          todayIso
        );
        const riskStatus = isRiskManual ? wi.monthlyRiskStatus! : autoRiskStatus;

        const { remarks, autoRemarks, remarksSource } = resolveRemarksForPoIds(
          new Set([po.id])
        );

        pushRowToCategory({
          rowKey: `po:${po.id}`,
          rowKind: "po",
          workItemId: wi.id,
          workItemName: wi.name,
          itemName,
          poId: po.id,
          poNumber: po.poNumber,
          supplierName: po.supplierName || null,
          prId: directPr?.id || po.relatedPrId || null,
          prNumber,
          poItemDetails,
          siblingRowCount,
          projectId: p.id,
          projectCode: p.code,
          projectName: p.name,
          categoryName,
          locationName: p.locationName || "-",
          companyName: p.companyName || "-",
          rowNumber: 0,
          unitCount: allowWorkItemManualUnit ? unitCount : null,
          unitLabel: allowWorkItemManualUnit ? unitLabel : null,
          quantities,
          autoQuantities,
          unitDisplay,
          autoUnitDisplay,
          unitSource,
          afceReleaseDate,
          prCreateDate,
          prCount: prNumber ? 1 : 0,
          prNumbersSummary: prNumber || "",
          poSpkDate,
          poSpkCount: 1,
          poSpkDocsSummary: po.poNumber,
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
        });
      }

      // B. PR aktif yang belum memiliki PO tetap tampil sebagai baris pra-PO
      for (const pr of unconvertedPrs) {
        let quantities: WmQuantityEntry[] = [];
        let unitDisplay = "-";
        let unitSource: WmQuantitySource = "none";

        if (allowWorkItemManualUnit && unitCount !== null) {
          const resolvedUnit = unitLabel || "Unit";
          quantities = unitCount > 0 ? [{ quantity: unitCount, unit: resolvedUnit }] : [];
          unitDisplay = `${formatQuantityNumber(unitCount)} ${resolvedUnit}`;
          unitSource = "manual";
        }

        const prPoDeadlineDate = normalizeDateKey(pr.poDeadlineDate) || null;
        const effectiveFallbackPoDeadline =
          prPoDeadlineDate || fallbackPoDeadlineDate;
        const poDeadlineDate =
          prPoDeadlineDate || manualItemPoDeadline || fallbackPoDeadlineDate;
        const poDeadlineSource: WmDeadlineSource = prPoDeadlineDate
          ? "pr"
          : manualItemPoDeadline
          ? "manual"
          : projectPoDeadline
          ? "project"
          : wbsTenderEndDate
          ? "wbs"
          : "none";

        const fallbackMaterialDeadlineDate =
          wiEndDate || projectMatDeadline || null;
        const materialDeadlineDate =
          manualItemMatDeadline || fallbackMaterialDeadlineDate;
        const materialDeadlineSource: WmDeadlineSource = manualItemMatDeadline
          ? "manual"
          : wiEndDate
          ? "work_item"
          : projectMatDeadline
          ? "project"
          : "none";

        const autoRiskStatus = computeWorkItemAutoRiskStatus(
          wi,
          p,
          wiEndDate,
          todayIso
        );
        const riskStatus = isRiskManual ? wi.monthlyRiskStatus! : autoRiskStatus;
        const { remarks, autoRemarks, remarksSource } = resolveRemarksForPoIds(
          new Set()
        );

        pushRowToCategory({
          rowKey: `pr:${pr.id}`,
          rowKind: "pr",
          workItemId: wi.id,
          workItemName: wi.name,
          itemName: isFallbackUnassigned ? (pr.description || "").trim() || wi.name : wi.name,
          poId: null,
          poNumber: null,
          supplierName: null,
          prId: pr.id,
          prNumber: pr.prNumber,
          poItemDetails: [],
          siblingRowCount,
          projectId: p.id,
          projectCode: p.code,
          projectName: p.name,
          categoryName,
          locationName: p.locationName || "-",
          companyName: p.companyName || "-",
          rowNumber: 0,
          unitCount: allowWorkItemManualUnit ? unitCount : null,
          unitLabel: allowWorkItemManualUnit ? unitLabel : null,
          quantities,
          autoQuantities: [],
          unitDisplay,
          autoUnitDisplay: "-",
          unitSource,
          afceReleaseDate,
          prCreateDate: normalizeDateKey(pr.releaseDate || pr.createdAt) || null,
          prCount: 1,
          prNumbersSummary: pr.prNumber,
          poSpkDate: null,
          poSpkCount: 0,
          poSpkDocsSummary: "",
          materialOnsitePercent: null,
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
        });
      }

      // C. WorkItem pembelian tanpa PR maupun PO tetap tampil sebagai 1 baris WBS
      if (linkedPos.length === 0 && unconvertedPrs.length === 0) {
        const poSpkDate = pickEarliestDate(
          linkedSpks.map((spk) => spk.releasedAt || spk.startDate || spk.createdAt)
        );
        const poSpkDocsSummary = linkedSpks
          .map((spk) => spk.spkNumber)
          .filter(Boolean)
          .join(", ");

        const spkQuantities = mergeQuantityEntries(
          linkedSpks
            .filter((spk) => Number(spk.targetVolume || 0) > 0)
            .map((spk) => ({
              quantity: Number(spk.targetVolume),
              unit: (spk.unit || "").trim() || "Unit",
            }))
        );

        const autoQuantities = spkQuantities.length > 0 ? spkQuantities : [];
        const autoQuantitySource: WmQuantitySource =
          spkQuantities.length > 0 ? "spk" : "none";
        const autoUnitDisplay = formatQuantityBreakdown(autoQuantities);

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

        const poDeadlineDate = manualItemPoDeadline || fallbackPoDeadlineDate;
        const poDeadlineSource: WmDeadlineSource = manualItemPoDeadline
          ? "manual"
          : projectPoDeadline
          ? "project"
          : wbsTenderEndDate
          ? "wbs"
          : "none";

        const fallbackMaterialDeadlineDate =
          wiEndDate || projectMatDeadline || null;
        const materialDeadlineDate =
          manualItemMatDeadline || fallbackMaterialDeadlineDate;
        const materialDeadlineSource: WmDeadlineSource = manualItemMatDeadline
          ? "manual"
          : wiEndDate
          ? "work_item"
          : projectMatDeadline
          ? "project"
          : "none";

        const autoRiskStatus = computeWorkItemAutoRiskStatus(
          wi,
          p,
          wiEndDate,
          todayIso
        );
        const riskStatus = isRiskManual ? wi.monthlyRiskStatus! : autoRiskStatus;

        const linkedAllPoIds = new Set(
          projectAllPos
            .filter(
              (po) =>
                po.workItemId === wi.id || (purchaseItems.length === 1 && !po.workItemId)
            )
            .map((po) => po.id)
        );
        const { remarks, autoRemarks, remarksSource } =
          resolveRemarksForPoIds(linkedAllPoIds);

        pushRowToCategory({
          rowKey: `wi:${wi.id}`,
          rowKind: "work_item",
          workItemId: wi.id,
          workItemName: wi.name,
          itemName: wi.name,
          poId: null,
          poNumber: null,
          supplierName: null,
          prId: null,
          prNumber: null,
          poItemDetails: [],
          siblingRowCount: 1,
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
          prCreateDate: null,
          prCount: 0,
          prNumbersSummary: "",
          poSpkDate,
          poSpkCount: linkedSpks.length,
          poSpkDocsSummary,
          materialOnsitePercent: null,
          poDeadlineDate,
          poDeadlineSource,
          fallbackPoDeadlineDate,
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
        });
      }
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
        a.workItemName.localeCompare(b.workItemName, "id") ||
        (a.poNumber || a.prNumber || "").localeCompare(
          b.poNumber || b.prNumber || "",
          "id"
        ) ||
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
  } else if (filters.companyNames.length === 1) {
    scopeLabel = filters.companyNames[0];
  } else if (filters.companyNames.length > 1) {
    scopeLabel =
      filters.companyNames.length <= 2
        ? filters.companyNames.join(" dan ")
        : `Multi-PT (${filters.companyNames.length} Perusahaan)`;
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
