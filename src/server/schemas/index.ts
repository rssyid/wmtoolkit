import { z } from "zod";
import { isGoogleDriveUrl } from "@/lib/storage-utils";

const APPROVAL_LEVEL_ENUM = z.enum([
  "WM",
  "EM",
  "GEM",
  "RH",
  "PH",
  "MCA",
  "CFO",
  "COO",
  "Chairman",
]);

export function isSafeHttpOrInternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith("/api/files/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSafeAvatarUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 350_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname === "api.dicebear.com";
  } catch {
    return false;
  }
}

export function isSafeInternalPath(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return /^\/(?!\/|\\)/.test(trimmed);
}

const optionalSafeUrlSchema = z
  .string()
  .optional()
  .nullable()
  .refine((v) => !v || isSafeHttpOrInternalUrl(v), {
    message: "URL harus memakai protokol https:// atau rute /api/files/.",
  });

export const WorkItemInputSchema = z.object({
  id: z.string().optional(),
  projectId: z.string().optional(),
  name: z.string().min(2, "Nama item pekerjaan minimal 2 karakter."),
  type: z.enum(["Physical", "Material"]).default("Physical"),
  weight: z.number().min(0).max(100).default(0),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  procurementType: z.string().default("Tender"),
  progressMode: z.enum(["Daily", "Weekly"]).default("Daily"),
  progress: z.number().min(0).max(100).default(0),
  status: z.enum(["Planned", "In Progress", "On Hold", "Completed", "Cancelled"]).default("Planned"),
  phase: z.enum(["Tender", "Physical Execution", "Supporting Materials"]).default("Physical Execution"),
  notes: z.string().optional().nullable(),
  unitCount: z.number().nonnegative("Jumlah tidak boleh kurang dari 0.").nullable().optional(),
  unitLabel: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
  poDeadlineDate: z.string().nullable().optional(),
  materialDeadlineDate: z.string().nullable().optional(),
  monthlyRiskStatus: z.enum(["Done", "On Track", "WIP", "Delay", "Postpone"]).nullable().optional(),
  reportNotes: z.string().max(2000, "Keterangan maksimal 2.000 karakter.").nullable().optional(),
  locationId: z.string().nullable().optional(),
  plannedVolume: z.number().nonnegative("Target volume tidak boleh kurang dari 0.").nullable().optional(),
  unit: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
});

export const UpdateWorkItemSchema = WorkItemInputSchema.partial();

export const BoqItemInputSchema = z.object({
  id: z.string().optional(),
  itemCode: z.string().min(1, "Kode item BOQ wajib diisi.").default("ITEM-001"),
  name: z.string().min(2, "Nama item BOQ minimal 2 karakter."),
  volume: z.number().nonnegative("Volume tidak boleh kurang dari 0."),
  unit: z.string().min(1, "Satuan wajib diisi.").default("Unit"),
  unitPrice: z.number().nonnegative("Harga satuan tidak boleh kurang dari 0."),
  totalPrice: z.number().nonnegative("Total harga tidak boleh kurang dari 0."),
  weight: z.number().min(0).max(100).default(0),
  status: z.enum(["Draft", "Approved", "In Progress", "Completed"]).default("Draft"),
});

export const UpdateBoqItemSchema = BoqItemInputSchema.partial();

export const ScheduleMatrixCellSchema = z.object({
  type: z.enum(["plan", "revised", "extended-revised", "this-week-revised", "empty"]),
  symbol: z.enum(["#", "DONE", "\u2713"]).nullable().optional(),
  note: z.string().optional(),
  manual: z.boolean().optional(),
});

export const ScheduleMatrixTaskSchema = z.object({
  id: z.string(),
  workItemId: z.string().optional(),
  code: z.string(),
  name: z.string(),
  planStartDate: z.string(),
  planEndDate: z.string(),
  status: z.enum(["Planned", "In Progress", "On Hold", "Completed", "Cancelled"]).optional(),
  progress: z.number().min(0).max(100).optional(),
  sourceHint: z.string().optional(),
  cells: z.record(z.string(), ScheduleMatrixCellSchema),
});

export const ScheduleMatrixGroupSchema = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  tasks: z.array(ScheduleMatrixTaskSchema),
});

export const ScheduleRevisionSchema = z.object({
  revisionNumber: z.number(),
  previousEndDate: z.string(),
  newEndDate: z.string(),
  extendedWeeks: z.number(),
  reason: z.string().min(5, "Alasan revisi jadwal minimal 5 karakter."),
  revisedAt: z.string(),
  approvalDate: z.string().optional(),
  approvedBy: z.string().optional(),
  revisedBy: z.string().min(2, "Nama pengaju revisi minimal 2 karakter."),
  approvalStatus: z.enum(["Approved", "Pending Approval"]).default("Approved"),
  attachmentName: z.string().optional(),
});

export const CreateProjectSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(3, "Kode proyek minimal 3 karakter."),
  name: z.string().min(5, "Nama proyek minimal 5 karakter."),
  description: z.string().optional(),
  picId: z.string().optional(),
  status: z.enum(["Planned", "In Progress", "On Hold", "Completed", "Cancelled"]).default("Planned"),
  projectType: z.string().default("Physical Work"),
  procurementType: z.string().default("Tender"),
  locationId: z.string().optional(),
  locationName: z.string().optional(),
  locationIds: z.array(z.string()).optional(),
  locationNames: z.array(z.string()).optional(),
  regionId: z.string().optional(),
  regionName: z.string().optional(),
  companyId: z.string().optional(),
  companyName: z.string().optional(),
  blockId: z.string().optional(),
  blockCode: z.string().optional(),
  blockIds: z.array(z.string()).optional(),
  blockCodes: z.array(z.string()).optional(),
  projectCategoryId: z.string().optional(),
  projectCategoryName: z.string().optional(),
  afceId: z.string().optional(),
  afceNumber: z.string().optional(),
  afceValue: z.number().optional(),
  afceStatus: z.enum(["Draft", "Pending Approval"]).optional(),
  sapDocNumber: z.string().optional(),
  baselineStartDate: z.string(),
  baselineEndDate: z.string(),
  targetEndDate: z.string(),
  durationDays: z.number().default(0),
  progress: z.number().min(0).max(100).default(0),
  ewsStatus: z.enum(["Normal", "Warning", "Critical"]).default("Normal"),
  workItems: z.array(WorkItemInputSchema).optional(),
  surveyAndBoq: z.array(BoqItemInputSchema).optional(),
  revisions: z.array(ScheduleRevisionSchema).optional(),
  scheduleMatrix: z.array(ScheduleMatrixGroupSchema).optional(),
  unitCount: z.number().int().nonnegative("Jumlah unit tidak boleh kurang dari 0.").nullable().optional(),
  poDeadlineDate: z.string().nullable().optional(),
  materialDeadlineDate: z.string().nullable().optional(),
  monthlyRiskStatus: z.enum(["Done", "On Track", "WIP", "Delay", "Postpone"]).nullable().optional(),
  reportNotes: z.string().max(2000, "Keterangan maksimal 2.000 karakter.").nullable().optional(),
  weeklyOutlook: z.enum(["Selesai", "On Target", "Potensi Carry Forward"]).nullable().optional(),
  reportUom: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
  reportVolume: z.number().nonnegative("Volume item kerja tidak boleh kurang dari 0.").nullable().optional(),
  needsAttention: z.boolean().optional(),
  weeklyIssue: z.string().max(2000, "Uraian kendala maksimal 2.000 karakter.").nullable().optional(),
  correctiveAction: z.string().max(3000, "Tindakan perbaikan maksimal 3.000 karakter.").nullable().optional(),
});

export const UpdateProjectSchema = CreateProjectSchema.omit({ progress: true }).partial();

export const CloseProjectSchema = z.object({
  actualEndDate: z.string().min(1, "Tanggal selesai aktual wajib diisi."),
  closingNotes: z.string().max(2000).optional(),
  forceClose: z.boolean().optional().default(false),
});

export const CreateAfceSchema = z.object({
  projectId: z.string().min(1),
  afceNumber: z.string().min(3, "Nomor AFCE minimal 3 karakter."),
  value: z.number().positive("Nilai anggaran AFCE harus lebih dari 0."),
  status: z.enum(["Draft", "Pending Approval"]).default("Pending Approval"),
  sapDocNumber: z.string().optional().nullable(),
  sapReference: z.string().optional().nullable(),
  sapScreenshotPlaceholder: optionalSafeUrlSchema,
});

export const ProcessAfceActionSchema = z.object({
  afceId: z.string().min(1),
  action: z.enum(["Approve", "Revise", "Reject"]),
  note: z.string().default(""),
  approverName: z.string().min(2, "Nama penyetuju minimal 2 karakter."),
  approverRole: z.string().min(1),
  approverJabatan: z.string().optional(),
  approvalDate: z.string().optional(),
  sapDocNumber: z.string().optional(),
  sapEvidenceUrl: optionalSafeUrlSchema.transform((v) => v ?? undefined),
  targetLevelIndex: z.number().int().nonnegative().optional(),
});

export const SubmitAfceApprovalSchema = z.object({
  afceId: z.string().min(1),
  note: z.string().default(""),
  submissionDate: z.string().optional(),
});

export const UpdateAfceSchema = z.object({
  afceNumber: z.string().min(3, "Nomor AFCE minimal 3 karakter.").optional(),
  value: z.number().positive("Nilai anggaran AFCE harus lebih dari 0.").optional(),
  sapDocNumber: z.string().optional().nullable(),
  sapReference: z.string().optional().nullable(),
  sapScreenshotUrl: optionalSafeUrlSchema,
  sapScreenshotPlaceholder: optionalSafeUrlSchema,
});

export const SyncAfceMatrixSchema = z.object({
  afceId: z.string().min(1),
  matrixLevels: z
    .array(
      z.object({
        level: z.number().int().positive(),
        code: z.string().min(1),
        label: z.string().min(1),
        isRequired: z.boolean().default(true),
        status: z.enum(["Approved", "Pending", "Waiting", "Rejected", "Need Revision"]).default("Waiting"),
        approverName: z.string().optional().nullable(),
        approverJabatan: z.string().optional().nullable(),
        decidedAt: z.string().optional().nullable(),
        note: z.string().optional().nullable(),
        sapDocNumber: z.string().optional().nullable(),
        sapEvidenceUrl: z.string().optional().nullable(),
      })
    )
    .optional(),
});

export const CreatePrSchema = z.object({
  prNumber: z.string().min(3, "Nomor PR minimal 3 karakter."),
  projectId: z.string().min(1),
  workItemId: z.string().optional(),
  releaseDate: z.string().min(1, "Tanggal rilis wajib diisi."),
  poDeadlineDate: z.string().nullable().optional(),
  prType: z.enum(["Material", "Service"]).default("Material"),
  description: z.string().min(3, "Uraian PR minimal 3 karakter."),
  status: z.enum(["Draft", "Released", "Closed", "Cancelled"]).default("Draft"),
  sapPrNumber: z.string().optional(),
  attachmentName: z.string().optional(),
});

export const UpdatePrSchema = z.object({
  prNumber: z.string().min(3, "Nomor PR minimal 3 karakter.").optional(),
  sapPrNumber: z.string().optional().nullable(),
  workItemId: z.string().optional().nullable(),
  releaseDate: z.string().optional(),
  poDeadlineDate: z.string().nullable().optional(),
  prType: z.enum(["Material", "Service"]).optional(),
  description: z.string().min(3, "Uraian PR minimal 3 karakter.").optional(),
  status: z.enum(["Draft", "Released", "Closed", "Cancelled"]).optional(),
  attachmentName: z.string().optional().nullable(),
});

export const CreateVendorEvaluationSchema = z.object({
  prId: z.string().min(1),
  prNumber: z.string().optional(),
  projectId: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().min(2, "Nama rekanan minimal 2 karakter."),
  evaluatorId: z.string().optional(),
  evaluatorName: z.string().min(2, "Nama evaluator minimal 2 karakter."),
  evaluatorJabatan: z.string().optional(),
  evaluationDate: z.string().min(1),
  result: z.enum(["RECOMMENDED", "NOT_RECOMMENDED"]),
  notes: z.string().min(3, "Catatan evaluasi minimal 3 karakter."),
  score: z.number().min(0).max(100).optional(),
  attachmentName: z.string().optional(),
});

export const PoItemInputSchema = z.object({
  materialName: z.string().min(1, "Nama material wajib diisi."),
  sapMaterialCode: z.string().optional(),
  volume: z.number().positive("Volume material harus lebih dari 0."),
  unit: z.string().min(1, "Satuan wajib diisi."),
  unitPrice: z.number().nonnegative("Harga satuan tidak boleh kurang dari 0."),
  totalPrice: z.number().nonnegative("Total harga tidak boleh kurang dari 0."),
  receivedVolume: z.number().nonnegative().default(0),
  remainingVolume: z.number().nonnegative().optional(),
  status: z.enum(["Ordered", "Partially Received", "Received", "Cancelled"]).default("Ordered"),
});

export const CreatePoSchema = z.object({
  poNumber: z.string().min(3, "Nomor PO minimal 3 karakter."),
  relatedPrId: z.string().min(1, "PR referensi wajib dipilih."),
  projectId: z.string().min(1),
  workItemId: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().min(2, "Nama rekanan minimal 2 karakter."),
  poDate: z.string().min(1),
  releaseDate: z.string().optional(),
  materialDeadlineDate: z.string().nullable().optional(),
  poValue: z.number().nonnegative("Nilai PO tidak boleh kurang dari 0."),
  status: z.enum(["Draft", "Released", "Closed", "Cancelled"]).default("Draft"),
  items: z.array(PoItemInputSchema).min(1, "PO minimal memiliki 1 item material."),
  attachmentName: z.string().optional(),
  overBudgetReason: z.string().max(1000).optional(),
});

export const UpdatePoSchema = z.object({
  poNumber: z.string().min(3, "Nomor PO minimal 3 karakter.").optional(),
  poDate: z.string().optional(),
  releaseDate: z.string().nullable().optional(),
  materialDeadlineDate: z.string().nullable().optional(),
  status: z.enum(["Draft", "Released", "Closed", "Cancelled"]).optional(),
  attachmentName: z.string().nullable().optional(),
});

export const CreateGoodsReceiptSchema = z.object({
  grNumber: z.string().min(3, "Nomor GR minimal 3 karakter."),
  poId: z.string().min(1),
  itemId: z.string().optional(),
  materialName: z.string().min(2, "Nama material minimal 2 karakter."),
  receiptDate: z.string().min(1),
  receivedVolume: z.number().positive("Volume diterima harus lebih dari 0."),
  unit: z.string().min(1),
  notes: z.string().optional(),
  attachmentName: z.string().optional(),
  recordedBy: z.string().min(2),
});

export const CreateGoodsHandoverSchema = z.object({
  handoverNumber: z.string().min(3, "Nomor BAST minimal 3 karakter."),
  poId: z.string().min(1),
  projectId: z.string().min(1),
  supplierId: z.string().optional(),
  supplierName: z.string().min(2),
  handoverDate: z.string().min(1),
  receiverName: z.string().min(2, "Nama penerima minimal 2 karakter."),
  receiverJabatan: z.string().optional(),
  giverName: z.string().min(2, "Nama penyerah minimal 2 karakter."),
  giverCompany: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(["PENDING", "COMPLETED"]).default("COMPLETED"),
  attachmentName: z.string().optional(),
});

export const UpdateGoodsHandoverSchema = z.object({
  handoverNumber: z.string().min(3).optional(),
  handoverDate: z.string().optional(),
  receiverName: z.string().min(2).optional(),
  receiverJabatan: z.string().optional().nullable(),
  giverName: z.string().min(2).optional(),
  giverCompany: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  status: z.enum(["PENDING", "COMPLETED"]).optional(),
  attachmentName: z.string().optional().nullable(),
});

export const CreateUspkSchema = z.object({
  afceId: z.string().optional(),
  projectId: z.string().min(1),
  workItemId: z.string().optional(),
  uspkNumber: z.string().min(3, "Nomor USPK minimal 3 karakter."),
  vendorName: z.string().min(2, "Nama rekanan jasa minimal 2 karakter."),
  vendorId: z.string().optional(),
  scope: z.string().min(5, "Uraian lingkup kerja minimal 5 karakter."),
  value: z.number().nonnegative("Nilai USPK tidak boleh kurang dari 0."),
  targetVolume: z.number().positive("Target volume harus lebih dari 0.").optional(),
  unit: z.string().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]).default("DRAFT"),
  submittedAt: z.string().optional(),
  attachmentName: z.string().optional(),
  createdBy: z.string().optional(),
  overBudgetReason: z.string().max(1000).optional(),
});

export const UpdateUspkSchema = z.object({
  uspkNumber: z.string().min(3).optional(),
  vendorName: z.string().min(2).optional(),
  vendorId: z.string().optional().nullable(),
  workItemId: z.string().optional().nullable(),
  scope: z.string().min(5).optional(),
  value: z.number().nonnegative().optional(),
  targetVolume: z.number().positive().optional(),
  unit: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]).optional(),
  attachmentName: z.string().optional().nullable(),
});

export const UpdateUspkStatusSchema = z.object({
  uspkId: z.string().min(1),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]),
  decidedAt: z.string().optional(),
});

export const CreateTechnicalEvaluationSchema = z.object({
  uspkId: z.string().min(1),
  projectId: z.string().optional(),
  evaluatorId: z.string().optional(),
  evaluatorName: z.string().min(2, "Nama evaluator minimal 2 karakter."),
  evaluatorJabatan: z.string().optional(),
  evaluationDate: z.string().min(1),
  result: z.enum(["RECOMMENDED", "NOT_RECOMMENDED"]),
  rekomendasi: z.string().min(2, "Rekomendasi evaluasi minimal 2 karakter.").optional(),
  notes: z.string().min(3, "Catatan evaluasi minimal 3 karakter."),
  score: z.number().min(0).max(100).optional(),
  attachmentName: z.string().optional(),
});

export const CreateSpkSchema = z.object({
  uspkId: z.string().min(1),
  projectId: z.string().min(1),
  workItemId: z.string().optional(),
  spkNumber: z.string().min(3, "Nomor SPK minimal 3 karakter."),
  vendorName: z.string().min(2),
  vendorId: z.string().optional(),
  value: z.number().nonnegative(),
  targetVolume: z.number().positive("Target volume harus lebih dari 0.").optional(),
  unit: z.string().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]).default("DRAFT"),
  releasedAt: z.string().optional(),
  attachmentName: z.string().optional(),
  notes: z.string().optional(),
  createdBy: z.string().optional(),
  overBudgetReason: z.string().max(1000).optional(),
});

export const UpdateSpkSchema = z.object({
  spkNumber: z.string().min(3).optional(),
  value: z.number().nonnegative().optional(),
  targetVolume: z.number().positive().optional(),
  unit: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]).optional(),
  notes: z.string().optional().nullable(),
  attachmentName: z.string().optional().nullable(),
});

export const UpdateSpkStatusSchema = z.object({
  spkId: z.string().min(1),
  status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]),
});

export const CreateServiceHandoverSchema = z.object({
  handoverNumber: z.string().min(3, "Nomor BAST Jasa minimal 3 karakter."),
  spkId: z.string().min(1, "Kontrak SPK wajib dipilih."),
  projectId: z.string().min(1),
  handoverType: z.enum(["PHO", "FHO"]).default("PHO"),
  handoverDate: z.string().min(1, "Tanggal serah terima wajib diisi."),
  retentionEndDate: z.string().nullable().optional(),
  receiverName: z.string().min(2, "Nama penerima minimal 2 karakter."),
  receiverJabatan: z.string().optional(),
  giverName: z.string().min(2, "Nama penyerah minimal 2 karakter."),
  giverCompany: z.string().optional(),
  status: z.enum(["PENDING", "COMPLETED"]).default("COMPLETED"),
  notes: z.string().optional(),
  attachmentName: z.string().optional(),
});

export const UpdateServiceHandoverSchema = z.object({
  handoverNumber: z.string().min(3).optional(),
  handoverType: z.enum(["PHO", "FHO"]).optional(),
  handoverDate: z.string().optional(),
  retentionEndDate: z.string().nullable().optional(),
  receiverName: z.string().min(2).optional(),
  receiverJabatan: z.string().optional().nullable(),
  giverName: z.string().min(2).optional(),
  giverCompany: z.string().optional().nullable(),
  status: z.enum(["PENDING", "COMPLETED"]).optional(),
  notes: z.string().optional().nullable(),
  attachmentName: z.string().optional().nullable(),
});

export const CreateDailyProgressSchema = z.object({
  projectId: z.string().min(1),
  workItemId: z.string().min(1),
  spkId: z.string().optional(),
  date: z.string().min(1),
  activity: z.string().min(3, "Uraian pekerjaan harian minimal 3 karakter."),
  targetVolume: z.number().optional(),
  plannedVolume: z.number().optional(),
  actualVolume: z.number().positive("Volume realisasi harian harus lebih dari 0."),
  remainingVolume: z.number().optional(),
  cumulativeVolume: z.number().optional(),
  unit: z.string().optional(),
  progressPercent: z.number().min(0).max(100),
  manpower: z.number().int().nonnegative().optional(),
  weather: z.enum(["Cerah", "Hujan", "Berawan"]).default("Cerah"),
  notes: z.string().default(""),
  photoName: z.string().optional(),
  photoUrl: optionalSafeUrlSchema.transform((v) => v ?? undefined),
});

export const CreateWeeklyProgressSchema = z.object({
  projectId: z.string().min(1),
  workItemId: z.string().min(1),
  spkId: z.string().optional(),
  period: z.string().min(2),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  targetVolume: z.number().positive().optional(),
  plannedVolume: z.number().positive().optional(),
  actualVolume: z.number().nonnegative("Volume realisasi mingguan tidak boleh kurang dari 0."),
  remainingVolume: z.number().nonnegative().optional(),
  cumulativeVolume: z.number().nonnegative().optional(),
  unit: z.string().optional(),
  plannedProgress: z.number().min(0).max(100),
  actualProgress: z.number().min(0).max(100),
  variance: z.number(),
  achievement: z.number().nonnegative(),
  notes: z.string().default(""),
  reportName: z.string().optional(),
  photoUrl: optionalSafeUrlSchema.transform((v) => v ?? undefined),
});

export const UpdateProgressLogSchema = z.object({
  logDate: z.string().optional(),
  activity: z.string().min(3).optional(),
  period: z.string().min(2).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  actualVolume: z.number().nonnegative().optional(),
  plannedProgress: z.number().min(0).max(100).optional(),
  manpower: z.number().int().nonnegative().optional().nullable(),
  weather: z.enum(["Cerah", "Hujan", "Berawan"]).optional(),
  notes: z.string().optional(),
  photoName: z.string().optional().nullable(),
  photoUrl: optionalSafeUrlSchema,
  reportName: z.string().optional().nullable(),
});

const AttachmentCoreFields = {
  source: z.enum(["GOOGLE_DRIVE_LINK", "UPLOAD"]).default("UPLOAD"),
  fileName: z.string().min(1, "Nama berkas wajib diisi."),
  fileUrl: z
    .string()
    .min(1, "URL berkas wajib diisi.")
    .refine(isSafeHttpOrInternalUrl, "URL berkas harus memakai protokol https:// atau rute /api/files/."),
  fileSize: z.string().optional().default(""),
  mimeType: z.string().optional(),
  category: z.string().optional(),
  docNumber: z.string().optional(),
  googleDriveFileId: z.string().optional(),
};

function refineGoogleDriveLinkSource(
  data: { source: "GOOGLE_DRIVE_LINK" | "UPLOAD"; fileUrl: string },
  ctx: z.RefinementCtx
) {
  if (data.source === "GOOGLE_DRIVE_LINK" && !isGoogleDriveUrl(data.fileUrl)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["fileUrl"],
      message:
        "Tautan Google Drive harus memakai domain resmi drive.google.com atau docs.google.com.",
    });
  }
}

export const AddAttachmentSchema = z
  .object({
    projectId: z.string().min(1),
    commentId: z.string().optional(),
    ...AttachmentCoreFields,
  })
  .superRefine(refineGoogleDriveLinkSource);

const CommentAttachmentSchema = z
  .object(AttachmentCoreFields)
  .superRefine(refineGoogleDriveLinkSource);

export const AddCommentSchema = z.object({
  projectId: z.string().min(1),
  content: z.string().trim().min(1, "Isi komentar tidak boleh kosong.").max(5000),
  mentionedUserIds: z.array(z.string()).max(20, "Maksimal 20 mention per komentar.").default([]),
  attachments: z
    .array(CommentAttachmentSchema)
    .max(10, "Maksimal 10 lampiran per komentar.")
    .optional(),
});

export const CreateRegionSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode wilayah minimal 2 karakter."),
  name: z.string().min(2, "Nama wilayah minimal 2 karakter."),
  description: z.string().optional().nullable(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateRegionSchema = CreateRegionSchema.partial();

export const CreateCompanySchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode perusahaan minimal 2 karakter."),
  name: z.string().min(2, "Nama perusahaan minimal 2 karakter."),
  npwp: z.string().optional().nullable(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateCompanySchema = CreateCompanySchema.partial();

export const CreateEstateLocationSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode kebun minimal 2 karakter."),
  name: z.string().min(2, "Nama kebun minimal 2 karakter."),
  regionId: z.string().min(1, "Wilayah wajib dipilih."),
  companyId: z.string().min(1, "Perusahaan wajib dipilih."),
  district: z.string().min(1, "Kabupaten atau distrik wajib diisi."),
  hectares: z.number().nonnegative("Luas hektar tidak boleh kurang dari 0.").default(0),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateEstateLocationSchema = CreateEstateLocationSchema.partial();

export const CreateEstateBlockSchema = z.object({
  id: z.string().optional(),
  estateId: z.string().min(1, "Kebun induk wajib dipilih."),
  code: z.string().min(2, "Kode blok minimal 2 karakter."),
  name: z.string().min(2, "Nama blok minimal 2 karakter."),
  afdeling: z.string().min(1, "Afdeling wajib diisi."),
  cropType: z.string().default("Kelapa Sawit"),
  plantingYear: z.number().int().min(1900).max(2100).default(new Date().getFullYear()),
  hectares: z.number().nonnegative("Luas hektar tidak boleh kurang dari 0.").default(0),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateEstateBlockSchema = CreateEstateBlockSchema.partial();

export const CreateMaterialCatalogSchema = z.object({
  id: z.string().optional(),
  sapCode: z.string().min(2, "Kode material SAP minimal 2 karakter."),
  name: z.string().min(2, "Nama material minimal 2 karakter."),
  category: z.string().min(2, "Kategori material minimal 2 karakter."),
  unit: z.string().min(1, "Satuan standar material wajib diisi."),
  standardPrice: z.number().nonnegative("Harga standar tidak boleh kurang dari 0.").default(0),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateMaterialCatalogSchema = CreateMaterialCatalogSchema.partial();

export const CreateSupplierSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode rekanan minimal 2 karakter."),
  name: z.string().min(2, "Nama rekanan minimal 2 karakter."),
  category: z.string().min(2, "Kategori bidang rekanan minimal 2 karakter."),
  contactPerson: z.string().min(2, "Nama narahubung minimal 2 karakter."),
  phone: z.string().min(5, "Nomor telepon minimal 5 karakter."),
  npwp: z.string().min(5, "NPWP rekanan minimal 5 karakter."),
  rating: z.number().min(1).max(5).default(5),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateSupplierSchema = CreateSupplierSchema.partial();

export const CreateUserSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2, "Nama lengkap pengguna minimal 2 karakter."),
  email: z.string().email("Format alamat email tidak valid. Gunakan format seperti nama@perusahaan.com."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(72, "Kata sandi maksimal 72 karakter.")
    .optional(),
  systemRole: z.enum(["ADMIN", "PIC", "APPROVER", "VIEWER"]).default("PIC"),
  role: z.enum(["ADMIN", "PIC", "APPROVER", "VIEWER"]).optional(),
  jabatan: z.string().optional().nullable().default("-"),
  estateName: z.string().optional().nullable(),
  assignedCompanyIds: z.array(z.string().min(1)).max(50).optional(),
  avatarUrl: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || isSafeAvatarUrl(v), {
      message: "URL avatar tidak valid atau ukuran gambar terlalu besar.",
    }),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateUserSchema = CreateUserSchema.partial();

export const ApprovalMatrixRuleBaseSchema = z.object({
  id: z.string().optional(),
  tierName: z.string().min(2, "Nama tingkatan persetujuan minimal 2 karakter."),
  minValue: z.number().nonnegative("Batas minimum tidak boleh kurang dari 0."),
  maxValue: z.number().positive("Batas maksimum harus lebih dari 0."),
  levels: z.array(APPROVAL_LEVEL_ENUM.nullable()).default([]),
  active: z.boolean().default(true),
});

export const CreateApprovalMatrixRuleSchema = ApprovalMatrixRuleBaseSchema.refine(
  (d) => d.maxValue >= d.minValue,
  {
    message: "Batas maksimum harus lebih besar atau sama dengan batas minimum.",
    path: ["maxValue"],
  }
);

export const UpdateApprovalMatrixRuleSchema = ApprovalMatrixRuleBaseSchema.partial().refine(
  (d) => d.minValue === undefined || d.maxValue === undefined || d.maxValue >= d.minValue,
  {
    message: "Batas maksimum harus lebih besar atau sama dengan batas minimum.",
    path: ["maxValue"],
  }
);

export const UpdateApprovalMatrixLevelsSchema = z.object({
  id: z.string().min(1),
  levels: z.array(APPROVAL_LEVEL_ENUM.nullable()),
});

export const CreateProjectCategorySchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode kategori minimal 2 karakter."),
  name: z.string().min(2, "Nama kategori minimal 2 karakter."),
  description: z.string().optional().nullable(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateProjectCategorySchema = CreateProjectCategorySchema.partial();

export const CreateProjectTypeSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode tipe proyek minimal 2 karakter."),
  name: z.string().min(2, "Nama tipe proyek minimal 2 karakter."),
  description: z.string().optional().nullable(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateProjectTypeSchema = CreateProjectTypeSchema.partial();

export const CreateProcurementTypeSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2, "Kode metode pengadaan minimal 2 karakter."),
  name: z.string().min(2, "Nama metode pengadaan minimal 2 karakter."),
  description: z.string().optional().nullable(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const UpdateProcurementTypeSchema = CreateProcurementTypeSchema.partial();

export const CreateNotificationSchema = z.object({
  id: z.string().optional(),
  userId: z.string().optional(),
  type: z.enum(["LATE_PROJECT", "PENDING_APPROVAL", "NEW_TASK", "DEADLINE_REMINDER", "SYSTEM"]),
  title: z.string().min(3, "Judul notifikasi minimal 3 karakter."),
  message: z.string().min(3, "Isi pesan notifikasi minimal 3 karakter."),
  priority: z.enum(["normal", "info", "warning", "critical"]).default("normal"),
  linkUrl: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || isSafeInternalPath(v), {
      message: "Tautan notifikasi harus berupa jalur internal yang aman.",
    }),
  projectId: z.string().optional().nullable(),
  projectCode: z.string().optional().nullable(),
  projectName: z.string().optional().nullable(),
});

export const UpdateNotificationSettingSchema = z.object({
  notificationType: z.enum(["LATE_PROJECT", "PENDING_APPROVAL", "NEW_TASK", "DEADLINE_REMINDER"]),
  isEnabled: z.boolean(),
});

export const UpdateUserProfileSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter.").optional(),
  fullName: z.string().min(2, "Nama lengkap minimal 2 karakter.").optional(),
  email: z.string().email("Format alamat email tidak valid. Gunakan format seperti nama@perusahaan.com.").optional(),
  jabatan: z.string().optional(),
  role: z.string().optional(),
  estateName: z.string().optional().nullable(),
  selectedLocation: z.string().optional().nullable(),
  bio: z.string().max(1000).optional().nullable(),
  timeZone: z.enum(["WIB", "WITA", "WIT"]).optional(),
  avatarUrl: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || isSafeAvatarUrl(v), {
      message: "URL avatar tidak valid atau ukuran gambar terlalu besar.",
    }),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Kata sandi saat ini wajib diisi.")
      .max(72, "Kata sandi maksimal 72 karakter."),
    newPassword: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .max(72, "Kata sandi baru maksimal 72 karakter."),
    confirmPassword: z
      .string()
      .min(8, "Konfirmasi kata sandi minimal 8 karakter.")
      .max(72, "Konfirmasi kata sandi maksimal 72 karakter."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok dengan kata sandi baru.",
    path: ["confirmPassword"],
  });

export const OnboardingStepIdSchema = z.enum([
  "profile-setup",
  "create-project",
  "afce-approval",
  "goods-track",
  "service-track",
  "execution-progress",
  "reports-monitoring",
]);

export const UpdateOnboardingStateSchema = z.object({
  welcomeDismissed: z.boolean().optional(),
  welcomeDismissedAt: z.string().nullable().optional(),
  dashboardWidgetHidden: z.boolean().optional(),
  manualCompletedStepIds: z.array(OnboardingStepIdSchema).max(7).optional(),
  visitedReports: z.boolean().optional(),
});

export const ResetAllOnboardingSchema = z.object({
  showWelcomeModal: z.boolean().optional().default(false),
});

const WmSummaryPrPoStatusSchema = z.preprocess(
  (val) => (typeof val === "string" ? val.trim().toUpperCase() : val),
  z.enum(["DRAFT", "RELEASED", "CLOSED", "CANCELLED"])
);

export const SaveWmSummaryRowSchema = z.object({
  projectId: z.string().min(1),
  workItemId: z.string().min(1),
  workItemUpdates: z
    .object({
      name: z.string().min(2, "Nama item pekerjaan minimal 2 karakter.").optional(),
      phase: z.enum(["Tender", "Physical Execution", "Supporting Materials"]).optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      progress: z.number().min(0).max(100).optional(),
      status: z.enum(["Planned", "In Progress", "On Hold", "Completed", "Cancelled"]).optional(),
      notes: z.string().optional().nullable(),
      unitCount: z.number().nonnegative("Jumlah tidak boleh kurang dari 0.").nullable().optional(),
      unitLabel: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
      poDeadlineDate: z.string().nullable().optional(),
      materialDeadlineDate: z.string().nullable().optional(),
      monthlyRiskStatus: z.enum(["Done", "On Track", "WIP", "Delay", "Postpone"]).nullable().optional(),
      reportNotes: z.string().max(2000, "Keterangan maksimal 2.000 karakter.").nullable().optional(),
    })
    .optional(),
  prId: z.string().optional().nullable(),
  prUpdates: z
    .object({
      prNumber: z.string().min(3, "Nomor PR minimal 3 karakter.").optional(),
      releaseDate: z.string().optional(),
      poDeadlineDate: z.string().nullable().optional(),
      status: WmSummaryPrPoStatusSchema.optional(),
      attachmentName: z.string().nullable().optional(),
    })
    .optional(),
  poId: z.string().optional().nullable(),
  poUpdates: z
    .object({
      poNumber: z.string().min(3, "Nomor PO minimal 3 karakter.").optional(),
      poDate: z.string().optional(),
      releaseDate: z.string().nullable().optional(),
      materialDeadlineDate: z.string().nullable().optional(),
      poValue: z.number().nonnegative().optional(),
      supplierName: z.string().min(2).optional(),
      status: WmSummaryPrPoStatusSchema.optional(),
      attachmentName: z.string().nullable().optional(),
    })
    .optional(),
});

export const SaveWeeklyOutlookRowSchema = z.object({
  projectId: z.string().min(1),
  weeklyOutlook: z
    .enum(["Selesai", "On Target", "Potensi Carry Forward"])
    .nullable()
    .optional(),
  reportUom: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
  reportVolume: z
    .number()
    .nonnegative("Volume item kerja tidak boleh kurang dari 0.")
    .nullable()
    .optional(),
  reportNotes: z.string().max(2000, "Keterangan maksimal 2.000 karakter.").nullable().optional(),
  needsAttention: z.boolean().optional(),
  weeklyIssue: z.string().max(2000, "Uraian kendala maksimal 2.000 karakter.").nullable().optional(),
  correctiveAction: z
    .string()
    .max(3000, "Tindakan perbaikan maksimal 3.000 karakter.")
    .nullable()
    .optional(),
});

export const WeeklyMatrixEntryInputSchema = z.object({
  weekOrder: z.number().int().min(1).max(5),
  plannedVolume: z.number().nonnegative("Rencana volume mingguan tidak boleh kurang dari 0."),
  manualActualVolume: z
    .number()
    .nonnegative("Realisasi volume mingguan tidak boleh kurang dari 0.")
    .nullable()
    .optional(),
  notes: z.string().max(2000, "Catatan mingguan maksimal 2.000 karakter.").nullable().optional(),
});

export const SaveWeeklyMatrixRowSchema = z.object({
  projectId: z.string().min(1),
  workItemId: z.string().min(1),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  workItemUpdates: z
    .object({
      locationId: z.string().nullable().optional(),
      plannedVolume: z
        .number()
        .nonnegative("Target volume tidak boleh kurang dari 0.")
        .nullable()
        .optional(),
      unit: z.string().max(30, "Satuan maksimal 30 karakter.").nullable().optional(),
      status: z
        .enum(["Planned", "In Progress", "On Hold", "Completed", "Cancelled"])
        .optional(),
      endDate: z.string().optional(),
      reportNotes: z
        .string()
        .max(2000, "Keterangan maksimal 2.000 karakter.")
        .nullable()
        .optional(),
    })
    .optional(),
  entries: z.array(WeeklyMatrixEntryInputSchema).max(5).default([]),
});

export const SaveReportingCalendarSettingSchema = z.object({
  weekStartDay: z.number().int().min(0).max(6),
  defaultWeekPrefix: z
    .string()
    .trim()
    .min(1, "Awalan nama minggu wajib diisi.")
    .max(10, "Awalan nama minggu maksimal 10 karakter.")
    .default("W"),
});

export const ReportingWeekDefinitionItemSchema = z
  .object({
    weekOrder: z.number().int().min(1).max(5),
    weekName: z
      .string()
      .trim()
      .min(1, "Nama minggu wajib diisi.")
      .max(20, "Nama minggu maksimal 20 karakter."),
    startDate: z.string().min(1, "Tanggal mulai minggu wajib diisi."),
    endDate: z.string().min(1, "Tanggal selesai minggu wajib diisi."),
  })
  .refine(
    (w) => {
      const start = new Date(w.startDate);
      const end = new Date(w.endDate);
      return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end;
    },
    {
      message: "Rentang tanggal minggu tidak valid atau tanggal mulai melebihi tanggal selesai.",
      path: ["endDate"],
    }
  );

export const SaveReportingWeekDefinitionsSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  weeks: z
    .array(ReportingWeekDefinitionItemSchema)
    .min(1, "Minimal 1 definisi minggu harus diisi.")
    .max(5, "Maksimal 5 definisi minggu per bulan."),
});

export const ResetReportingWeekDefinitionsSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});
