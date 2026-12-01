import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  INITIAL_APPROVAL_MATRIX,
  INITIAL_BLOCKS,
  INITIAL_COMPANIES,
  INITIAL_LOCATIONS,
  INITIAL_PROJECT_CATEGORIES,
  INITIAL_REGIONS,
  INITIAL_SUPPLIERS,
} from "@/lib/mock-data/master-data";
import { APPROVAL_LEVEL_LABELS, type ApprovalLevel } from "@/types";
import {
  deleteAllTransactionTablesTx,
  syncStandardMasterData,
} from "@/server/admin-maintenance";

export interface DemoSeedSummary {
  projects: number;
  workItems: number;
  boqItems: number;
  revisions: number;
  afces: number;
  prs: number;
  vendorEvaluations: number;
  pos: number;
  grs: number;
  goodsHandovers: number;
  uspks: number;
  technicalEvaluations: number;
  spks: number;
  serviceHandovers: number;
  progressLogs: number;
  comments: number;
  notifications: number;
}

interface DemoProjectSeed {
  id: string;
  projectCode: string;
  name: string;
  description: string;
  picEmail: string;
  status: "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
  projectType: "Physical Work" | "Material Purchase" | "Combined";
  procurementType: "Tender" | "Swakelola" | "Purchase";
  regionCode: string;
  companyCode: string;
  locationCode: string;
  locationCodes: string[];
  blockCode: string;
  blockCodes: string[];
  categoryCode: string;
  baselineStartDate: Date;
  baselineEndDate: Date;
  targetEndDate: Date;
  actualStartDate: Date | null;
  actualEndDate: Date | null;
  durationDays: number;
  scheduleVarianceDays: number;
  progressPercent: number;
  ewsStatus: "Normal" | "Warning" | "Critical";
  unitCount: number | null;
  poDeadlineDate: Date | null;
  materialDeadlineDate: Date | null;
  monthlyRiskStatus: "Done" | "On Track" | "WIP" | "Delay" | "Postpone";
  reportNotes: string;
}

interface DemoWorkItemSeed {
  id: string;
  projectId: string;
  name: string;
  type: "Physical" | "Material";
  weight: number;
  startDate: Date;
  endDate: Date;
  procurementType: "Tender" | "Swakelola" | "Purchase";
  progressMode: "Daily" | "Weekly";
  progress: number;
  status: "PLANNED" | "IN_PROGRESS" | "COMPLETED";
  phase: "Tender" | "Physical Execution" | "Supporting Materials";
  notes: string;
  unitCount: number | null;
  unitLabel: string | null;
  poDeadlineDate: Date | null;
  materialDeadlineDate: Date | null;
  monthlyRiskStatus: "Done" | "On Track" | "WIP" | "Delay" | "Postpone";
  reportNotes: string;
}

interface DemoBoqItemSeed {
  id: string;
  projectId: string;
  itemCode: string;
  name: string;
  volume: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  weight: number;
  status: "Draft" | "Approved" | "In Progress" | "Completed";
}

interface DemoScheduleRevisionSeed {
  id: string;
  projectId: string;
  revisionNumber: number;
  previousEndDate: Date;
  newEndDate: Date;
  extendedWeeks: number;
  reason: string;
  revisedAt: Date;
  approvalDate: Date | null;
  approvedBy: string | null;
  revisedBy: string;
  approvalStatus: "Approved" | "Pending Approval";
  attachmentName: string | null;
}

interface DemoAfceSeed {
  id: string;
  projectId: string;
  afceNumber: string;
  amount: number;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "NEED_REVISION";
  sapDocNumber: string | null;
  sapReference: string | null;
  currentLevel: number;
  requiredLevels: number;
  currentApproverRole: string;
  submittedAt: Date | null;
  approvedAt: Date | null;
  createdByEmail: string;
}

interface DemoAfceLevelSeed {
  id: string;
  afceId: string;
  level: number;
  code: string;
  label: string;
  isRequired: boolean;
  status: "Approved" | "Pending" | "Waiting";
  approverName: string | null;
  approverJabatan: string | null;
  decidedAt: Date | null;
  note: string | null;
  sapDocNumber: string | null;
}

interface DemoAfceRecordSeed {
  id: string;
  afceId: string;
  matrixLevelId: string | null;
  approverName: string;
  approverRole: string;
  approverJabatan: string | null;
  action: "Submit" | "Approve";
  timestamp: Date;
  approvalDate: Date | null;
  note: string;
  previousStatus: string;
  newStatus: string;
  sapDocNumber: string | null;
  recordedByEmail: string;
}

interface DemoPrSeed {
  id: string;
  afceId: string;
  projectId: string;
  workItemId: string;
  prNumber: string;
  sapPrNumber: string;
  prType: string;
  description: string;
  status: "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED";
  releaseDate: Date | null;
  poDeadlineDate: Date | null;
  createdByEmail: string;
}

interface DemoVendorEvalSeed {
  id: string;
  prId: string;
  projectId: string;
  supplierCode: string;
  evaluatorEmail: string;
  evaluatorName: string;
  evaluatorJabatan: string;
  evaluationDate: Date;
  result: "RECOMMENDED" | "NOT_RECOMMENDED";
  score: number;
  notes: string;
}

interface DemoPoSeed {
  id: string;
  prId: string;
  projectId: string;
  workItemId: string;
  poNumber: string;
  supplierCode: string;
  poDate: Date;
  releaseDate: Date | null;
  materialDeadlineDate: Date | null;
  poValue: number;
  status: "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED";
  receiptProgressPercent: number;
  createdByEmail: string;
}

interface DemoPoItemSeed {
  id: string;
  poId: string;
  materialName: string;
  sapMaterialCode: string;
  volume: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  receivedVolume: number;
  remainingVolume: number;
  status: "Ordered" | "Partially Received" | "Received";
}

interface DemoGrSeed {
  id: string;
  grNumber: string;
  poId: string;
  itemId: string;
  materialName: string;
  receiptDate: Date;
  receivedVolume: number;
  unit: string;
  notes: string;
  recordedByEmail: string;
  recordedByName: string;
}

interface DemoGoodsHandoverSeed {
  id: string;
  handoverNumber: string;
  poId: string;
  projectId: string;
  supplierCode: string;
  handoverDate: Date;
  receiverName: string;
  receiverJabatan: string;
  giverName: string;
  giverCompany: string;
  notes: string;
  status: "PENDING" | "COMPLETED";
  attachmentName: string | null;
  createdByEmail: string;
}

interface DemoUspkSeed {
  id: string;
  afceId: string;
  projectId: string;
  workItemId: string;
  uspkNumber: string;
  supplierCode: string;
  scope: string;
  targetVolume: number;
  unit: string;
  value: number;
  startDate: Date;
  endDate: Date;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
  submittedAt: Date | null;
  decidedAt: Date | null;
  createdByEmail: string;
  createdBy: string;
}

interface DemoTechEvalSeed {
  id: string;
  uspkId: string;
  projectId: string;
  evaluatorEmail: string;
  evaluatorName: string;
  evaluatorJabatan: string;
  evaluationDate: Date;
  result: "RECOMMENDED" | "NOT_RECOMMENDED";
  score: number;
  rekomendasi: string;
  notes: string;
}

interface DemoSpkSeed {
  id: string;
  uspkId: string;
  projectId: string;
  workItemId: string;
  spkNumber: string;
  supplierCode: string;
  targetVolume: number;
  unit: string;
  value: number;
  startDate: Date;
  endDate: Date;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  releasedAt: Date | null;
  notes: string;
  createdByEmail: string;
  createdBy: string;
}

interface DemoServiceHandoverSeed {
  id: string;
  handoverNumber: string;
  spkId: string;
  projectId: string;
  handoverType: "PHO" | "FHO";
  handoverDate: Date;
  retentionEndDate: Date | null;
  receiverName: string;
  receiverJabatan: string;
  giverName: string;
  giverCompany: string;
  status: "PENDING" | "COMPLETED";
  notes: string;
  attachmentName: string | null;
  createdByEmail: string;
}

interface DemoProgressLogSeed {
  id: string;
  projectId: string;
  workItemId: string;
  spkId: string | null;
  periodType: "DAILY" | "WEEKLY";
  logDate: Date;
  activity: string | null;
  period: string | null;
  startDate: Date | null;
  endDate: Date | null;
  plannedVolume: number | null;
  actualVolume: number | null;
  targetVolume: number | null;
  remainingVolume: number | null;
  cumulativeVolume: number | null;
  unit: string | null;
  progressPercent: number;
  plannedProgress: number | null;
  actualProgress: number | null;
  variance: number | null;
  achievement: number | null;
  manpower: number | null;
  weather: string | null;
  notes: string;
  createdByEmail: string;
}

interface DemoCommentSeed {
  id: string;
  projectId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  content: string;
  createdAt: Date;
}

interface DemoNotificationSeed {
  id: string;
  userEmail: string;
  type: "LATE_PROJECT" | "PENDING_APPROVAL" | "DEADLINE_REMINDER" | "NEW_TASK";
  title: string;
  message: string;
  isRead: boolean;
  linkUrl: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  priority: "critical" | "warning" | "normal" | "info";
  createdAt: Date;
}

export interface DemoSeedPayload {
  year: number;
  today: Date;
  projects: DemoProjectSeed[];
  workItems: DemoWorkItemSeed[];
  boqItems: DemoBoqItemSeed[];
  revisions: DemoScheduleRevisionSeed[];
  afces: DemoAfceSeed[];
  afceLevels: DemoAfceLevelSeed[];
  afceRecords: DemoAfceRecordSeed[];
  prs: DemoPrSeed[];
  vendorEvaluations: DemoVendorEvalSeed[];
  pos: DemoPoSeed[];
  poItems: DemoPoItemSeed[];
  grs: DemoGrSeed[];
  goodsHandovers: DemoGoodsHandoverSeed[];
  uspks: DemoUspkSeed[];
  technicalEvaluations: DemoTechEvalSeed[];
  spks: DemoSpkSeed[];
  serviceHandovers: DemoServiceHandoverSeed[];
  progressLogs: DemoProgressLogSeed[];
  comments: DemoCommentSeed[];
  notifications: DemoNotificationSeed[];
}

function toLocalMidnight(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(base: Date, offsetDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
}

const APPROVER_PROFILES: Record<string, { name: string; jabatan: string; role: string }> = {
  WM: { name: "Budi Santoso, S.T.", jabatan: "Water Management", role: "PIC" },
  EM: { name: "Ir. Ahmad Dahlan", jabatan: "Estate Manager", role: "PIC" },
  GEM: { name: "Ir. H. Syamsul Bahri, M.M.", jabatan: "General Estate Manager", role: "APPROVER" },
  RH: { name: "Dr. Raden Haryo, M.M.", jabatan: "Regional Head", role: "APPROVER" },
  PH: { name: "Dr. Raden Haryo, M.M.", jabatan: "Plantation Head", role: "APPROVER" },
};

function getTierLevelsForAmount(amount: number): ApprovalLevel[] {
  const matched =
    INITIAL_APPROVAL_MATRIX.find((t) => t.active && amount >= t.minValue && amount <= t.maxValue) ??
    INITIAL_APPROVAL_MATRIX[0];
  return (matched?.levels.filter(Boolean) as ApprovalLevel[]) || ["WM"];
}

function buildApprovedAfceDetails(params: {
  afceId: string;
  amount: number;
  sapDocNumber: string;
  submittedAt: Date;
  submitterName: string;
  submitterEmail: string;
}): {
  levels: DemoAfceLevelSeed[];
  records: DemoAfceRecordSeed[];
  approvedAt: Date;
  currentApproverRole: string;
  requiredLevels: number;
} {
  const codes = getTierLevelsForAmount(params.amount);
  const levels: DemoAfceLevelSeed[] = [];
  const records: DemoAfceRecordSeed[] = [];

  records.push({
    id: randomUUID(),
    afceId: params.afceId,
    matrixLevelId: null,
    approverName: params.submitterName,
    approverRole: "PIC",
    approverJabatan: "Manager Estate",
    action: "Submit",
    timestamp: params.submittedAt,
    approvalDate: params.submittedAt,
    note: "Pengajuan dokumen AFCE beserta rincian BOQ sesuai paket pekerjaan kebun.",
    previousStatus: "DRAFT",
    newStatus: "PENDING_APPROVAL",
    sapDocNumber: params.sapDocNumber,
    recordedByEmail: params.submitterEmail,
  });

  let lastDecidedAt = params.submittedAt;
  codes.forEach((code, idx) => {
    const levelNumber = idx + 1;
    const label = APPROVAL_LEVEL_LABELS[code] || code;
    const profile = APPROVER_PROFILES[code] || APPROVER_PROFILES.RH;
    const decidedAt = addDays(params.submittedAt, levelNumber);
    lastDecidedAt = decidedAt;
    const levelId = randomUUID();
    const isFinal = levelNumber === codes.length;

    levels.push({
      id: levelId,
      afceId: params.afceId,
      level: levelNumber,
      code,
      label,
      isRequired: true,
      status: "Approved",
      approverName: profile.name,
      approverJabatan: label,
      decidedAt,
      note: `Pencatatan persetujuan SAP level ${levelNumber} (${label}) telah terverifikasi.`,
      sapDocNumber: params.sapDocNumber,
    });

    records.push({
      id: randomUUID(),
      afceId: params.afceId,
      matrixLevelId: levelId,
      approverName: profile.name,
      approverRole: profile.role,
      approverJabatan: label,
      action: "Approve",
      timestamp: decidedAt,
      approvalDate: decidedAt,
      note: isFinal
        ? `Persetujuan akhir Direksi SAP tercatat untuk dokumen ${params.sapDocNumber}.`
        : `Disetujui sesuai catatan otorisasi SAP pada level ${levelNumber} (${label}).`,
      previousStatus: "PENDING_APPROVAL",
      newStatus: isFinal ? "APPROVED" : "PENDING_APPROVAL",
      sapDocNumber: params.sapDocNumber,
      recordedByEmail: "raden.haryo@perkebunan.co.id",
    });
  });

  const lastCode = codes[codes.length - 1];
  const lastLabel = APPROVAL_LEVEL_LABELS[lastCode] || lastCode;

  return {
    levels,
    records,
    approvedAt: lastDecidedAt,
    currentApproverRole: lastLabel,
    requiredLevels: codes.length,
  };
}

/**
 * Menghasilkan payload deterministik 8 proyek demo perkebunan sawit dengan tanggal dinamis
 * relatif terhadap `baseDate` agar EWS, pengingat tenggat, dan Gantt selalu relevan saat demo.
 */
export function buildDemoSeedPayload(baseDate: Date = new Date()): DemoSeedPayload {
  const today = toLocalMidnight(baseDate);
  const year = today.getFullYear();

  const projects: DemoProjectSeed[] = [];
  const workItems: DemoWorkItemSeed[] = [];
  const boqItems: DemoBoqItemSeed[] = [];
  const revisions: DemoScheduleRevisionSeed[] = [];
  const afces: DemoAfceSeed[] = [];
  const afceLevels: DemoAfceLevelSeed[] = [];
  const afceRecords: DemoAfceRecordSeed[] = [];
  const prs: DemoPrSeed[] = [];
  const vendorEvaluations: DemoVendorEvalSeed[] = [];
  const pos: DemoPoSeed[] = [];
  const poItems: DemoPoItemSeed[] = [];
  const grs: DemoGrSeed[] = [];
  const goodsHandovers: DemoGoodsHandoverSeed[] = [];
  const uspks: DemoUspkSeed[] = [];
  const technicalEvaluations: DemoTechEvalSeed[] = [];
  const spks: DemoSpkSeed[] = [];
  const serviceHandovers: DemoServiceHandoverSeed[] = [];
  const progressLogs: DemoProgressLogSeed[] = [];
  const comments: DemoCommentSeed[] = [];
  const notifications: DemoNotificationSeed[] = [];

  const pushApprovedAfce = (params: {
    projectId: string;
    afceNumber: string;
    amount: number;
    sapDocNumber: string;
    submittedAt: Date;
    submitterName: string;
    submitterEmail: string;
  }): string => {
    const afceId = randomUUID();
    const built = buildApprovedAfceDetails({
      afceId,
      amount: params.amount,
      sapDocNumber: params.sapDocNumber,
      submittedAt: params.submittedAt,
      submitterName: params.submitterName,
      submitterEmail: params.submitterEmail,
    });
    afces.push({
      id: afceId,
      projectId: params.projectId,
      afceNumber: params.afceNumber,
      amount: params.amount,
      status: "APPROVED",
      sapDocNumber: params.sapDocNumber,
      sapReference: `SAP-REF-${params.afceNumber}`,
      currentLevel: built.requiredLevels,
      requiredLevels: built.requiredLevels,
      currentApproverRole: built.currentApproverRole,
      submittedAt: params.submittedAt,
      approvedAt: built.approvedAt,
      createdByEmail: params.submitterEmail,
    });
    afceLevels.push(...built.levels);
    afceRecords.push(...built.records);
    return afceId;
  };

  // =========================================================================
  // PROYEK 1: COMPLETED | EWS Normal | Combined | Kebun Sei Silau (Sumut)
  // =========================================================================
  const p1Id = randomUUID();
  const p1Code = `PRJ-${year}-001`;
  const p1Name = "Pembangunan Pintu Air Baja & Tanggul Utama Blok C-12";
  projects.push({
    id: p1Id,
    projectCode: p1Code,
    name: p1Name,
    description:
      "Pengadaan pintu air baja 1.5m x 1.5m beserta konstruksi pondasi beton dan perkuatan tanggul pengendali banjir pasang di Blok C-12 Afdeling III Kebun Sei Silau.",
    picEmail: "budi.santoso@perkebunan.co.id",
    status: "COMPLETED",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-01",
    companyCode: "PTPN4",
    locationCode: "KBN-SIL",
    locationCodes: ["KBN-SIL"],
    blockCode: "BLK-SIL-C12",
    blockCodes: ["BLK-SIL-C12"],
    categoryCode: "CAT-BA",
    baselineStartDate: addDays(today, -95),
    baselineEndDate: addDays(today, -10),
    targetEndDate: addDays(today, -10),
    actualStartDate: addDays(today, -94),
    actualEndDate: addDays(today, -12),
    durationDays: 85,
    scheduleVarianceDays: 0,
    progressPercent: 100,
    ewsStatus: "Normal",
    unitCount: 2,
    poDeadlineDate: addDays(today, -75),
    materialDeadlineDate: addDays(today, -50),
    monthlyRiskStatus: "Done",
    reportNotes: "Seluruh pekerjaan sipil dan instalasi mekanikal selesai 2 hari lebih cepat dari baseline; BAST Barang, PHO, dan FHO telah tuntas.",
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p1Id,
      itemCode: "BOQ-01",
      name: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      volume: 2,
      unit: "Unit",
      unitPrice: 28_500_000,
      totalPrice: 57_000_000,
      weight: 8.32,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      itemCode: "BOQ-02",
      name: "Gearbox Ulir Pengangkat Pintu Air 5 Ton",
      volume: 2,
      unit: "Unit",
      unitPrice: 14_200_000,
      totalPrice: 28_400_000,
      weight: 4.15,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      itemCode: "BOQ-03",
      name: "Pekerjaan Pondasi Beton & Pemasangan Pintu Air",
      volume: 2,
      unit: "Unit",
      unitPrice: 185_000_000,
      totalPrice: 370_000_000,
      weight: 54.01,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      itemCode: "BOQ-04",
      name: "Perkuatan Tanggul Utama & Rip-Rap Batu",
      volume: 400,
      unit: "M3",
      unitPrice: 574_000,
      totalPrice: 229_600_000,
      weight: 33.52,
      status: "Completed",
    }
  );

  const p1AfceId = pushApprovedAfce({
    projectId: p1Id,
    afceNumber: `AFCE-${year}-001`,
    amount: 685_000_000,
    sapDocNumber: `SAP-AFCE-${year}001`,
    submittedAt: addDays(today, -102),
    submitterName: "Budi Santoso, S.T.",
    submitterEmail: "budi.santoso@perkebunan.co.id",
  });

  const p1WiMat = randomUUID();
  const p1WiPhys = randomUUID();
  workItems.push(
    {
      id: p1WiMat,
      projectId: p1Id,
      name: "Pengadaan Pintu Air Baja & Gearbox Ulir",
      type: "Material",
      weight: 40,
      startDate: addDays(today, -90),
      endDate: addDays(today, -50),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 100,
      status: "COMPLETED",
      phase: "Supporting Materials",
      notes: "Material pintu air dan gearbox diterima lengkap 100% di gudang Kebun Sei Silau.",
      unitCount: 2,
      unitLabel: "Unit",
      poDeadlineDate: addDays(today, -75),
      materialDeadlineDate: addDays(today, -50),
      monthlyRiskStatus: "Done",
      reportNotes: "BAST Barang terbit sesuai jadwal.",
    },
    {
      id: p1WiPhys,
      projectId: p1Id,
      name: "Pondasi Beton, Instalasi Pintu Air & Perkuatan Tanggul",
      type: "Physical",
      weight: 60,
      startDate: addDays(today, -65),
      endDate: addDays(today, -12),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 100,
      status: "COMPLETED",
      phase: "Physical Execution",
      notes: "Uji fungsi bukaan pintu air dan pemadatan tanggul lulus inspeksi Water Management.",
      unitCount: 2,
      unitLabel: "Unit",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "Done",
      reportNotes: "PHO dan FHO telah diselesaikan.",
    }
  );

  const p1PrId = randomUUID();
  prs.push({
    id: p1PrId,
    afceId: p1AfceId,
    projectId: p1Id,
    workItemId: p1WiMat,
    prNumber: `PR-${year}-001`,
    sapPrNumber: `41000${year}01`,
    prType: "Material",
    description: "Pengadaan 2 unit Pintu Air Plat Baja 1.5m x 1.5m dan 2 unit Gearbox Ulir 5 Ton.",
    status: "CLOSED",
    releaseDate: addDays(today, -88),
    poDeadlineDate: addDays(today, -75),
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  vendorEvaluations.push({
    id: randomUUID(),
    prId: p1PrId,
    projectId: p1Id,
    supplierCode: "VND-0028",
    evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
    evaluatorName: "Siti Rahmawati, S.E.",
    evaluatorJabatan: "Procurement Officer",
    evaluationDate: addDays(today, -84),
    result: "RECOMMENDED",
    score: 92,
    notes: "Spesifikasi plat baja tahan korosi dan garansi gearbox sesuai standar Water Management.",
  });

  const p1PoId = randomUUID();
  const p1PoItem1 = randomUUID();
  const p1PoItem2 = randomUUID();
  pos.push({
    id: p1PoId,
    prId: p1PrId,
    projectId: p1Id,
    workItemId: p1WiMat,
    poNumber: `PO-${year}-001`,
    supplierCode: "VND-0028",
    poDate: addDays(today, -80),
    releaseDate: addDays(today, -79),
    materialDeadlineDate: addDays(today, -50),
    poValue: 85_400_000,
    status: "CLOSED",
    receiptProgressPercent: 100,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  poItems.push(
    {
      id: p1PoItem1,
      poId: p1PoId,
      materialName: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      sapMaterialCode: "10023406",
      volume: 2,
      unit: "Unit",
      unitPrice: 28_500_000,
      totalPrice: 57_000_000,
      receivedVolume: 2,
      remainingVolume: 0,
      status: "Received",
    },
    {
      id: p1PoItem2,
      poId: p1PoId,
      materialName: "Gearbox Ulir Pengangkat Pintu Air 5 Ton",
      sapMaterialCode: "10023407",
      volume: 2,
      unit: "Unit",
      unitPrice: 14_200_000,
      totalPrice: 28_400_000,
      receivedVolume: 2,
      remainingVolume: 0,
      status: "Received",
    }
  );
  grs.push(
    {
      id: randomUUID(),
      grNumber: `GR-${year}-001`,
      poId: p1PoId,
      itemId: p1PoItem1,
      materialName: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      receiptDate: addDays(today, -55),
      receivedVolume: 2,
      unit: "Unit",
      notes: "Pintu air tiba lengkap dengan seal karet dan coating epoxy di Gudang Sei Silau.",
      recordedByEmail: "budi.santoso@perkebunan.co.id",
      recordedByName: "Budi Santoso, S.T.",
    },
    {
      id: randomUUID(),
      grNumber: `GR-${year}-002`,
      poId: p1PoId,
      itemId: p1PoItem2,
      materialName: "Gearbox Ulir Pengangkat Pintu Air 5 Ton",
      receiptDate: addDays(today, -54),
      receivedVolume: 2,
      unit: "Unit",
      notes: "Gearbox dan as ulir diperiksa kelengkapan baut angkur, kondisi baik.",
      recordedByEmail: "budi.santoso@perkebunan.co.id",
      recordedByName: "Budi Santoso, S.T.",
    }
  );
  goodsHandovers.push({
    id: randomUUID(),
    handoverNumber: `BAST-${year}-001`,
    poId: p1PoId,
    projectId: p1Id,
    supplierCode: "VND-0028",
    handoverDate: addDays(today, -53),
    receiverName: "Budi Santoso, S.T.",
    receiverJabatan: "Manager Estate",
    giverName: "Faisal Tanjung",
    giverCompany: "PT Nusantara Steel & Pipe",
    notes: "Serah terima penuh 2 unit pintu air dan 2 unit gearbox dalam kondisi siap pasang.",
    status: "COMPLETED",
    attachmentName: `BAST_${year}_001_PintuAir.pdf`,
    createdByEmail: "budi.santoso@perkebunan.co.id",
  });

  const p1UspkId = randomUUID();
  const p1SpkId = randomUUID();
  uspks.push({
    id: p1UspkId,
    afceId: p1AfceId,
    projectId: p1Id,
    workItemId: p1WiPhys,
    uspkNumber: `USPK-${year}-001`,
    supplierCode: "VND-0012",
    scope: "Pekerjaan konstruksi pondasi beton bertulang, instalasi 2 unit pintu air baja, serta perkuatan tanggul utama sepanjang 200 meter.",
    targetVolume: 2,
    unit: "Unit",
    value: 599_600_000,
    startDate: addDays(today, -65),
    endDate: addDays(today, -12),
    status: "APPROVED",
    submittedAt: addDays(today, -74),
    decidedAt: addDays(today, -68),
    createdByEmail: "budi.santoso@perkebunan.co.id",
    createdBy: "Budi Santoso, S.T.",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p1UspkId,
    projectId: p1Id,
    evaluatorEmail: "dedi.setiawan@perkebunan.co.id",
    evaluatorName: "Dedi Setiawan, S.T.",
    evaluatorJabatan: "Estate Engineer",
    evaluationDate: addDays(today, -70),
    result: "RECOMMENDED",
    score: 90,
    rekomendasi: "Direkomendasikan sebagai pelaksana konstruksi tata air.",
    notes: "Kontraktor berpengalaman pada proyek bangunan air dan memiliki pompa dewatering memadai.",
  });
  spks.push({
    id: p1SpkId,
    uspkId: p1UspkId,
    projectId: p1Id,
    workItemId: p1WiPhys,
    spkNumber: `SPK-${year}-001`,
    supplierCode: "VND-0012",
    targetVolume: 2,
    unit: "Unit",
    value: 599_600_000,
    startDate: addDays(today, -65),
    endDate: addDays(today, -12),
    status: "CLOSED",
    releasedAt: addDays(today, -67),
    notes: "Pelaksanaan tuntas sesuai gambar rencana dan spesifikasi teknis.",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  serviceHandovers.push(
    {
      id: randomUUID(),
      handoverNumber: `PHO-${year}-001`,
      spkId: p1SpkId,
      projectId: p1Id,
      handoverType: "PHO",
      handoverDate: addDays(today, -15),
      retentionEndDate: addDays(today, -12),
      receiverName: "Budi Santoso, S.T.",
      receiverJabatan: "Manager Estate",
      giverName: "Ir. Hendra Wijaya",
      giverCompany: "PT Wira Rekayasa Konstruksi",
      status: "COMPLETED",
      notes: "Serah terima pertama (PHO) setelah uji operasi pintu air saat pasang naik.",
      attachmentName: `PHO_${year}_001_SeiSilau.pdf`,
      createdByEmail: "budi.santoso@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      handoverNumber: `FHO-${year}-001`,
      spkId: p1SpkId,
      projectId: p1Id,
      handoverType: "FHO",
      handoverDate: addDays(today, -12),
      retentionEndDate: null,
      receiverName: "Ir. Ahmad Dahlan",
      receiverJabatan: "Manager Area",
      giverName: "Ir. Hendra Wijaya",
      giverCompany: "PT Wira Rekayasa Konstruksi",
      status: "COMPLETED",
      notes: "Serah terima akhir (FHO) tanpa temuan cacat mutu.",
      attachmentName: `FHO_${year}_001_SeiSilau.pdf`,
      createdByEmail: "budi.santoso@perkebunan.co.id",
    }
  );
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p1Id,
      workItemId: p1WiPhys,
      spkId: p1SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -30),
      activity: "Pemasangan daun pintu air #1 dan uji kerapatan seal karet.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 1,
      actualVolume: 1,
      targetVolume: 2,
      remainingVolume: 1,
      cumulativeVolume: 1,
      unit: "Unit",
      progressPercent: 50,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 14,
      weather: "Cerah",
      notes: "Pemasangan unit pertama berjalan lancar pada kondisi muka air surut.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      workItemId: p1WiPhys,
      spkId: p1SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -14),
      activity: "Penyelesaian instalasi pintu air #2 dan finishing perkuatan tanggul rip-rap.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 1,
      actualVolume: 1,
      targetVolume: 2,
      remainingVolume: 0,
      cumulativeVolume: 2,
      unit: "Unit",
      progressPercent: 100,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 16,
      weather: "Cerah",
      notes: "Seluruh item pekerjaan fisik mencapai 100% dan siap PHO.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      workItemId: p1WiPhys,
      spkId: p1SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -28),
      activity: "Evaluasi progres mingguan tahap struktur beton dan pintu air.",
      period: "Minggu ke-6",
      startDate: addDays(today, -35),
      endDate: addDays(today, -28),
      plannedVolume: 1,
      actualVolume: 1.2,
      targetVolume: 2,
      remainingVolume: 0.8,
      cumulativeVolume: 1.2,
      unit: "Unit",
      progressPercent: 60,
      plannedProgress: 55,
      actualProgress: 60,
      variance: 5,
      achievement: 109,
      manpower: 14,
      weather: "Cerah",
      notes: "Progres lebih cepat 5% dari kurva-S rencana.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      workItemId: p1WiPhys,
      spkId: p1SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -12),
      activity: "Penutupan progres mingguan dan verifikasi kelengkapan dokumen serah terima.",
      period: "Minggu ke-8",
      startDate: addDays(today, -19),
      endDate: addDays(today, -12),
      plannedVolume: 0.8,
      actualVolume: 0.8,
      targetVolume: 2,
      remainingVolume: 0,
      cumulativeVolume: 2,
      unit: "Unit",
      progressPercent: 100,
      plannedProgress: 100,
      actualProgress: 100,
      variance: 0,
      achievement: 100,
      manpower: 16,
      weather: "Cerah",
      notes: "Pekerjaan selesai 100% dan berita acara FHO telah ditandatangani.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    }
  );
  comments.push(
    {
      id: randomUUID(),
      projectId: p1Id,
      userEmail: "budi.santoso@perkebunan.co.id",
      userName: "Budi Santoso, S.T.",
      userRole: "Manager Estate",
      content: "Uji coba buka-tutup kedua daun pintu air saat air pasang sore ini berlangsung rapat tanpa rembesan.",
      createdAt: addDays(today, -15),
    },
    {
      id: randomUUID(),
      projectId: p1Id,
      userEmail: "ahmad.dahlan@perkebunan.co.id",
      userName: "Ir. Ahmad Dahlan",
      userRole: "Manager Area",
      content: "Dokumen FHO sudah ditandatangani dan diarsipkan. Proyek dinyatakan selesai 100%.",
      createdAt: addDays(today, -12),
    }
  );

  // =========================================================================
  // PROYEK 2: COMPLETED | EWS Normal | Material Purchase | Kebun Lubuk Dalam (Riau)
  // =========================================================================
  const p2Id = randomUUID();
  const p2Code = `PRJ-${year}-002`;
  const p2Name = "Pengadaan Pipa Corrugated HDPE & Box Culvert Drainase Afdeling I";
  projects.push({
    id: p2Id,
    projectCode: p2Code,
    name: p2Name,
    description:
      "Pengadaan material precast box culvert 2.0m x 2.0m dan pipa corrugated HDPE diameter 600mm untuk penggantian gorong-gorong rusak di Afdeling I Kebun Lubuk Dalam.",
    picEmail: "siti.rahmawati@perkebunan.co.id",
    status: "COMPLETED",
    projectType: "Material Purchase",
    procurementType: "Purchase",
    regionCode: "REG-02",
    companyCode: "PTPN4",
    locationCode: "KBN-LBD",
    locationCodes: ["KBN-LBD"],
    blockCode: "BLK-LBD-01",
    blockCodes: ["BLK-LBD-01"],
    categoryCode: "CAT-JMB",
    baselineStartDate: addDays(today, -70),
    baselineEndDate: addDays(today, -7),
    targetEndDate: addDays(today, -7),
    actualStartDate: addDays(today, -69),
    actualEndDate: addDays(today, -8),
    durationDays: 63,
    scheduleVarianceDays: 0,
    progressPercent: 100,
    ewsStatus: "Normal",
    unitCount: 60,
    poDeadlineDate: addDays(today, -50),
    materialDeadlineDate: addDays(today, -14),
    monthlyRiskStatus: "Done",
    reportNotes: "1 PR dipecah ke 2 PO rekanan berbeda dan seluruh material sudah BAST penuh di gudang kebun.",
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p2Id,
      itemCode: "BOQ-01",
      name: "Box Culvert Precast 2.0m x 2.0m Heavy Duty",
      volume: 20,
      unit: "Unit (1.2m)",
      unitPrice: 8_750_000,
      totalPrice: 175_000_000,
      weight: 53.19,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p2Id,
      itemCode: "BOQ-02",
      name: "Pipa Corrugated HDPE Dia. 600mm",
      volume: 40,
      unit: "Batang (6m)",
      unitPrice: 3_850_000,
      totalPrice: 154_000_000,
      weight: 46.81,
      status: "Completed",
    }
  );

  const p2AfceId = pushApprovedAfce({
    projectId: p2Id,
    afceNumber: `AFCE-${year}-002`,
    amount: 329_000_000,
    sapDocNumber: `SAP-AFCE-${year}002`,
    submittedAt: addDays(today, -75),
    submitterName: "Siti Rahmawati, S.E.",
    submitterEmail: "siti.rahmawati@perkebunan.co.id",
  });

  const p2Wi1 = randomUUID();
  const p2Wi2 = randomUUID();
  workItems.push(
    {
      id: p2Wi1,
      projectId: p2Id,
      name: "Pengadaan Box Culvert Precast 2.0m x 2.0m",
      type: "Material",
      weight: 55,
      startDate: addDays(today, -68),
      endDate: addDays(today, -15),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 100,
      status: "COMPLETED",
      phase: "Supporting Materials",
      notes: "20 unit box culvert tiba bertahap dan lolos uji visual kuat tekan.",
      unitCount: 20,
      unitLabel: "Unit",
      poDeadlineDate: addDays(today, -50),
      materialDeadlineDate: addDays(today, -15),
      monthlyRiskStatus: "Done",
      reportNotes: "BAST terbit dan diserahterimakan ke Estate.",
    },
    {
      id: p2Wi2,
      projectId: p2Id,
      name: "Pengadaan Pipa Corrugated HDPE Dia. 600mm",
      type: "Material",
      weight: 45,
      startDate: addDays(today, -65),
      endDate: addDays(today, -8),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 100,
      status: "COMPLETED",
      phase: "Supporting Materials",
      notes: "40 batang pipa HDPE beserta coupler penyambung diterima penuh.",
      unitCount: 40,
      unitLabel: "Batang",
      poDeadlineDate: addDays(today, -50),
      materialDeadlineDate: addDays(today, -14),
      monthlyRiskStatus: "Done",
      reportNotes: "Penerimaan tuntas 100%.",
    }
  );

  const p2PrId = randomUUID();
  prs.push({
    id: p2PrId,
    afceId: p2AfceId,
    projectId: p2Id,
    workItemId: p2Wi1,
    prNumber: `PR-${year}-002`,
    sapPrNumber: `41000${year}02`,
    prType: "Material",
    description: "Pengadaan 20 unit Box Culvert Precast dan 40 batang Pipa Corrugated HDPE Dia. 600mm.",
    status: "CLOSED",
    releaseDate: addDays(today, -66),
    poDeadlineDate: addDays(today, -50),
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  vendorEvaluations.push(
    {
      id: randomUUID(),
      prId: p2PrId,
      projectId: p2Id,
      supplierCode: "VND-0015",
      evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
      evaluatorName: "Siti Rahmawati, S.E.",
      evaluatorJabatan: "Procurement Officer",
      evaluationDate: addDays(today, -61),
      result: "RECOMMENDED",
      score: 91,
      notes: "Pabrik precast memiliki stok siap kirim dan sertifikat mutu beton K-350.",
    },
    {
      id: randomUUID(),
      prId: p2PrId,
      projectId: p2Id,
      supplierCode: "VND-0028",
      evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
      evaluatorName: "Siti Rahmawati, S.E.",
      evaluatorJabatan: "Procurement Officer",
      evaluationDate: addDays(today, -60),
      result: "NOT_RECOMMENDED",
      score: 64,
      notes: "Untuk paket box culvert tidak memenuhi lead time pengiriman, namun dipilih terpisah untuk paket pipa HDPE.",
    }
  );

  const p2Po1Id = randomUUID();
  const p2Po1ItemId = randomUUID();
  const p2Po2Id = randomUUID();
  const p2Po2ItemId = randomUUID();
  pos.push(
    {
      id: p2Po1Id,
      prId: p2PrId,
      projectId: p2Id,
      workItemId: p2Wi1,
      poNumber: `PO-${year}-002`,
      supplierCode: "VND-0015",
      poDate: addDays(today, -57),
      releaseDate: addDays(today, -56),
      materialDeadlineDate: addDays(today, -15),
      poValue: 175_000_000,
      status: "CLOSED",
      receiptProgressPercent: 100,
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    },
    {
      id: p2Po2Id,
      prId: p2PrId,
      projectId: p2Id,
      workItemId: p2Wi2,
      poNumber: `PO-${year}-003`,
      supplierCode: "VND-0028",
      poDate: addDays(today, -55),
      releaseDate: addDays(today, -54),
      materialDeadlineDate: addDays(today, -14),
      poValue: 154_000_000,
      status: "CLOSED",
      receiptProgressPercent: 100,
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    }
  );
  poItems.push(
    {
      id: p2Po1ItemId,
      poId: p2Po1Id,
      materialName: "Box Culvert Precast 2.0m x 2.0m Heavy Duty",
      sapMaterialCode: "10023410",
      volume: 20,
      unit: "Unit (1.2m)",
      unitPrice: 8_750_000,
      totalPrice: 175_000_000,
      receivedVolume: 20,
      remainingVolume: 0,
      status: "Received",
    },
    {
      id: p2Po2ItemId,
      poId: p2Po2Id,
      materialName: "Pipa Corrugated HDPE Dia. 600mm",
      sapMaterialCode: "10023405",
      volume: 40,
      unit: "Batang (6m)",
      unitPrice: 3_850_000,
      totalPrice: 154_000_000,
      receivedVolume: 40,
      remainingVolume: 0,
      status: "Received",
    }
  );
  grs.push(
    {
      id: randomUUID(),
      grNumber: `GR-${year}-003`,
      poId: p2Po1Id,
      itemId: p2Po1ItemId,
      materialName: "Box Culvert Precast 2.0m x 2.0m Heavy Duty",
      receiptDate: addDays(today, -16),
      receivedVolume: 20,
      unit: "Unit (1.2m)",
      notes: "20 unit box culvert dibongkar di stockyard Afdeling I tanpa retak struktur.",
      recordedByEmail: "siti.rahmawati@perkebunan.co.id",
      recordedByName: "Siti Rahmawati, S.E.",
    },
    {
      id: randomUUID(),
      grNumber: `GR-${year}-004`,
      poId: p2Po2Id,
      itemId: p2Po2ItemId,
      materialName: "Pipa Corrugated HDPE Dia. 600mm",
      receiptDate: addDays(today, -14),
      receivedVolume: 40,
      unit: "Batang (6m)",
      notes: "40 batang pipa HDPE tiba lengkap bersama ring seal penyambung.",
      recordedByEmail: "siti.rahmawati@perkebunan.co.id",
      recordedByName: "Siti Rahmawati, S.E.",
    }
  );
  goodsHandovers.push(
    {
      id: randomUUID(),
      handoverNumber: `BAST-${year}-002`,
      poId: p2Po1Id,
      projectId: p2Id,
      supplierCode: "VND-0015",
      handoverDate: addDays(today, -15),
      receiverName: "Budi Santoso, S.T.",
      receiverJabatan: "Manager Estate",
      giverName: "Bambang Soepomo",
      giverCompany: "CV Sumatera Precast & Beton",
      notes: "Serah terima penuh 20 unit box culvert precast.",
      status: "COMPLETED",
      attachmentName: `BAST_${year}_002_BoxCulvert.pdf`,
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      handoverNumber: `BAST-${year}-003`,
      poId: p2Po2Id,
      projectId: p2Id,
      supplierCode: "VND-0028",
      handoverDate: addDays(today, -8),
      receiverName: "Budi Santoso, S.T.",
      receiverJabatan: "Manager Estate",
      giverName: "Faisal Tanjung",
      giverCompany: "PT Nusantara Steel & Pipe",
      notes: "Serah terima penuh 40 batang pipa HDPE.",
      status: "COMPLETED",
      attachmentName: `BAST_${year}_003_PipaHDPE.pdf`,
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    }
  );
  comments.push({
    id: randomUUID(),
    projectId: p2Id,
    userEmail: "siti.rahmawati@perkebunan.co.id",
    userName: "Siti Rahmawati, S.E.",
    userRole: "Procurement Officer",
    content: "Kedua PO dari PR-002 telah selesai 100% dan BAST Barang sudah diserahkan ke administrasi kebun.",
    createdAt: addDays(today, -8),
  });

  // =========================================================================
  // PROYEK 3: IN_PROGRESS | EWS Normal | Combined | Kebun Pabatu (Sumut)
  // =========================================================================
  const p3Id = randomUUID();
  const p3Code = `PRJ-${year}-003`;
  const p3Name = "Perkerasan Jalan Utama Panen (Main Road) & Geotextile Afdeling IV";
  projects.push({
    id: p3Id,
    projectCode: p3Code,
    name: p3Name,
    description:
      "Peningkatan badan jalan utama angkutan TBS menggunakan geotextile non-woven dan batu sirtu base course sepanjang 3.500 meter di Blok D-08 dan D-11 Kebun Pabatu.",
    picEmail: "ahmad.dahlan@perkebunan.co.id",
    status: "IN_PROGRESS",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-01",
    companyCode: "PTPN4",
    locationCode: "KBN-PAB",
    locationCodes: ["KBN-PAB"],
    blockCode: "BLK-PAB-D08",
    blockCodes: ["BLK-PAB-D08", "BLK-PAB-D11"],
    categoryCode: "CAT-JLN",
    baselineStartDate: addDays(today, -45),
    baselineEndDate: addDays(today, 35),
    targetEndDate: addDays(today, 35),
    actualStartDate: addDays(today, -44),
    actualEndDate: null,
    durationDays: 80,
    scheduleVarianceDays: 0,
    progressPercent: 68,
    ewsStatus: "Normal",
    unitCount: 3500,
    poDeadlineDate: addDays(today, -28),
    materialDeadlineDate: addDays(today, 12),
    monthlyRiskStatus: "On Track",
    reportNotes: "Pengiriman sirtu mencapai 80% dan penghamparan pemadatan segmen 1-2 berjalan sesuai jadwal.",
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p3Id,
      itemCode: "BOQ-01",
      name: "Batu Sirtu Base Course Grade A",
      volume: 1400,
      unit: "M3",
      unitPrice: 195_000,
      totalPrice: 273_000_000,
      weight: 36.79,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      itemCode: "BOQ-02",
      name: "Geotextile Non-Woven 250 gsm",
      volume: 20,
      unit: "Roll (100m)",
      unitPrice: 4_200_000,
      totalPrice: 84_000_000,
      weight: 11.32,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      itemCode: "BOQ-03",
      name: "Jasa Pembentukan Badan Jalan, Hamparan & Pemadatan",
      volume: 3500,
      unit: "Meter",
      unitPrice: 110_000,
      totalPrice: 385_000_000,
      weight: 51.89,
      status: "In Progress",
    }
  );

  const p3AfceId = pushApprovedAfce({
    projectId: p3Id,
    afceNumber: `AFCE-${year}-003`,
    amount: 742_000_000,
    sapDocNumber: `SAP-AFCE-${year}003`,
    submittedAt: addDays(today, -52),
    submitterName: "Ir. Ahmad Dahlan",
    submitterEmail: "ahmad.dahlan@perkebunan.co.id",
  });

  const p3WiMat = randomUUID();
  const p3WiPhys = randomUUID();
  workItems.push(
    {
      id: p3WiMat,
      projectId: p3Id,
      name: "Pengadaan Batu Sirtu Base Course & Geotextile",
      type: "Material",
      weight: 40,
      startDate: addDays(today, -40),
      endDate: addDays(today, 12),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 80,
      status: "IN_PROGRESS",
      phase: "Supporting Materials",
      notes: "Sisa pengiriman 280 M3 sirtu dan 4 roll geotextile dijadwalkan tiba bertahap minggu depan.",
      unitCount: 1400,
      unitLabel: "M3",
      poDeadlineDate: addDays(today, -28),
      materialDeadlineDate: addDays(today, 12),
      monthlyRiskStatus: "On Track",
      reportNotes: "Suplai agregat dari quarry lancar.",
    },
    {
      id: p3WiPhys,
      projectId: p3Id,
      name: "Pemadatan Badan Jalan & Hamparan Agregat 3.5 Km",
      type: "Physical",
      weight: 60,
      startDate: addDays(today, -25),
      endDate: addDays(today, 35),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 60,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Pemadatan menggunakan vibro roller sepanjang 2.100 meter sudah memenuhi kepadatan standar.",
      unitCount: 3500,
      unitLabel: "Meter",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "On Track",
      reportNotes: "Progres fisik on-track terhadap rencana mingguan.",
    }
  );

  const p3PrId = randomUUID();
  prs.push({
    id: p3PrId,
    afceId: p3AfceId,
    projectId: p3Id,
    workItemId: p3WiMat,
    prNumber: `PR-${year}-003`,
    sapPrNumber: `41000${year}03`,
    prType: "Material",
    description: "Pengadaan 1.400 M3 Batu Sirtu Grade A dan 20 Roll Geotextile Non-Woven.",
    status: "RELEASED",
    releaseDate: addDays(today, -38),
    poDeadlineDate: addDays(today, -28),
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  vendorEvaluations.push({
    id: randomUUID(),
    prId: p3PrId,
    projectId: p3Id,
    supplierCode: "VND-0033",
    evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
    evaluatorName: "Siti Rahmawati, S.E.",
    evaluatorJabatan: "Procurement Officer",
    evaluationDate: addDays(today, -34),
    result: "RECOMMENDED",
    score: 89,
    notes: "Lokasi quarry dekat kebun Pabatu dengan kapasitas dump truck 15 unit per hari.",
  });

  const p3PoId = randomUUID();
  const p3PoItem1 = randomUUID();
  const p3PoItem2 = randomUUID();
  pos.push({
    id: p3PoId,
    prId: p3PrId,
    projectId: p3Id,
    workItemId: p3WiMat,
    poNumber: `PO-${year}-004`,
    supplierCode: "VND-0033",
    poDate: addDays(today, -31),
    releaseDate: addDays(today, -30),
    materialDeadlineDate: addDays(today, 12),
    poValue: 357_000_000,
    status: "RELEASED",
    receiptProgressPercent: 80,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  poItems.push(
    {
      id: p3PoItem1,
      poId: p3PoId,
      materialName: "Batu Sirtu Base Course Grade A",
      sapMaterialCode: "10023408",
      volume: 1400,
      unit: "M3",
      unitPrice: 195_000,
      totalPrice: 273_000_000,
      receivedVolume: 1120,
      remainingVolume: 280,
      status: "Partially Received",
    },
    {
      id: p3PoItem2,
      poId: p3PoId,
      materialName: "Geotextile Non-Woven 250 gsm",
      sapMaterialCode: "10023409",
      volume: 20,
      unit: "Roll (100m)",
      unitPrice: 4_200_000,
      totalPrice: 84_000_000,
      receivedVolume: 16,
      remainingVolume: 4,
      status: "Partially Received",
    }
  );
  grs.push(
    {
      id: randomUUID(),
      grNumber: `GR-${year}-005`,
      poId: p3PoId,
      itemId: p3PoItem1,
      materialName: "Batu Sirtu Base Course Grade A",
      receiptDate: addDays(today, -10),
      receivedVolume: 1120,
      unit: "M3",
      notes: "Pengiriman tahap 1-4 diterima di stockyard Afdeling IV Blok D-08.",
      recordedByEmail: "ahmad.dahlan@perkebunan.co.id",
      recordedByName: "Ir. Ahmad Dahlan",
    },
    {
      id: randomUUID(),
      grNumber: `GR-${year}-006`,
      poId: p3PoId,
      itemId: p3PoItem2,
      materialName: "Geotextile Non-Woven 250 gsm",
      receiptDate: addDays(today, -9),
      receivedVolume: 16,
      unit: "Roll (100m)",
      notes: "16 roll geotextile siap gelar di lapangan.",
      recordedByEmail: "ahmad.dahlan@perkebunan.co.id",
      recordedByName: "Ir. Ahmad Dahlan",
    }
  );

  const p3UspkId = randomUUID();
  const p3SpkId = randomUUID();
  uspks.push({
    id: p3UspkId,
    afceId: p3AfceId,
    projectId: p3Id,
    workItemId: p3WiPhys,
    uspkNumber: `USPK-${year}-002`,
    supplierCode: "VND-0012",
    scope: "Pembentukan badan jalan, penghamparan geotextile, penghamparan batu sirtu dan pemadatan sepanjang 3.500 meter.",
    targetVolume: 3500,
    unit: "Meter",
    value: 385_000_000,
    startDate: addDays(today, -25),
    endDate: addDays(today, 35),
    status: "APPROVED",
    submittedAt: addDays(today, -33),
    decidedAt: addDays(today, -28),
    createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    createdBy: "Ir. Ahmad Dahlan",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p3UspkId,
    projectId: p3Id,
    evaluatorEmail: "dedi.setiawan@perkebunan.co.id",
    evaluatorName: "Dedi Setiawan, S.T.",
    evaluatorJabatan: "Estate Engineer",
    evaluationDate: addDays(today, -30),
    result: "RECOMMENDED",
    score: 88,
    rekomendasi: "Lolos kualifikasi alat berat motor grader dan vibro roller 10 ton.",
    notes: "Ketersediaan unit alat berat berada di wilayah Serdang Bedagai sehingga mobilisasi cepat.",
  });
  spks.push({
    id: p3SpkId,
    uspkId: p3UspkId,
    projectId: p3Id,
    workItemId: p3WiPhys,
    spkNumber: `SPK-${year}-002`,
    supplierCode: "VND-0012",
    targetVolume: 3500,
    unit: "Meter",
    value: 385_000_000,
    startDate: addDays(today, -25),
    endDate: addDays(today, 35),
    status: "ACTIVE",
    releasedAt: addDays(today, -27),
    notes: "Target minimal 600 meter pemadatan per minggu selama cuaca cerah.",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p3Id,
      workItemId: p3WiPhys,
      spkId: p3SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -7),
      activity: "Gelar geotextile dan penghamparan lapis base course STA 1+400 s/d STA 1+750.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 350,
      actualVolume: 350,
      targetVolume: 3500,
      remainingVolume: 1750,
      cumulativeVolume: 1750,
      unit: "Meter",
      progressPercent: 50,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 12,
      weather: "Cerah",
      notes: "Pemadatan mencapai elevasi rencana 20 cm padat.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      workItemId: p3WiPhys,
      spkId: p3SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -1),
      activity: "Pemadatan akhir lintasan STA 1+750 s/d STA 2+100 dan pembentukan parit tepi jalan.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 350,
      actualVolume: 350,
      targetVolume: 3500,
      remainingVolume: 1400,
      cumulativeVolume: 2100,
      unit: "Meter",
      progressPercent: 60,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 12,
      weather: "Cerah",
      notes: "Akses pengangkutan TBS afdeling sudah dapat melewati segmen yang selesai.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      workItemId: p3WiPhys,
      spkId: p3SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -7),
      activity: "Laporan mingguan segmen 1-2 perkerasan jalan utama.",
      period: "Minggu ke-3",
      startDate: addDays(today, -14),
      endDate: addDays(today, -7),
      plannedVolume: 700,
      actualVolume: 700,
      targetVolume: 3500,
      remainingVolume: 1750,
      cumulativeVolume: 1750,
      unit: "Meter",
      progressPercent: 50,
      plannedProgress: 48,
      actualProgress: 50,
      variance: 2,
      achievement: 104,
      manpower: 12,
      weather: "Cerah",
      notes: "Progres fisik melebihi kurva-S sebesar +2%.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      workItemId: p3WiPhys,
      spkId: p3SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -1),
      activity: "Laporan mingguan pemadatan jalan sampai STA 2+100.",
      period: "Minggu ke-4",
      startDate: addDays(today, -7),
      endDate: addDays(today, -1),
      plannedVolume: 350,
      actualVolume: 350,
      targetVolume: 3500,
      remainingVolume: 1400,
      cumulativeVolume: 2100,
      unit: "Meter",
      progressPercent: 60,
      plannedProgress: 58,
      actualProgress: 60,
      variance: 2,
      achievement: 103,
      manpower: 12,
      weather: "Cerah",
      notes: "Kualitas permukaan jalan terjaga dan truk panen sudah melintas aman.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    }
  );
  comments.push(
    {
      id: randomUUID(),
      projectId: p3Id,
      userEmail: "ahmad.dahlan@perkebunan.co.id",
      userName: "Ir. Ahmad Dahlan",
      userRole: "Manager Area",
      content: "Segmen STA 0+000 hingga STA 2+100 sudah dipadatkan penuh. Sisa 280 M3 sirtu dikirim bertahap minggu depan.",
      createdAt: addDays(today, -2),
    },
    {
      id: randomUUID(),
      projectId: p3Id,
      userEmail: "siti.rahmawati@perkebunan.co.id",
      userName: "Siti Rahmawati, S.E.",
      userRole: "Procurement Officer",
      content: "Konfirmasi dari CV Graha Quarry Asahan, 4 roll geotextile dan sisa sirtu akan masuk sesuai target material H+12.",
      createdAt: addDays(today, -1),
    }
  );

  // =========================================================================
  // PROYEK 4: IN_PROGRESS | EWS Normal | Physical Work | Kebun Tanah Putih (Riau)
  // =========================================================================
  const p4Id = randomUUID();
  const p4Code = `PRJ-${year}-004`;
  const p4Name = "Normalisasi & Desilting Parit Primer Drainase Blok R-02";
  projects.push({
    id: p4Id,
    projectCode: p4Code,
    name: p4Name,
    description:
      "Pengerukan sedimen lumpur parit primer sepanjang 4.500 meter dan perapian tanggul samping oleh tim swakelola untuk mencegah genangan di Blok R-02 Kebun Tanah Putih.",
    picEmail: "dedi.setiawan@perkebunan.co.id",
    status: "IN_PROGRESS",
    projectType: "Physical Work",
    procurementType: "Tender",
    regionCode: "REG-02",
    companyCode: "PTPN4",
    locationCode: "KBN-TPH",
    locationCodes: ["KBN-TPH"],
    blockCode: "BLK-TPH-R02",
    blockCodes: ["BLK-TPH-R02"],
    categoryCode: "CAT-DSL",
    baselineStartDate: addDays(today, -30),
    baselineEndDate: addDays(today, 40),
    targetEndDate: addDays(today, 40),
    actualStartDate: addDays(today, -29),
    actualEndDate: null,
    durationDays: 70,
    scheduleVarianceDays: 0,
    progressPercent: 52,
    ewsStatus: "Normal",
    unitCount: 4500,
    poDeadlineDate: null,
    materialDeadlineDate: null,
    monthlyRiskStatus: "On Track",
    reportNotes: "Ekskavasi parit primer berjalan lancar dengan dua unit long-arm excavator.",
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p4Id,
      itemCode: "BOQ-01",
      name: "Pengerukan Sedimen Parit Primer Excavator",
      volume: 4500,
      unit: "Meter",
      unitPrice: 40_000,
      totalPrice: 180_000_000,
      weight: 67.92,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p4Id,
      itemCode: "BOQ-02",
      name: "Perapian Tanggul Samping & Pembersihan Gulma Air",
      volume: 4250,
      unit: "Meter",
      unitPrice: 20_000,
      totalPrice: 85_000_000,
      weight: 32.08,
      status: "In Progress",
    }
  );

  const p4AfceId = pushApprovedAfce({
    projectId: p4Id,
    afceNumber: `AFCE-${year}-004`,
    amount: 265_000_000,
    sapDocNumber: `SAP-AFCE-${year}004`,
    submittedAt: addDays(today, -37),
    submitterName: "Dedi Setiawan, S.T.",
    submitterEmail: "dedi.setiawan@perkebunan.co.id",
  });

  const p4Wi1 = randomUUID();
  const p4Wi2 = randomUUID();
  workItems.push(
    {
      id: p4Wi1,
      projectId: p4Id,
      name: "Pengerukan Sedimen Parit Primer 4.500 Meter",
      type: "Physical",
      weight: 60,
      startDate: addDays(today, -28),
      endDate: addDays(today, 35),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 60,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Kedalaman dasar saluran tercapai 2.2 meter sesuai profil desain.",
      unitCount: 4500,
      unitLabel: "Meter",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "On Track",
      reportNotes: "Sudah selesai 2.700 meter dari total 4.500 meter.",
    },
    {
      id: p4Wi2,
      projectId: p4Id,
      name: "Perapian Tanggul Samping & Pembersihan Gulma Air",
      type: "Physical",
      weight: 40,
      startDate: addDays(today, -20),
      endDate: addDays(today, 40),
      procurementType: "Swakelola",
      progressMode: "Weekly",
      progress: 40,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Dilaksanakan oleh regu swakelola kebun mengikuti progres ekskavasi.",
      unitCount: 4250,
      unitLabel: "Meter",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "On Track",
      reportNotes: "Berjalan beriringan dengan pengerukan utama.",
    }
  );

  const p4UspkId = randomUUID();
  const p4SpkId = randomUUID();
  uspks.push({
    id: p4UspkId,
    afceId: p4AfceId,
    projectId: p4Id,
    workItemId: p4Wi1,
    uspkNumber: `USPK-${year}-003`,
    supplierCode: "VND-0012",
    scope: "Pekerjaan pengerukan sedimen dan normalisasi profil parit primer sepanjang 4.500 meter di Blok R-02.",
    targetVolume: 4500,
    unit: "Meter",
    value: 180_000_000,
    startDate: addDays(today, -28),
    endDate: addDays(today, 35),
    status: "APPROVED",
    submittedAt: addDays(today, -34),
    decidedAt: addDays(today, -30),
    createdByEmail: "dedi.setiawan@perkebunan.co.id",
    createdBy: "Dedi Setiawan, S.T.",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p4UspkId,
    projectId: p4Id,
    evaluatorEmail: "budi.santoso@perkebunan.co.id",
    evaluatorName: "Budi Santoso, S.T.",
    evaluatorJabatan: "Manager Estate",
    evaluationDate: addDays(today, -31),
    result: "RECOMMENDED",
    score: 87,
    rekomendasi: "Layak melaksanakan pekerjaan desilting di lahan gambut/semi-mineral.",
    notes: "Menggunakan pontoon mat dan excavator long-arm berkapasitas bucket 0.8 m3.",
  });
  spks.push({
    id: p4SpkId,
    uspkId: p4UspkId,
    projectId: p4Id,
    workItemId: p4Wi1,
    spkNumber: `SPK-${year}-003`,
    supplierCode: "VND-0012",
    targetVolume: 4500,
    unit: "Meter",
    value: 180_000_000,
    startDate: addDays(today, -28),
    endDate: addDays(today, 35),
    status: "ACTIVE",
    releasedAt: addDays(today, -29),
    notes: "Laporan harian dilengkapi foto patok elevasi setiap 100 meter.",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p4Id,
      workItemId: p4Wi1,
      spkId: p4SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -8),
      activity: "Pengerukan sedimen parit primer sektor barat STA 1+800 s/d STA 2+250.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 450,
      actualVolume: 450,
      targetVolume: 4500,
      remainingVolume: 2250,
      cumulativeVolume: 2250,
      unit: "Meter",
      progressPercent: 50,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 6,
      weather: "Berawan",
      notes: "Aliran air menuju outlet sungai mulai lancar dan muka air turun 25 cm.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p4Id,
      workItemId: p4Wi1,
      spkId: p4SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -2),
      activity: "Lanjutan pengerukan sedimen STA 2+250 s/d STA 2+700.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 450,
      actualVolume: 450,
      targetVolume: 4500,
      remainingVolume: 1800,
      cumulativeVolume: 2700,
      unit: "Meter",
      progressPercent: 60,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 6,
      weather: "Cerah",
      notes: "Material hasil kerukan dirapikan di tanggul sisi kanan.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p4Id,
      workItemId: p4Wi1,
      spkId: p4SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -2),
      activity: "Rekap progres mingguan normalisasi parit primer dan perapian swakelola.",
      period: "Minggu ke-4",
      startDate: addDays(today, -9),
      endDate: addDays(today, -2),
      plannedVolume: 900,
      actualVolume: 900,
      targetVolume: 4500,
      remainingVolume: 1800,
      cumulativeVolume: 2700,
      unit: "Meter",
      progressPercent: 60,
      plannedProgress: 58,
      actualProgress: 60,
      variance: 2,
      achievement: 103,
      manpower: 6,
      weather: "Cerah",
      notes: "Ketinggian muka air blok R-02 terjaga di kisaran 50 cm di bawah permukaan tanah.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p4Id,
      workItemId: p4Wi2,
      spkId: null,
      periodType: "WEEKLY",
      logDate: addDays(today, -2),
      activity: "Pembersihan gulma air dan perapian bahu tanggul oleh regu swakelola kebun.",
      period: "Minggu ke-3",
      startDate: addDays(today, -9),
      endDate: addDays(today, -2),
      plannedVolume: 500,
      actualVolume: 500,
      targetVolume: 4250,
      remainingVolume: 2550,
      cumulativeVolume: 1700,
      unit: "Meter",
      progressPercent: 40,
      plannedProgress: 40,
      actualProgress: 40,
      variance: 0,
      achievement: 100,
      manpower: 10,
      weather: "Cerah",
      notes: "Regu swakelola menjaga jarak aman 200m di belakang excavator.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    }
  );
  comments.push({
    id: randomUUID(),
    projectId: p4Id,
    userEmail: "dedi.setiawan@perkebunan.co.id",
    userName: "Dedi Setiawan, S.T.",
    userRole: "Estate Engineer",
    content: "Tinggi muka air parit primer turun stabil 25 cm setelah segmen 2.700m dinormalisasi. Progres sesuai target.",
    createdAt: addDays(today, -2),
  });

  // =========================================================================
  // PROYEK 5: IN_PROGRESS | EWS Warning (Deviasi +10 hr & PO H+2) | Kebun Parindu (Kalbar)
  // =========================================================================
  const p5Id = randomUUID();
  const p5Code = `PRJ-${year}-005`;
  const p5Name = "Rehabilitasi Tanggul Sungai & Bronjong Pengaman Banjir Blok A-01";
  projects.push({
    id: p5Id,
    projectCode: p5Code,
    name: p5Name,
    description:
      "Perbaikan tanggul sungai yang tergerus banjir musiman serta pemasangan bronjong batu belah di Blok Sentral C-01 Kebun Parindu.",
    picEmail: "budi.santoso@perkebunan.co.id",
    status: "IN_PROGRESS",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-03",
    companyCode: "PTPN4",
    locationCode: "KBN-PRD",
    locationCodes: ["KBN-PRD"],
    blockCode: "BLK-PRD-C01",
    blockCodes: ["BLK-PRD-C01"],
    categoryCode: "CAT-TGL",
    baselineStartDate: addDays(today, -60),
    baselineEndDate: addDays(today, 8),
    targetEndDate: addDays(today, 18),
    actualStartDate: addDays(today, -58),
    actualEndDate: null,
    durationDays: 68,
    scheduleVarianceDays: 10,
    progressPercent: 54,
    ewsStatus: "Warning",
    unitCount: 1200,
    poDeadlineDate: addDays(today, -36),
    materialDeadlineDate: addDays(today, 2),
    monthlyRiskStatus: "WIP",
    reportNotes: "Curah hujan tinggi memperlambat pengangkutan batu belah; adendum jadwal +2 minggu disetujui dan pengiriman PO tahap akhir jatuh tempo H+2.",
  });

  revisions.push({
    id: randomUUID(),
    projectId: p5Id,
    revisionNumber: 1,
    previousEndDate: addDays(today, 8),
    newEndDate: addDays(today, 18),
    extendedWeeks: 2,
    reason: "Hujan lebat berkepanjangan dan luapan sungai menghambat pemancangan bronjong di bantaran sungai.",
    revisedAt: addDays(today, -5),
    approvalDate: addDays(today, -4),
    approvedBy: "Ir. Ahmad Dahlan",
    revisedBy: "Budi Santoso, S.T.",
    approvalStatus: "Approved",
    attachmentName: `Adendum_Jadwal_01_${p5Code}.pdf`,
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p5Id,
      itemCode: "BOQ-01",
      name: "Batu Belah Kali Pondasi & Bronjong",
      volume: 600,
      unit: "M3",
      unitPrice: 285_000,
      totalPrice: 171_000_000,
      weight: 28.98,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p5Id,
      itemCode: "BOQ-02",
      name: "Semen Portland Tipe 1 (50kg)",
      volume: 400,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 31_400_000,
      weight: 5.32,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p5Id,
      itemCode: "BOQ-03",
      name: "Jasa Timbunan Tanggul & Anyaman Bronjong",
      volume: 1200,
      unit: "M3",
      unitPrice: 323_000,
      totalPrice: 387_600_000,
      weight: 65.70,
      status: "In Progress",
    }
  );

  const p5AfceId = pushApprovedAfce({
    projectId: p5Id,
    afceNumber: `AFCE-${year}-005`,
    amount: 590_000_000,
    sapDocNumber: `SAP-AFCE-${year}005`,
    submittedAt: addDays(today, -66),
    submitterName: "Budi Santoso, S.T.",
    submitterEmail: "budi.santoso@perkebunan.co.id",
  });

  const p5WiMat = randomUUID();
  const p5WiPhys = randomUUID();
  workItems.push(
    {
      id: p5WiMat,
      projectId: p5Id,
      name: "Pengadaan Batu Belah Kali & Semen Pasangan",
      type: "Material",
      weight: 35,
      startDate: addDays(today, -50),
      endDate: addDays(today, 2),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 60,
      status: "IN_PROGRESS",
      phase: "Supporting Materials",
      notes: "Pengiriman sisa 240 M3 batu belah dan 160 sak semen mendekati batas waktu H+2.",
      unitCount: 600,
      unitLabel: "M3",
      poDeadlineDate: addDays(today, -36),
      materialDeadlineDate: addDays(today, 2),
      monthlyRiskStatus: "WIP",
      reportNotes: "Perlu percepatan pengiriman material quarry sebelum batas H+2.",
    },
    {
      id: p5WiPhys,
      projectId: p5Id,
      name: "Pekerjaan Timbunan Tanggul & Pemasangan Bronjong",
      type: "Physical",
      weight: 65,
      startDate: addDays(today, -40),
      endDate: addDays(today, 18),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 50,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Pekerjaan tertunda akibat debit sungai tinggi namun mulai mengejar setelah adendum disetujui.",
      unitCount: 1200,
      unitLabel: "M3",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "WIP",
      reportNotes: "Deviasi mingguan -8%, dalam pengawasan EWS Warning.",
    }
  );

  const p5PrId = randomUUID();
  prs.push({
    id: p5PrId,
    afceId: p5AfceId,
    projectId: p5Id,
    workItemId: p5WiMat,
    prNumber: `PR-${year}-004`,
    sapPrNumber: `41000${year}04`,
    prType: "Material",
    description: "Pengadaan 600 M3 Batu Belah Kali dan 400 Sak Semen Tipe 1.",
    status: "RELEASED",
    releaseDate: addDays(today, -48),
    poDeadlineDate: addDays(today, -36),
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  vendorEvaluations.push({
    id: randomUUID(),
    prId: p5PrId,
    projectId: p5Id,
    supplierCode: "VND-0033",
    evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
    evaluatorName: "Siti Rahmawati, S.E.",
    evaluatorJabatan: "Procurement Officer",
    evaluationDate: addDays(today, -44),
    result: "RECOMMENDED",
    score: 86,
    notes: "Menyanggupi pengadaan batu belah ukuran bronjong 15-25 cm.",
  });

  const p5PoId = randomUUID();
  const p5PoItem1 = randomUUID();
  const p5PoItem2 = randomUUID();
  pos.push({
    id: p5PoId,
    prId: p5PrId,
    projectId: p5Id,
    workItemId: p5WiMat,
    poNumber: `PO-${year}-005`,
    supplierCode: "VND-0033",
    poDate: addDays(today, -40),
    releaseDate: addDays(today, -39),
    materialDeadlineDate: addDays(today, 2),
    poValue: 202_400_000,
    status: "RELEASED",
    receiptProgressPercent: 60,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  poItems.push(
    {
      id: p5PoItem1,
      poId: p5PoId,
      materialName: "Batu Belah Kali Pondasi & Bronjong",
      sapMaterialCode: "10023402",
      volume: 600,
      unit: "M3",
      unitPrice: 285_000,
      totalPrice: 171_000_000,
      receivedVolume: 360,
      remainingVolume: 240,
      status: "Partially Received",
    },
    {
      id: p5PoItem2,
      poId: p5PoId,
      materialName: "Semen Portland Tipe 1 (50kg)",
      sapMaterialCode: "10023401",
      volume: 400,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 31_400_000,
      receivedVolume: 240,
      remainingVolume: 160,
      status: "Partially Received",
    }
  );
  grs.push(
    {
      id: randomUUID(),
      grNumber: `GR-${year}-007`,
      poId: p5PoId,
      itemId: p5PoItem1,
      materialName: "Batu Belah Kali Pondasi & Bronjong",
      receiptDate: addDays(today, -12),
      receivedVolume: 360,
      unit: "M3",
      notes: "Pengiriman bertahap sempat terhambat akses jalan kebun basah akibat hujan.",
      recordedByEmail: "budi.santoso@perkebunan.co.id",
      recordedByName: "Budi Santoso, S.T.",
    },
    {
      id: randomUUID(),
      grNumber: `GR-${year}-008`,
      poId: p5PoId,
      itemId: p5PoItem2,
      materialName: "Semen Portland Tipe 1 (50kg)",
      receiptDate: addDays(today, -12),
      receivedVolume: 240,
      unit: "Sak",
      notes: "Disimpan di gudang tertutup kebun dengan alas palet.",
      recordedByEmail: "budi.santoso@perkebunan.co.id",
      recordedByName: "Budi Santoso, S.T.",
    }
  );

  const p5UspkId = randomUUID();
  const p5SpkId = randomUUID();
  uspks.push({
    id: p5UspkId,
    afceId: p5AfceId,
    projectId: p5Id,
    workItemId: p5WiPhys,
    uspkNumber: `USPK-${year}-004`,
    supplierCode: "VND-0012",
    scope: "Pekerjaan timbunan tanah liat pemadat tanggul dan pemasangan bronjong kawat batu belah.",
    targetVolume: 1200,
    unit: "M3",
    value: 387_600_000,
    startDate: addDays(today, -40),
    endDate: addDays(today, 18),
    status: "APPROVED",
    submittedAt: addDays(today, -47),
    decidedAt: addDays(today, -42),
    createdByEmail: "budi.santoso@perkebunan.co.id",
    createdBy: "Budi Santoso, S.T.",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p5UspkId,
    projectId: p5Id,
    evaluatorEmail: "dedi.setiawan@perkebunan.co.id",
    evaluatorName: "Dedi Setiawan, S.T.",
    evaluatorJabatan: "Estate Engineer",
    evaluationDate: addDays(today, -44),
    result: "RECOMMENDED",
    score: 85,
    rekomendasi: "Lolos evaluasi teknis pekerjaan tanggul dan bronjong.",
    notes: "Menyiapkan 2 regu anyaman kawat bronjong dan tim pemadatan.",
  });
  spks.push({
    id: p5SpkId,
    uspkId: p5UspkId,
    projectId: p5Id,
    workItemId: p5WiPhys,
    spkNumber: `SPK-${year}-004`,
    supplierCode: "VND-0012",
    targetVolume: 1200,
    unit: "M3",
    value: 387_600_000,
    startDate: addDays(today, -40),
    endDate: addDays(today, 18),
    status: "ACTIVE",
    releasedAt: addDays(today, -41),
    notes: "Kontraktor menambah jam kerja lembur di akhir pekan untuk mengejar deviasi.",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p5Id,
      workItemId: p5WiPhys,
      spkId: p5SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -6),
      activity: "Pemasangan bronjong baris bawah segmen 2 dan penimbunan inti tanggul.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 120,
      actualVolume: 85,
      targetVolume: 1200,
      remainingVolume: 720,
      cumulativeVolume: 480,
      unit: "M3",
      progressPercent: 40,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 15,
      weather: "Hujan Ringan",
      notes: "Pengangkutan batu terhenti 2 jam saat hujan siang.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p5Id,
      workItemId: p5WiPhys,
      spkId: p5SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -1),
      activity: "Penyelesaian pengisian batu bronjong lapis tengah dan pemadatan lereng.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 120,
      actualVolume: 120,
      targetVolume: 1200,
      remainingVolume: 600,
      cumulativeVolume: 600,
      unit: "M3",
      progressPercent: 50,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 18,
      weather: "Cerah",
      notes: "Penambahan tenaga anyam mulai memangkas keterlambatan.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p5Id,
      workItemId: p5WiPhys,
      spkId: p5SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -8),
      activity: "Laporan mingguan pasca banjir lokal di aliran sungai.",
      period: "Minggu ke-4",
      startDate: addDays(today, -15),
      endDate: addDays(today, -8),
      plannedVolume: 200,
      actualVolume: 130,
      targetVolume: 1200,
      remainingVolume: 720,
      cumulativeVolume: 480,
      unit: "M3",
      progressPercent: 40,
      plannedProgress: 50,
      actualProgress: 40,
      variance: -10,
      achievement: 80,
      manpower: 15,
      weather: "Hujan",
      notes: "Terdapat deviasi -10% akibat banjir kiriman.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p5Id,
      workItemId: p5WiPhys,
      spkId: p5SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -1),
      activity: "Evaluasi mingguan setelah percepatan tenaga kerja dan persetujuan adendum.",
      period: "Minggu ke-5",
      startDate: addDays(today, -8),
      endDate: addDays(today, -1),
      plannedVolume: 150,
      actualVolume: 120,
      targetVolume: 1200,
      remainingVolume: 600,
      cumulativeVolume: 600,
      unit: "M3",
      progressPercent: 50,
      plannedProgress: 58,
      actualProgress: 50,
      variance: -8,
      achievement: 86,
      manpower: 18,
      weather: "Berawan",
      notes: "Deviasi menyusut ke -8%, terus memantau pengiriman sisa batu belah sebelum H+2.",
      createdByEmail: "budi.santoso@perkebunan.co.id",
    }
  );
  comments.push({
    id: randomUUID(),
    projectId: p5Id,
    userEmail: "budi.santoso@perkebunan.co.id",
    userName: "Budi Santoso, S.T.",
    userRole: "Manager Estate",
    content: "Adendum waktu 2 minggu sudah disetujui. Tim pengadaan mohon kawal pengiriman sisa batu belah pada PO-005 sebelum tenggat H+2.",
    createdAt: addDays(today, -1),
  });
  notifications.push(
    {
      id: randomUUID(),
      userEmail: "budi.santoso@perkebunan.co.id",
      type: "LATE_PROJECT",
      title: `Peringatan Keterlambatan: ${p5Name}`,
      message: `Proyek ${p5Code} mengalami deviasi keterlambatan +10 hari dari baseline awal. Kawal percepatan pemasangan bronjong.`,
      isRead: false,
      linkUrl: `/workspace/${p5Id}/execution?tab=schedule`,
      projectId: p5Id,
      projectCode: p5Code,
      projectName: p5Name,
      priority: "warning",
      createdAt: addDays(today, -1),
    },
    {
      id: randomUUID(),
      userEmail: "admin@perkebunan.co.id",
      type: "DEADLINE_REMINDER",
      title: `Deadline Material PO-${year}-005`,
      message: `Pengiriman sisa material PO-${year}-005 pada proyek ${p5Code} mendekati target tiba 2 hari lagi.`,
      isRead: false,
      linkUrl: `/workspace/${p5Id}/procurement?section=po`,
      projectId: p5Id,
      projectCode: p5Code,
      projectName: p5Name,
      priority: "warning",
      createdAt: today,
    }
  );

  // =========================================================================
  // PROYEK 6: IN_PROGRESS | EWS Warning (Target H+2) | Kebun Marihat (Sumut)
  // =========================================================================
  const p6Id = randomUUID();
  const p6Code = `PRJ-${year}-006`;
  const p6Name = "Pembangunan Jembatan Plat Beton Crossing Afdeling II";
  projects.push({
    id: p6Id,
    projectCode: p6Code,
    name: p6Name,
    description:
      "Pembangunan jembatan plat beton bertulang bentang 6 meter lengkap dengan oprit dan pengaman tepi untuk akses panen Blok M-01 Kebun Marihat.",
    picEmail: "ahmad.dahlan@perkebunan.co.id",
    status: "IN_PROGRESS",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-01",
    companyCode: "PT-ASL",
    locationCode: "KBN-MAR",
    locationCodes: ["KBN-MAR"],
    blockCode: "BLK-MAR-M01",
    blockCodes: ["BLK-MAR-M01"],
    categoryCode: "CAT-JMB",
    baselineStartDate: addDays(today, -55),
    baselineEndDate: addDays(today, -6),
    targetEndDate: addDays(today, 2),
    actualStartDate: addDays(today, -54),
    actualEndDate: null,
    durationDays: 49,
    scheduleVarianceDays: 8,
    progressPercent: 84,
    ewsStatus: "Warning",
    unitCount: 1,
    poDeadlineDate: addDays(today, -40),
    materialDeadlineDate: addDays(today, -20),
    monthlyRiskStatus: "WIP",
    reportNotes: "Material besi dan semen sudah BAST 100%; pekerjaan fisik tahap finishing oprit dan dokumen PHO siap diperiksa pada H+2.",
  });

  revisions.push({
    id: randomUUID(),
    projectId: p6Id,
    revisionNumber: 1,
    previousEndDate: addDays(today, -6),
    newEndDate: addDays(today, 2),
    extendedWeeks: 1,
    reason: "Penambahan waktu curing beton plat jembatan selama 7 hari sebelum uji beban truk TBS.",
    revisedAt: addDays(today, -8),
    approvalDate: addDays(today, -7),
    approvedBy: "Dr. Raden Haryo, M.M.",
    revisedBy: "Ir. Ahmad Dahlan",
    approvalStatus: "Approved",
    attachmentName: `Adendum_Curing_${p6Code}.pdf`,
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p6Id,
      itemCode: "BOQ-01",
      name: "Besi Beton Ulir D16 (12m)",
      volume: 400,
      unit: "Batang",
      unitPrice: 195_000,
      totalPrice: 78_000_000,
      weight: 20.10,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p6Id,
      itemCode: "BOQ-02",
      name: "Semen Portland Tipe 1 (50kg)",
      volume: 600,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 47_100_000,
      weight: 12.14,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p6Id,
      itemCode: "BOQ-03",
      name: "Pasir Pasang Cor Kasar",
      volume: 150,
      unit: "M3",
      unitPrice: 220_000,
      totalPrice: 33_000_000,
      weight: 8.51,
      status: "Completed",
    },
    {
      id: randomUUID(),
      projectId: p6Id,
      itemCode: "BOQ-04",
      name: "Jasa Pengecoran Abutment, Plat Jembatan & Oprit",
      volume: 1,
      unit: "Unit",
      unitPrice: 229_900_000,
      totalPrice: 229_900_000,
      weight: 59.25,
      status: "In Progress",
    }
  );

  const p6AfceId = pushApprovedAfce({
    projectId: p6Id,
    afceNumber: `AFCE-${year}-006`,
    amount: 388_000_000,
    sapDocNumber: `SAP-AFCE-${year}006`,
    submittedAt: addDays(today, -62),
    submitterName: "Ir. Ahmad Dahlan",
    submitterEmail: "ahmad.dahlan@perkebunan.co.id",
  });

  const p6WiMat = randomUUID();
  const p6WiPhys = randomUUID();
  workItems.push(
    {
      id: p6WiMat,
      projectId: p6Id,
      name: "Pengadaan Besi Beton Ulir D16, Semen & Pasir Cor",
      type: "Material",
      weight: 40,
      startDate: addDays(today, -50),
      endDate: addDays(today, -20),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 100,
      status: "COMPLETED",
      phase: "Supporting Materials",
      notes: "Seluruh material struktur telah diterima dan diserahkan dengan BAST.",
      unitCount: 1,
      unitLabel: "Paket",
      poDeadlineDate: addDays(today, -40),
      materialDeadlineDate: addDays(today, -20),
      monthlyRiskStatus: "Done",
      reportNotes: "Material lengkap 100%.",
    },
    {
      id: p6WiPhys,
      projectId: p6Id,
      name: "Pengecoran Abutment, Plat Jembatan & Finishing Oprit",
      type: "Physical",
      weight: 60,
      startDate: addDays(today, -38),
      endDate: addDays(today, 2),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 73,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Plat utama selesai dicor; pekerjaan tersisa pemadatan oprit dan pengecatan parapet.",
      unitCount: 1,
      unitLabel: "Unit",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "WIP",
      reportNotes: "Tenggat target tinggal 2 hari lagi, inspeksi PHO sudah dijadwalkan.",
    }
  );

  const p6PrId = randomUUID();
  prs.push({
    id: p6PrId,
    afceId: p6AfceId,
    projectId: p6Id,
    workItemId: p6WiMat,
    prNumber: `PR-${year}-005`,
    sapPrNumber: `41000${year}05`,
    prType: "Material",
    description: "Pengadaan 400 Batang Besi D16, 600 Sak Semen, dan 150 M3 Pasir Cor.",
    status: "CLOSED",
    releaseDate: addDays(today, -49),
    poDeadlineDate: addDays(today, -40),
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  vendorEvaluations.push({
    id: randomUUID(),
    prId: p6PrId,
    projectId: p6Id,
    supplierCode: "VND-0028",
    evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
    evaluatorName: "Siti Rahmawati, S.E.",
    evaluatorJabatan: "Procurement Officer",
    evaluationDate: addDays(today, -45),
    result: "RECOMMENDED",
    score: 89,
    notes: "Kualitas besi ulir memenuhi SNI dan pengiriman pasir cor tepat waktu.",
  });

  const p6PoId = randomUUID();
  const p6PoItem1 = randomUUID();
  const p6PoItem2 = randomUUID();
  const p6PoItem3 = randomUUID();
  pos.push({
    id: p6PoId,
    prId: p6PrId,
    projectId: p6Id,
    workItemId: p6WiMat,
    poNumber: `PO-${year}-006`,
    supplierCode: "VND-0028",
    poDate: addDays(today, -42),
    releaseDate: addDays(today, -41),
    materialDeadlineDate: addDays(today, -20),
    poValue: 158_100_000,
    status: "CLOSED",
    receiptProgressPercent: 100,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  poItems.push(
    {
      id: p6PoItem1,
      poId: p6PoId,
      materialName: "Besi Beton Ulir D16 (12m)",
      sapMaterialCode: "10023404",
      volume: 400,
      unit: "Batang",
      unitPrice: 195_000,
      totalPrice: 78_000_000,
      receivedVolume: 400,
      remainingVolume: 0,
      status: "Received",
    },
    {
      id: p6PoItem2,
      poId: p6PoId,
      materialName: "Semen Portland Tipe 1 (50kg)",
      sapMaterialCode: "10023401",
      volume: 600,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 47_100_000,
      receivedVolume: 600,
      remainingVolume: 0,
      status: "Received",
    },
    {
      id: p6PoItem3,
      poId: p6PoId,
      materialName: "Pasir Pasang Cor Kasar",
      sapMaterialCode: "10023403",
      volume: 150,
      unit: "M3",
      unitPrice: 220_000,
      totalPrice: 33_000_000,
      receivedVolume: 150,
      remainingVolume: 0,
      status: "Received",
    }
  );
  grs.push({
    id: randomUUID(),
    grNumber: `GR-${year}-009`,
    poId: p6PoId,
    itemId: p6PoItem1,
    materialName: "Besi Beton Ulir D16 (12m)",
    receiptDate: addDays(today, -22),
    receivedVolume: 400,
    unit: "Batang",
    notes: "Seluruh material besi beton, semen, dan pasir tiba 100% di lokasi proyek Marihat.",
    recordedByEmail: "ahmad.dahlan@perkebunan.co.id",
    recordedByName: "Ir. Ahmad Dahlan",
  });
  goodsHandovers.push({
    id: randomUUID(),
    handoverNumber: `BAST-${year}-004`,
    poId: p6PoId,
    projectId: p6Id,
    supplierCode: "VND-0028",
    handoverDate: addDays(today, -21),
    receiverName: "Ir. Ahmad Dahlan",
    receiverJabatan: "Manager Area",
    giverName: "Faisal Tanjung",
    giverCompany: "PT Nusantara Steel & Pipe",
    notes: "Serah terima penuh material struktur jembatan plat beton.",
    status: "COMPLETED",
    attachmentName: `BAST_${year}_004_MaterialJembatan.pdf`,
    createdByEmail: "ahmad.dahlan@perkebunan.co.id",
  });

  const p6UspkId = randomUUID();
  const p6SpkId = randomUUID();
  uspks.push({
    id: p6UspkId,
    afceId: p6AfceId,
    projectId: p6Id,
    workItemId: p6WiPhys,
    uspkNumber: `USPK-${year}-005`,
    supplierCode: "VND-0015",
    scope: "Pekerjaan konstruksi abutment, pembesian, pengecoran plat lantai jembatan dan finishing oprit.",
    targetVolume: 1,
    unit: "Unit",
    value: 229_900_000,
    startDate: addDays(today, -38),
    endDate: addDays(today, 2),
    status: "APPROVED",
    submittedAt: addDays(today, -45),
    decidedAt: addDays(today, -40),
    createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    createdBy: "Ir. Ahmad Dahlan",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p6UspkId,
    projectId: p6Id,
    evaluatorEmail: "dedi.setiawan@perkebunan.co.id",
    evaluatorName: "Dedi Setiawan, S.T.",
    evaluatorJabatan: "Estate Engineer",
    evaluationDate: addDays(today, -42),
    result: "RECOMMENDED",
    score: 88,
    rekomendasi: "Direkomendasikan untuk konstruksi jembatan kebun.",
    notes: "Memiliki peralatan bekisting baja dan concrete mixer yang siap di lokasi.",
  });
  spks.push({
    id: p6SpkId,
    uspkId: p6UspkId,
    projectId: p6Id,
    workItemId: p6WiPhys,
    spkNumber: `SPK-${year}-005`,
    supplierCode: "VND-0015",
    targetVolume: 1,
    unit: "Unit",
    value: 229_900_000,
    startDate: addDays(today, -38),
    endDate: addDays(today, 2),
    status: "ACTIVE",
    releasedAt: addDays(today, -39),
    notes: "Dalam tahap finishing oprit menuju serah terima pertama (PHO).",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  serviceHandovers.push({
    id: randomUUID(),
    handoverNumber: `PHO-${year}-002`,
    spkId: p6SpkId,
    projectId: p6Id,
    handoverType: "PHO",
    handoverDate: addDays(today, 2),
    retentionEndDate: addDays(today, 92),
    receiverName: "Ir. Ahmad Dahlan",
    receiverJabatan: "Manager Area",
    giverName: "Bambang Soepomo",
    giverCompany: "CV Sumatera Precast & Beton",
    status: "PENDING",
    notes: "Jadwal pemeriksaan bersama (PHO) pada H+2 setelah masa curing plat beton selesai.",
    attachmentName: null,
    createdByEmail: "ahmad.dahlan@perkebunan.co.id",
  });
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p6Id,
      workItemId: p6WiPhys,
      spkId: p6SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -9),
      activity: "Pengecoran penuh plat lantai jembatan mutu beton K-350.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 0.35,
      actualVolume: 0.35,
      targetVolume: 1,
      remainingVolume: 0.35,
      cumulativeVolume: 0.65,
      unit: "Unit",
      progressPercent: 65,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 16,
      weather: "Cerah",
      notes: "Slump test beton tercatat 10 cm sesuai spesifikasi.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p6Id,
      workItemId: p6WiPhys,
      spkId: p6SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -1),
      activity: "Pelepasan bekisting samping, pemasangan guard rail, dan penimbunan oprit sisi barat.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 0.1,
      actualVolume: 0.08,
      targetVolume: 1,
      remainingVolume: 0.27,
      cumulativeVolume: 0.73,
      unit: "Unit",
      progressPercent: 73,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 14,
      weather: "Cerah",
      notes: "Tinggal penyelesaian pemadatan oprit sisi timur sebelum inspeksi PHO H+2.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p6Id,
      workItemId: p6WiPhys,
      spkId: p6SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -1),
      activity: "Laporan mingguan penyelesaian curing beton dan persiapan oprit.",
      period: "Minggu ke-6",
      startDate: addDays(today, -8),
      endDate: addDays(today, -1),
      plannedVolume: 0.12,
      actualVolume: 0.08,
      targetVolume: 1,
      remainingVolume: 0.27,
      cumulativeVolume: 0.73,
      unit: "Unit",
      progressPercent: 73,
      plannedProgress: 80,
      actualProgress: 73,
      variance: -7,
      achievement: 91,
      manpower: 14,
      weather: "Cerah",
      notes: "Fokus penyelesaian oprit sisi timur dalam 2 hari ke depan.",
      createdByEmail: "ahmad.dahlan@perkebunan.co.id",
    }
  );
  comments.push({
    id: randomUUID(),
    projectId: p6Id,
    userEmail: "ahmad.dahlan@perkebunan.co.id",
    userName: "Ir. Ahmad Dahlan",
    userRole: "Manager Area",
    content: "Hasil uji kuat tekan beton umur 7 hari memenuhi syarat. Tim inspeksi PHO dijadwalkan turun ke lokasi pada H+2.",
    createdAt: addDays(today, -1),
  });
  notifications.push({
    id: randomUUID(),
    userEmail: "ahmad.dahlan@perkebunan.co.id",
    type: "DEADLINE_REMINDER",
    title: `Pengingat Tenggat: ${p6Name}`,
    message: `Tenggat waktu proyek ${p6Code} tersisa 2 hari lagi. Pastikan pemadatan oprit dan dokumen PHO siap.`,
    isRead: false,
    linkUrl: `/workspace/${p6Id}`,
    projectId: p6Id,
    projectCode: p6Code,
    projectName: p6Name,
    priority: "warning",
    createdAt: today,
  });

  // =========================================================================
  // PROYEK 7: IN_PROGRESS | EWS Critical (Overdue H-6 & Var +19 hr) | Kebun Kampar Makmur (Riau)
  // =========================================================================
  const p7Id = randomUUID();
  const p7Code = `PRJ-${year}-007`;
  const p7Name = "Konstruksi Bendung Intake & Saluran Sekunder Blok Kampar K-01";
  projects.push({
    id: p7Id,
    projectCode: p7Code,
    name: p7Name,
    description:
      "Pembangunan bendung intake tata air dan saluran sekunder beton sepanjang 1.000 meter di Blok Kampar K-01 Kebun Kampar Makmur.",
    picEmail: "dedi.setiawan@perkebunan.co.id",
    status: "IN_PROGRESS",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-02",
    companyCode: "PT-BRP",
    locationCode: "KBN-KMR",
    locationCodes: ["KBN-KMR"],
    blockCode: "BLK-KMR-K01",
    blockCodes: ["BLK-KMR-K01"],
    categoryCode: "CAT-BA",
    baselineStartDate: addDays(today, -85),
    baselineEndDate: addDays(today, -25),
    targetEndDate: addDays(today, -6),
    actualStartDate: addDays(today, -80),
    actualEndDate: null,
    durationDays: 60,
    scheduleVarianceDays: 19,
    progressPercent: 42,
    ewsStatus: "Critical",
    unitCount: 1000,
    poDeadlineDate: addDays(today, -5),
    materialDeadlineDate: addDays(today, -10),
    monthlyRiskStatus: "Delay",
    reportNotes: "Proyek melewati target selesai H-6 dengan deviasi +19 hari; 1 PO material terlambat (GR 40%), 1 PR belum diterbitkan PO (overdue H-5), dan usulan adendum menunggu approval.",
  });

  revisions.push({
    id: randomUUID(),
    projectId: p7Id,
    revisionNumber: 1,
    previousEndDate: addDays(today, -6),
    newEndDate: addDays(today, 15),
    extendedWeeks: 3,
    reason: "Keterlambatan pasokan material pintu air dan semen akibat gangguan akses jembatan penghubung distrik.",
    revisedAt: addDays(today, -3),
    approvalDate: null,
    approvedBy: null,
    revisedBy: "Dedi Setiawan, S.T.",
    approvalStatus: "Pending Approval",
    attachmentName: `Usulan_Adendum_01_${p7Code}.pdf`,
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p7Id,
      itemCode: "BOQ-01",
      name: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      volume: 2,
      unit: "Unit",
      unitPrice: 28_500_000,
      totalPrice: 57_000_000,
      weight: 9.27,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      itemCode: "BOQ-02",
      name: "Semen Portland Tipe 1 (50kg)",
      volume: 1000,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 78_500_000,
      weight: 12.76,
      status: "In Progress",
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      itemCode: "BOQ-03",
      name: "Batu Belah Kali Pondasi",
      volume: 300,
      unit: "M3",
      unitPrice: 285_000,
      totalPrice: 85_500_000,
      weight: 13.90,
      status: "Approved",
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      itemCode: "BOQ-04",
      name: "Jasa Konstruksi Tubuh Bendung & Saluran Sekunder",
      volume: 1000,
      unit: "Meter",
      unitPrice: 394_000,
      totalPrice: 394_000_000,
      weight: 64.07,
      status: "In Progress",
    }
  );

  const p7AfceId = pushApprovedAfce({
    projectId: p7Id,
    afceNumber: `AFCE-${year}-007`,
    amount: 615_000_000,
    sapDocNumber: `SAP-AFCE-${year}007`,
    submittedAt: addDays(today, -92),
    submitterName: "Dedi Setiawan, S.T.",
    submitterEmail: "dedi.setiawan@perkebunan.co.id",
  });

  const p7WiMat = randomUUID();
  const p7WiPhys = randomUUID();
  workItems.push(
    {
      id: p7WiMat,
      projectId: p7Id,
      name: "Pengadaan Pintu Air & Material Beton Struktur",
      type: "Material",
      weight: 35,
      startDate: addDays(today, -75),
      endDate: addDays(today, -10),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 40,
      status: "IN_PROGRESS",
      phase: "Supporting Materials",
      notes: "PO-007 baru diterima 40% dan PR-007 (batu belah) masih menunggu penerbitan PO.",
      unitCount: 1000,
      unitLabel: "Sak",
      poDeadlineDate: addDays(today, -5),
      materialDeadlineDate: addDays(today, -10),
      monthlyRiskStatus: "Delay",
      reportNotes: "Kritis: material terlambat melebihi tenggat.",
    },
    {
      id: p7WiPhys,
      projectId: p7Id,
      name: "Konstruksi Tubuh Bendung & Dinding Penahan",
      type: "Physical",
      weight: 65,
      startDate: addDays(today, -65),
      endDate: addDays(today, -6),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 43,
      status: "IN_PROGRESS",
      phase: "Physical Execution",
      notes: "Pekerjaan struktur saluran tersendat menunggu kedatangan sisa semen dan batu belah.",
      unitCount: 1000,
      unitLabel: "Meter",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "Delay",
      reportNotes: "Deviasi progres -22%, eskalasi ke Regional Head.",
    }
  );

  const p7Pr1Id = randomUUID();
  const p7Pr2Id = randomUUID();
  prs.push(
    {
      id: p7Pr1Id,
      afceId: p7AfceId,
      projectId: p7Id,
      workItemId: p7WiMat,
      prNumber: `PR-${year}-006`,
      sapPrNumber: `41000${year}06`,
      prType: "Material",
      description: "Pengadaan 2 unit Pintu Air Plat Baja dan 1.000 Sak Semen Tipe 1.",
      status: "RELEASED",
      releaseDate: addDays(today, -70),
      poDeadlineDate: addDays(today, -55),
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    },
    {
      id: p7Pr2Id,
      afceId: p7AfceId,
      projectId: p7Id,
      workItemId: p7WiMat,
      prNumber: `PR-${year}-007`,
      sapPrNumber: `41000${year}07`,
      prType: "Material",
      description: "Pengadaan tambahan 300 M3 Batu Belah Kali untuk sayap bendung (menunggu penerbitan PO).",
      status: "RELEASED",
      releaseDate: addDays(today, -18),
      poDeadlineDate: addDays(today, -5),
      createdByEmail: "siti.rahmawati@perkebunan.co.id",
    }
  );
  vendorEvaluations.push({
    id: randomUUID(),
    prId: p7Pr1Id,
    projectId: p7Id,
    supplierCode: "VND-0028",
    evaluatorEmail: "siti.rahmawati@perkebunan.co.id",
    evaluatorName: "Siti Rahmawati, S.E.",
    evaluatorJabatan: "Procurement Officer",
    evaluationDate: addDays(today, -64),
    result: "RECOMMENDED",
    score: 84,
    notes: "Menyanggupi paket kombinasi pintu air dan semen bangunan.",
  });

  const p7PoId = randomUUID();
  const p7PoItem1 = randomUUID();
  const p7PoItem2 = randomUUID();
  pos.push({
    id: p7PoId,
    prId: p7Pr1Id,
    projectId: p7Id,
    workItemId: p7WiMat,
    poNumber: `PO-${year}-007`,
    supplierCode: "VND-0028",
    poDate: addDays(today, -58),
    releaseDate: addDays(today, -57),
    materialDeadlineDate: addDays(today, -10),
    poValue: 135_500_000,
    status: "RELEASED",
    receiptProgressPercent: 40,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });
  poItems.push(
    {
      id: p7PoItem1,
      poId: p7PoId,
      materialName: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      sapMaterialCode: "10023406",
      volume: 2,
      unit: "Unit",
      unitPrice: 28_500_000,
      totalPrice: 57_000_000,
      receivedVolume: 1,
      remainingVolume: 1,
      status: "Partially Received",
    },
    {
      id: p7PoItem2,
      poId: p7PoId,
      materialName: "Semen Portland Tipe 1 (50kg)",
      sapMaterialCode: "10023401",
      volume: 1000,
      unit: "Sak",
      unitPrice: 78_500,
      totalPrice: 78_500_000,
      receivedVolume: 328,
      remainingVolume: 672,
      status: "Partially Received",
    }
  );
  grs.push(
    {
      id: randomUUID(),
      grNumber: `GR-${year}-010`,
      poId: p7PoId,
      itemId: p7PoItem1,
      materialName: "Pintu Air Plat Baja Ukuran 1.5m x 1.5m",
      receiptDate: addDays(today, -20),
      receivedVolume: 1,
      unit: "Unit",
      notes: "Baru 1 unit pintu air diterima; unit kedua tertunda di bengkel fabrikasi.",
      recordedByEmail: "dedi.setiawan@perkebunan.co.id",
      recordedByName: "Dedi Setiawan, S.T.",
    },
    {
      id: randomUUID(),
      grNumber: `GR-${year}-011`,
      poId: p7PoId,
      itemId: p7PoItem2,
      materialName: "Semen Portland Tipe 1 (50kg)",
      receiptDate: addDays(today, -18),
      receivedVolume: 328,
      unit: "Sak",
      notes: "Pengiriman termin awal semen ke gudang Kampar Makmur.",
      recordedByEmail: "dedi.setiawan@perkebunan.co.id",
      recordedByName: "Dedi Setiawan, S.T.",
    }
  );

  const p7UspkId = randomUUID();
  const p7SpkId = randomUUID();
  uspks.push({
    id: p7UspkId,
    afceId: p7AfceId,
    projectId: p7Id,
    workItemId: p7WiPhys,
    uspkNumber: `USPK-${year}-006`,
    supplierCode: "VND-0012",
    scope: "Konstruksi tubuh bendung intake, pemasangan pintu air, dan pasangan dinding saluran sekunder 1.000 meter.",
    targetVolume: 1000,
    unit: "Meter",
    value: 394_000_000,
    startDate: addDays(today, -65),
    endDate: addDays(today, -6),
    status: "APPROVED",
    submittedAt: addDays(today, -72),
    decidedAt: addDays(today, -68),
    createdByEmail: "dedi.setiawan@perkebunan.co.id",
    createdBy: "Dedi Setiawan, S.T.",
  });
  technicalEvaluations.push({
    id: randomUUID(),
    uspkId: p7UspkId,
    projectId: p7Id,
    evaluatorEmail: "budi.santoso@perkebunan.co.id",
    evaluatorName: "Budi Santoso, S.T.",
    evaluatorJabatan: "Manager Estate",
    evaluationDate: addDays(today, -69),
    result: "RECOMMENDED",
    score: 83,
    rekomendasi: "Lolos evaluasi teknis konstruksi bendung.",
    notes: "Menyediakan sheet pile sementara untuk pekerjaan pengeringan lokasi bendung.",
  });
  spks.push({
    id: p7SpkId,
    uspkId: p7UspkId,
    projectId: p7Id,
    workItemId: p7WiPhys,
    spkNumber: `SPK-${year}-006`,
    supplierCode: "VND-0012",
    targetVolume: 1000,
    unit: "Meter",
    value: 394_000_000,
    startDate: addDays(today, -65),
    endDate: addDays(today, -6),
    status: "ACTIVE",
    releasedAt: addDays(today, -66),
    notes: "Pekerjaan melewati kontrak awal; adendum waktu diajukan dan menunggu persetujuan.",
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
    createdBy: "Siti Rahmawati, S.E.",
  });
  progressLogs.push(
    {
      id: randomUUID(),
      projectId: p7Id,
      workItemId: p7WiPhys,
      spkId: p7SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -12),
      activity: "Pengecoran lantai kerja bendung dan dinding saluran segmen STA 0+350.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 100,
      actualVolume: 50,
      targetVolume: 1000,
      remainingVolume: 620,
      cumulativeVolume: 380,
      unit: "Meter",
      progressPercent: 38,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 12,
      weather: "Hujan",
      notes: "Stok semen di lokasi tinggal 20 sak sehingga pekerjaan dinding tertahan.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      workItemId: p7WiPhys,
      spkId: p7SpkId,
      periodType: "DAILY",
      logDate: addDays(today, -3),
      activity: "Pemasangan perancah sayap bendung dan galian saluran STA 0+380 s/d STA 0+430.",
      period: null,
      startDate: null,
      endDate: null,
      plannedVolume: 120,
      actualVolume: 50,
      targetVolume: 1000,
      remainingVolume: 570,
      cumulativeVolume: 430,
      unit: "Meter",
      progressPercent: 43,
      plannedProgress: null,
      actualProgress: null,
      variance: null,
      achievement: null,
      manpower: 14,
      weather: "Berawan",
      notes: "Menunggu konfirmasi pengiriman sisa PO-007 dan terbitnya PO untuk PR-007.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      workItemId: p7WiPhys,
      spkId: p7SpkId,
      periodType: "WEEKLY",
      logDate: addDays(today, -3),
      activity: "Evaluasi mingguan keterlambatan kritis bendung intake.",
      period: "Minggu ke-9",
      startDate: addDays(today, -10),
      endDate: addDays(today, -3),
      plannedVolume: 150,
      actualVolume: 50,
      targetVolume: 1000,
      remainingVolume: 570,
      cumulativeVolume: 430,
      unit: "Meter",
      progressPercent: 43,
      plannedProgress: 65,
      actualProgress: 43,
      variance: -22,
      achievement: 66,
      manpower: 14,
      weather: "Hujan",
      notes: "Status EWS Critical: deviasi progres -22% dan target selesai telah terlewati.",
      createdByEmail: "dedi.setiawan@perkebunan.co.id",
    }
  );
  comments.push(
    {
      id: randomUUID(),
      projectId: p7Id,
      userEmail: "dedi.setiawan@perkebunan.co.id",
      userName: "Dedi Setiawan, S.T.",
      userRole: "Estate Engineer",
      content: "Pekerjaan konstruksi terhambat karena sisa semen pada PO-007 belum masuk dan PR-007 batu belah belum terbit PO. Usulan perpanjangan waktu 3 minggu sudah diunggah.",
      createdAt: addDays(today, -3),
    },
    {
      id: randomUUID(),
      projectId: p7Id,
      userEmail: "raden.haryo@perkebunan.co.id",
      userName: "Dr. Raden Haryo, M.M.",
      userRole: "Regional Head / Approver AFCE",
      content: "Segera lakukan rapat eskalasi bersama Procurement HO dan kontraktor besok pagi untuk menetapkan komitmen jadwal percepatan.",
      createdAt: addDays(today, -1),
    }
  );
  notifications.push(
    {
      id: randomUUID(),
      userEmail: "dedi.setiawan@perkebunan.co.id",
      type: "LATE_PROJECT",
      title: `Peringatan Kritis Keterlambatan: ${p7Name}`,
      message: `Proyek ${p7Code} telah melewati target selesai dan mengalami deviasi +19 hari. Lakukan koordinasi percepatan segera.`,
      isRead: false,
      linkUrl: `/workspace/${p7Id}/execution?tab=schedule`,
      projectId: p7Id,
      projectCode: p7Code,
      projectName: p7Name,
      priority: "critical",
      createdAt: today,
    },
    {
      id: randomUUID(),
      userEmail: "admin@perkebunan.co.id",
      type: "LATE_PROJECT",
      title: `Deadline Material PO-${year}-007 Terlewati`,
      message: `Pengiriman material PO-${year}-007 pada proyek ${p7Code} telah melewati target tiba sejak 10 hari lalu (baru 40%).`,
      isRead: false,
      linkUrl: `/workspace/${p7Id}/procurement?section=po`,
      projectId: p7Id,
      projectCode: p7Code,
      projectName: p7Name,
      priority: "critical",
      createdAt: today,
    }
  );

  // =========================================================================
  // PROYEK 8: PLANNED | EWS Normal | AFCE PENDING_APPROVAL Level 2 | Kebun Ngabang (Kalbar)
  // =========================================================================
  const p8Id = randomUUID();
  const p8Code = `PRJ-${year}-008`;
  const p8Name = "Peningkatan Jalan Koleksi & Pembuatan Gorong-gorong Afdeling II";
  projects.push({
    id: p8Id,
    projectCode: p8Code,
    name: p8Name,
    description:
      "Peningkatan akses jalan koleksi sepanjang 1.000 meter dan pemasangan 10 titik gorong-gorong HDPE di Blok B-02 Kebun Ngabang.",
    picEmail: "siti.rahmawati@perkebunan.co.id",
    status: "PLANNED",
    projectType: "Combined",
    procurementType: "Tender",
    regionCode: "REG-03",
    companyCode: "PTPN4",
    locationCode: "KBN-NGB",
    locationCodes: ["KBN-NGB"],
    blockCode: "BLK-NGB-B02",
    blockCodes: ["BLK-NGB-B02"],
    categoryCode: "CAT-JLN",
    baselineStartDate: addDays(today, 7),
    baselineEndDate: addDays(today, 67),
    targetEndDate: addDays(today, 67),
    actualStartDate: null,
    actualEndDate: null,
    durationDays: 60,
    scheduleVarianceDays: 0,
    progressPercent: 0,
    ewsStatus: "Normal",
    unitCount: 1000,
    poDeadlineDate: addDays(today, 14),
    materialDeadlineDate: addDays(today, 30),
    monthlyRiskStatus: "On Track",
    reportNotes: "Menunggu pencatatan persetujuan AFCE Level 2 (Estate Manager) dan Level 3 (GEM) berdasarkan dokumen SAP.",
  });

  boqItems.push(
    {
      id: randomUUID(),
      projectId: p8Id,
      itemCode: "BOQ-01",
      name: "Batu Sirtu Base Course Grade A",
      volume: 500,
      unit: "M3",
      unitPrice: 195_000,
      totalPrice: 97_500_000,
      weight: 39.80,
      status: "Draft",
    },
    {
      id: randomUUID(),
      projectId: p8Id,
      itemCode: "BOQ-02",
      name: "Pipa Corrugated HDPE Dia. 600mm",
      volume: 10,
      unit: "Batang (6m)",
      unitPrice: 3_850_000,
      totalPrice: 38_500_000,
      weight: 15.71,
      status: "Draft",
    },
    {
      id: randomUUID(),
      projectId: p8Id,
      itemCode: "BOQ-03",
      name: "Jasa Pembentukan Jalan Koleksi & Pasang Gorong-gorong",
      volume: 1000,
      unit: "Meter",
      unitPrice: 109_000,
      totalPrice: 109_000_000,
      weight: 44.49,
      status: "Draft",
    }
  );

  const p8AfceId = randomUUID();
  const p8SapDoc = `SAP-AFCE-${year}008`;
  const p8Codes = getTierLevelsForAmount(245_000_000);
  afces.push({
    id: p8AfceId,
    projectId: p8Id,
    afceNumber: `AFCE-${year}-008`,
    amount: 245_000_000,
    status: "PENDING_APPROVAL",
    sapDocNumber: p8SapDoc,
    sapReference: `SAP-REF-AFCE-${year}-008`,
    currentLevel: 2,
    requiredLevels: p8Codes.length,
    currentApproverRole: APPROVAL_LEVEL_LABELS[p8Codes[1] || "EM"] || "Estate Manager",
    submittedAt: addDays(today, -3),
    approvedAt: null,
    createdByEmail: "siti.rahmawati@perkebunan.co.id",
  });

  const p8Level1Id = randomUUID();
  const p8Level2Id = randomUUID();
  const p8Level3Id = randomUUID();
  afceLevels.push(
    {
      id: p8Level1Id,
      afceId: p8AfceId,
      level: 1,
      code: p8Codes[0] || "WM",
      label: APPROVAL_LEVEL_LABELS[p8Codes[0] || "WM"] || "Water Management",
      isRequired: true,
      status: "Approved",
      approverName: "Budi Santoso, S.T.",
      approverJabatan: "Water Management",
      decidedAt: addDays(today, -2),
      note: "Verifikasi teknis kebutuhan drainase dan elevasi gorong-gorong telah sesuai.",
      sapDocNumber: p8SapDoc,
    },
    {
      id: p8Level2Id,
      afceId: p8AfceId,
      level: 2,
      code: p8Codes[1] || "EM",
      label: APPROVAL_LEVEL_LABELS[p8Codes[1] || "EM"] || "Estate Manager",
      isRequired: true,
      status: "Pending",
      approverName: null,
      approverJabatan: "Estate Manager",
      decidedAt: null,
      note: null,
      sapDocNumber: null,
    },
    {
      id: p8Level3Id,
      afceId: p8AfceId,
      level: 3,
      code: p8Codes[2] || "GEM",
      label: APPROVAL_LEVEL_LABELS[p8Codes[2] || "GEM"] || "General Estate Manager",
      isRequired: true,
      status: "Waiting",
      approverName: null,
      approverJabatan: "General Estate Manager",
      decidedAt: null,
      note: null,
      sapDocNumber: null,
    }
  );
  afceRecords.push(
    {
      id: randomUUID(),
      afceId: p8AfceId,
      matrixLevelId: null,
      approverName: "Siti Rahmawati, S.E.",
      approverRole: "PIC",
      approverJabatan: "Procurement Officer",
      action: "Submit",
      timestamp: addDays(today, -3),
      approvalDate: addDays(today, -3),
      note: "Pengajuan awal dokumen AFCE peningkatan jalan koleksi Blok B-02.",
      previousStatus: "DRAFT",
      newStatus: "PENDING_APPROVAL",
      sapDocNumber: p8SapDoc,
      recordedByEmail: "siti.rahmawati@perkebunan.co.id",
    },
    {
      id: randomUUID(),
      afceId: p8AfceId,
      matrixLevelId: p8Level1Id,
      approverName: "Budi Santoso, S.T.",
      approverRole: "PIC",
      approverJabatan: "Water Management",
      action: "Approve",
      timestamp: addDays(today, -2),
      approvalDate: addDays(today, -2),
      note: "Disetujui pada level Water Management sesuai nomor dokumen SAP.",
      previousStatus: "PENDING_APPROVAL",
      newStatus: "PENDING_APPROVAL",
      sapDocNumber: p8SapDoc,
      recordedByEmail: "budi.santoso@perkebunan.co.id",
    }
  );

  workItems.push(
    {
      id: randomUUID(),
      projectId: p8Id,
      name: "Pengadaan Batu Sirtu & Pipa HDPE Crossing",
      type: "Material",
      weight: 45,
      startDate: addDays(today, 7),
      endDate: addDays(today, 30),
      procurementType: "Purchase",
      progressMode: "Weekly",
      progress: 0,
      status: "PLANNED",
      phase: "Supporting Materials",
      notes: "Siap diajukan PR setelah AFCE disetujui penuh.",
      unitCount: 500,
      unitLabel: "M3",
      poDeadlineDate: addDays(today, 14),
      materialDeadlineDate: addDays(today, 30),
      monthlyRiskStatus: "On Track",
      reportNotes: "Menunggu finalisasi otorisasi AFCE.",
    },
    {
      id: randomUUID(),
      projectId: p8Id,
      name: "Pembentukan Badan Jalan & Instalasi Gorong-gorong",
      type: "Physical",
      weight: 55,
      startDate: addDays(today, 14),
      endDate: addDays(today, 67),
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 0,
      status: "PLANNED",
      phase: "Physical Execution",
      notes: "Pelaksanaan fisik dimulai setelah penerbitan SPK.",
      unitCount: 1000,
      unitLabel: "Meter",
      poDeadlineDate: null,
      materialDeadlineDate: null,
      monthlyRiskStatus: "On Track",
      reportNotes: "Tahap persiapan administrasi.",
    }
  );
  comments.push({
    id: randomUUID(),
    projectId: p8Id,
    userEmail: "siti.rahmawati@perkebunan.co.id",
    userName: "Siti Rahmawati, S.E.",
    userRole: "Procurement Officer",
    content: "Persetujuan SAP Level 1 (Water Management) sudah tercatat. Menunggu pencatatan approval Level 2 (Estate Manager) agar pengadaan dapat dibuka.",
    createdAt: addDays(today, -1),
  });
  notifications.push({
    id: randomUUID(),
    userEmail: "siti.rahmawati@perkebunan.co.id",
    type: "PENDING_APPROVAL",
    title: `Approval AFCE Menunggu: AFCE-${year}-008`,
    message: `Dokumen AFCE-${year}-008 untuk proyek ${p8Name} memerlukan pencatatan persetujuan Level 2 (Estate Manager).`,
    isRead: false,
    linkUrl: `/workspace/${p8Id}/afce`,
    projectId: p8Id,
    projectCode: p8Code,
    projectName: p8Name,
    priority: "warning",
    createdAt: today,
  });

  return {
    year,
    today,
    projects,
    workItems,
    boqItems,
    revisions,
    afces,
    afceLevels,
    afceRecords,
    prs,
    vendorEvaluations,
    pos,
    poItems,
    grs,
    goodsHandovers,
    uspks,
    technicalEvaluations,
    spks,
    serviceHandovers,
    progressLogs,
    comments,
    notifications,
  };
}

/**
 * Menyinkronkan Master Data standar, membersihkan transaksi proyek lama,
 * dan mengisi 8 proyek demo lengkap ke basis data PostgreSQL secara transaksional.
 */
export async function seedDemoProjectsWithClient(
  client: PrismaClient,
  options?: { triggeredByUserId?: string; baseDate?: Date }
): Promise<DemoSeedSummary> {
  await syncStandardMasterData(client, options?.triggeredByUserId);

  const [users, regions, companies, locations, blocks, suppliers, categories] = await Promise.all([
    client.user.findMany({ select: { id: true, email: true, name: true } }),
    client.region.findMany({ select: { id: true, code: true, name: true } }),
    client.company.findMany({ select: { id: true, code: true, name: true } }),
    client.estateLocation.findMany({ select: { id: true, code: true, name: true } }),
    client.estateBlock.findMany({ select: { id: true, code: true, estateId: true } }),
    client.supplier.findMany({ select: { id: true, code: true, name: true } }),
    client.projectCategoryItem.findMany({ select: { id: true, code: true, name: true } }),
  ]);

  const userByEmail = new Map(users.map((u) => [u.email, u]));

  function createMasterResolver<T extends { id: string; code: string }>(
    dbItems: T[],
    initialItems: Array<{ id: string; code: string }>
  ): (code: string) => T | undefined {
    const byCode = new Map(dbItems.map((item) => [item.code, item]));
    const byId = new Map(dbItems.map((item) => [item.id, item]));
    const defaultIdByCode = new Map(initialItems.map((item) => [item.code, item.id]));
    return (code: string) => byCode.get(code) ?? byId.get(defaultIdByCode.get(code) ?? "");
  }

  const resolveRegion = createMasterResolver(regions, INITIAL_REGIONS);
  const resolveCompany = createMasterResolver(companies, INITIAL_COMPANIES);
  const resolveLocation = createMasterResolver(locations, INITIAL_LOCATIONS);
  const resolveBlock = createMasterResolver(blocks, INITIAL_BLOCKS);
  const resolveSupplier = createMasterResolver(suppliers, INITIAL_SUPPLIERS);
  const resolveCategory = createMasterResolver(categories, INITIAL_PROJECT_CATEGORIES);

  const fallbackUserId = options?.triggeredByUserId || users[0]?.id;
  const resolveUserId = (email: string): string | null =>
    userByEmail.get(email)?.id ?? fallbackUserId ?? null;

  const payload = buildDemoSeedPayload(options?.baseDate ?? new Date());

  await client.$transaction(
    async (tx) => {
      await deleteAllTransactionTablesTx(tx);

      await tx.project.createMany({
        data: payload.projects.map((p) => {
          const region = resolveRegion(p.regionCode);
          const company = resolveCompany(p.companyCode);
          const location = resolveLocation(p.locationCode);
          const resolvedLocations = p.locationCodes
            .map((code) => resolveLocation(code))
            .filter((item): item is NonNullable<typeof item> => Boolean(item));
          const block = resolveBlock(p.blockCode);
          const resolvedBlocks = p.blockCodes
            .map((code) => resolveBlock(code))
            .filter((item): item is NonNullable<typeof item> => Boolean(item));
          const category = resolveCategory(p.categoryCode);
          const picId = resolveUserId(p.picEmail);

          return {
            id: p.id,
            projectCode: p.projectCode,
            name: p.name,
            description: p.description,
            picId,
            status: p.status,
            projectType: p.projectType,
            procurementType: p.procurementType,
            locationId: location?.id ?? null,
            locationName: location?.name ?? null,
            locationIds: resolvedLocations.map((l) => l.id),
            locationNames: resolvedLocations.map((l) => l.name),
            regionId: region?.id ?? null,
            regionName: region?.name ?? null,
            companyId: company?.id ?? null,
            companyName: company?.name ?? null,
            blockId: block?.id ?? null,
            blockCode: block?.code ?? p.blockCode,
            blockIds: resolvedBlocks.map((b) => b.id),
            blockCodes: resolvedBlocks.map((b) => b.code),
            projectCategoryId: category?.id ?? null,
            projectCategoryName: category?.name ?? null,
            baselineStartDate: p.baselineStartDate,
            baselineEndDate: p.baselineEndDate,
            targetEndDate: p.targetEndDate,
            actualStartDate: p.actualStartDate,
            actualEndDate: p.actualEndDate,
            durationDays: p.durationDays,
            scheduleVarianceDays: p.scheduleVarianceDays,
            progressPercent: p.progressPercent,
            ewsStatus: p.ewsStatus,
            unitCount: p.unitCount,
            poDeadlineDate: p.poDeadlineDate,
            materialDeadlineDate: p.materialDeadlineDate,
            monthlyRiskStatus: p.monthlyRiskStatus,
            reportNotes: p.reportNotes,
            createdById: picId,
          };
        }),
      });

      await tx.workItem.createMany({
        data: payload.workItems.map((wi) => ({
          id: wi.id,
          projectId: wi.projectId,
          name: wi.name,
          type: wi.type,
          weight: wi.weight,
          startDate: wi.startDate,
          endDate: wi.endDate,
          procurementType: wi.procurementType,
          progressMode: wi.progressMode,
          progress: wi.progress,
          status: wi.status,
          phase: wi.phase,
          notes: wi.notes,
          unitCount: wi.unitCount,
          unitLabel: wi.unitLabel,
          poDeadlineDate: wi.poDeadlineDate,
          materialDeadlineDate: wi.materialDeadlineDate,
          monthlyRiskStatus: wi.monthlyRiskStatus,
          reportNotes: wi.reportNotes,
        })),
      });

      await tx.boqItem.createMany({
        data: payload.boqItems.map((b) => ({
          id: b.id,
          projectId: b.projectId,
          itemCode: b.itemCode,
          name: b.name,
          volume: b.volume,
          unit: b.unit,
          unitPrice: b.unitPrice,
          totalPrice: b.totalPrice,
          weight: b.weight,
          status: b.status,
        })),
      });

      if (payload.revisions.length > 0) {
        await tx.scheduleRevision.createMany({
          data: payload.revisions.map((r) => ({
            id: r.id,
            projectId: r.projectId,
            revisionNumber: r.revisionNumber,
            previousEndDate: r.previousEndDate,
            newEndDate: r.newEndDate,
            extendedWeeks: r.extendedWeeks,
            reason: r.reason,
            revisedAt: r.revisedAt,
            approvalDate: r.approvalDate,
            approvedBy: r.approvedBy,
            revisedBy: r.revisedBy,
            approvalStatus: r.approvalStatus,
            attachmentName: r.attachmentName,
          })),
        });
      }

      await tx.afce.createMany({
        data: payload.afces.map((a) => ({
          id: a.id,
          projectId: a.projectId,
          afceNumber: a.afceNumber,
          amount: a.amount,
          status: a.status,
          sapDocNumber: a.sapDocNumber,
          sapReference: a.sapReference,
          currentLevel: a.currentLevel,
          requiredLevels: a.requiredLevels,
          currentApproverRole: a.currentApproverRole,
          submittedAt: a.submittedAt,
          approvedAt: a.approvedAt,
          createdById: resolveUserId(a.createdByEmail),
        })),
      });

      await tx.afceApprovalLevel.createMany({
        data: payload.afceLevels.map((lvl) => ({
          id: lvl.id,
          afceId: lvl.afceId,
          level: lvl.level,
          code: lvl.code,
          label: lvl.label,
          isRequired: lvl.isRequired,
          status: lvl.status,
          approverName: lvl.approverName,
          approverJabatan: lvl.approverJabatan,
          decidedAt: lvl.decidedAt,
          note: lvl.note,
          sapDocNumber: lvl.sapDocNumber,
        })),
      });

      await tx.afceApprovalRecord.createMany({
        data: payload.afceRecords.map((rec) => ({
          id: rec.id,
          afceId: rec.afceId,
          matrixLevelId: rec.matrixLevelId,
          approverName: rec.approverName,
          approverRole: rec.approverRole,
          approverJabatan: rec.approverJabatan,
          action: rec.action,
          timestamp: rec.timestamp,
          approvalDate: rec.approvalDate,
          note: rec.note,
          previousStatus: rec.previousStatus,
          newStatus: rec.newStatus,
          sapDocNumber: rec.sapDocNumber,
          recordedById: resolveUserId(rec.recordedByEmail),
        })),
      });

      if (payload.prs.length > 0) {
        await tx.purchaseRequisition.createMany({
          data: payload.prs.map((pr) => ({
            id: pr.id,
            afceId: pr.afceId,
            projectId: pr.projectId,
            workItemId: pr.workItemId,
            prNumber: pr.prNumber,
            sapPrNumber: pr.sapPrNumber,
            prType: pr.prType,
            description: pr.description,
            status: pr.status,
            releaseDate: pr.releaseDate,
            poDeadlineDate: pr.poDeadlineDate,
            createdById: resolveUserId(pr.createdByEmail),
          })),
        });
      }

      if (payload.vendorEvaluations.length > 0) {
        await tx.vendorEvaluation.createMany({
          data: payload.vendorEvaluations.map((ev) => {
            const sup = resolveSupplier(ev.supplierCode);
            return {
              id: ev.id,
              prId: ev.prId,
              projectId: ev.projectId,
              supplierId: sup?.id ?? null,
              supplierName: sup?.name ?? ev.supplierCode,
              evaluatorId: resolveUserId(ev.evaluatorEmail),
              evaluatorName: ev.evaluatorName,
              evaluatorJabatan: ev.evaluatorJabatan,
              evaluationDate: ev.evaluationDate,
              result: ev.result,
              score: ev.score,
              notes: ev.notes,
            };
          }),
        });
      }

      if (payload.pos.length > 0) {
        await tx.purchaseOrder.createMany({
          data: payload.pos.map((po) => {
            const sup = resolveSupplier(po.supplierCode);
            return {
              id: po.id,
              prId: po.prId,
              projectId: po.projectId,
              workItemId: po.workItemId,
              poNumber: po.poNumber,
              supplierId: sup?.id ?? null,
              supplierName: sup?.name ?? po.supplierCode,
              poDate: po.poDate,
              releaseDate: po.releaseDate,
              materialDeadlineDate: po.materialDeadlineDate,
              poValue: po.poValue,
              status: po.status,
              receiptProgressPercent: po.receiptProgressPercent,
              createdById: resolveUserId(po.createdByEmail),
            };
          }),
        });
      }

      if (payload.poItems.length > 0) {
        await tx.poItem.createMany({
          data: payload.poItems.map((item) => ({
            id: item.id,
            poId: item.poId,
            materialName: item.materialName,
            sapMaterialCode: item.sapMaterialCode,
            volume: item.volume,
            unit: item.unit,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
            receivedVolume: item.receivedVolume,
            remainingVolume: item.remainingVolume,
            status: item.status,
          })),
        });
      }

      if (payload.grs.length > 0) {
        await tx.goodsReceipt.createMany({
          data: payload.grs.map((gr) => ({
            id: gr.id,
            grNumber: gr.grNumber,
            poId: gr.poId,
            itemId: gr.itemId,
            materialName: gr.materialName,
            receiptDate: gr.receiptDate,
            receivedVolume: gr.receivedVolume,
            unit: gr.unit,
            notes: gr.notes,
            recordedById: resolveUserId(gr.recordedByEmail),
            recordedByName: gr.recordedByName,
          })),
        });
      }

      if (payload.goodsHandovers.length > 0) {
        await tx.goodsHandover.createMany({
          data: payload.goodsHandovers.map((gh) => {
            const sup = resolveSupplier(gh.supplierCode);
            return {
              id: gh.id,
              handoverNumber: gh.handoverNumber,
              poId: gh.poId,
              projectId: gh.projectId,
              supplierId: sup?.id ?? null,
              supplierName: sup?.name ?? gh.supplierCode,
              handoverDate: gh.handoverDate,
              receiverName: gh.receiverName,
              receiverJabatan: gh.receiverJabatan,
              giverName: gh.giverName,
              giverCompany: gh.giverCompany,
              notes: gh.notes,
              status: gh.status,
              attachmentName: gh.attachmentName,
              createdById: resolveUserId(gh.createdByEmail),
            };
          }),
        });
      }

      if (payload.uspks.length > 0) {
        await tx.uspk.createMany({
          data: payload.uspks.map((u) => {
            const sup = resolveSupplier(u.supplierCode);
            return {
              id: u.id,
              afceId: u.afceId,
              projectId: u.projectId,
              workItemId: u.workItemId,
              uspkNumber: u.uspkNumber,
              vendorName: sup?.name ?? u.supplierCode,
              vendorId: sup?.id ?? null,
              scope: u.scope,
              targetVolume: u.targetVolume,
              unit: u.unit,
              value: u.value,
              startDate: u.startDate,
              endDate: u.endDate,
              status: u.status,
              submittedAt: u.submittedAt,
              decidedAt: u.decidedAt,
              createdById: resolveUserId(u.createdByEmail),
              createdBy: u.createdBy,
            };
          }),
        });
      }

      if (payload.technicalEvaluations.length > 0) {
        await tx.technicalEvaluation.createMany({
          data: payload.technicalEvaluations.map((te) => ({
            id: te.id,
            uspkId: te.uspkId,
            projectId: te.projectId,
            evaluatorId: resolveUserId(te.evaluatorEmail),
            evaluatorName: te.evaluatorName,
            evaluatorJabatan: te.evaluatorJabatan,
            evaluationDate: te.evaluationDate,
            result: te.result,
            score: te.score,
            rekomendasi: te.rekomendasi,
            notes: te.notes,
          })),
        });
      }

      if (payload.spks.length > 0) {
        await tx.spk.createMany({
          data: payload.spks.map((spk) => {
            const sup = resolveSupplier(spk.supplierCode);
            return {
              id: spk.id,
              uspkId: spk.uspkId,
              projectId: spk.projectId,
              workItemId: spk.workItemId,
              spkNumber: spk.spkNumber,
              vendorName: sup?.name ?? spk.supplierCode,
              vendorId: sup?.id ?? null,
              targetVolume: spk.targetVolume,
              unit: spk.unit,
              value: spk.value,
              startDate: spk.startDate,
              endDate: spk.endDate,
              status: spk.status,
              releasedAt: spk.releasedAt,
              notes: spk.notes,
              createdById: resolveUserId(spk.createdByEmail),
              createdBy: spk.createdBy,
            };
          }),
        });
      }

      if (payload.serviceHandovers.length > 0) {
        await tx.serviceHandover.createMany({
          data: payload.serviceHandovers.map((sh) => ({
            id: sh.id,
            handoverNumber: sh.handoverNumber,
            spkId: sh.spkId,
            projectId: sh.projectId,
            handoverType: sh.handoverType,
            handoverDate: sh.handoverDate,
            retentionEndDate: sh.retentionEndDate,
            receiverName: sh.receiverName,
            receiverJabatan: sh.receiverJabatan,
            giverName: sh.giverName,
            giverCompany: sh.giverCompany,
            status: sh.status,
            notes: sh.notes,
            attachmentName: sh.attachmentName,
            createdById: resolveUserId(sh.createdByEmail),
          })),
        });
      }

      if (payload.progressLogs.length > 0) {
        await tx.progressLog.createMany({
          data: payload.progressLogs.map((log) => ({
            id: log.id,
            projectId: log.projectId,
            workItemId: log.workItemId,
            spkId: log.spkId,
            periodType: log.periodType,
            logDate: log.logDate,
            activity: log.activity,
            period: log.period,
            startDate: log.startDate,
            endDate: log.endDate,
            plannedVolume: log.plannedVolume,
            actualVolume: log.actualVolume,
            targetVolume: log.targetVolume,
            remainingVolume: log.remainingVolume,
            cumulativeVolume: log.cumulativeVolume,
            unit: log.unit,
            progressPercent: log.progressPercent,
            plannedProgress: log.plannedProgress,
            actualProgress: log.actualProgress,
            variance: log.variance,
            achievement: log.achievement,
            manpower: log.manpower,
            weather: log.weather,
            notes: log.notes,
            createdById: resolveUserId(log.createdByEmail),
          })),
        });
      }

      if (payload.comments.length > 0) {
        await tx.projectComment.createMany({
          data: payload.comments
            .map((c) => {
              const userId = resolveUserId(c.userEmail);
              if (!userId) return null;
              return {
                id: c.id,
                projectId: c.projectId,
                userId,
                userName: c.userName,
                userRole: c.userRole,
                content: c.content,
                createdAt: c.createdAt,
              };
            })
            .filter((item): item is NonNullable<typeof item> => Boolean(item)),
        });
      }

      if (payload.notifications.length > 0) {
        await tx.notification.createMany({
          data: payload.notifications
            .map((n) => {
              const userId = resolveUserId(n.userEmail);
              if (!userId) return null;
              return {
                id: n.id,
                userId,
                type: n.type,
                title: n.title,
                message: n.message,
                isRead: n.isRead,
                linkUrl: n.linkUrl,
                projectId: n.projectId,
                projectCode: n.projectCode,
                projectName: n.projectName,
                priority: n.priority,
                createdAt: n.createdAt,
              };
            })
            .filter((item): item is NonNullable<typeof item> => Boolean(item)),
        });
      }
    },
    { maxWait: 10000, timeout: 45000 }
  );

  return {
    projects: payload.projects.length,
    workItems: payload.workItems.length,
    boqItems: payload.boqItems.length,
    revisions: payload.revisions.length,
    afces: payload.afces.length,
    prs: payload.prs.length,
    vendorEvaluations: payload.vendorEvaluations.length,
    pos: payload.pos.length,
    grs: payload.grs.length,
    goodsHandovers: payload.goodsHandovers.length,
    uspks: payload.uspks.length,
    technicalEvaluations: payload.technicalEvaluations.length,
    spks: payload.spks.length,
    serviceHandovers: payload.serviceHandovers.length,
    progressLogs: payload.progressLogs.length,
    comments: payload.comments.length,
    notifications: payload.notifications.length,
  };
}
