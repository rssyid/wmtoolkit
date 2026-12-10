import {
  formatIDDate,
  formatIDR,
  formatWibDateStamp,
  formatWibTime,
  getStatusSemanticClass,
} from "@/lib/utils";
import type { AFCEDocument, Project } from "@/types";

export interface ApprovalSheetMeta {
  generatedAt?: Date;
  generatedBy?: string;
}

export interface ApprovalSheetKeyValue {
  label: string;
  value: string;
}

export interface ApprovalSheetWorkItemRow {
  no: number;
  name: string;
  typeLabel: string;
  periodLabel: string;
  weightLabel: string;
}

export interface ApprovalSheetBoqRow {
  no: number;
  itemCode: string;
  name: string;
  volumeUnit: string;
  unitPriceLabel: string;
  totalPriceLabel: string;
}

export interface ApprovalSheetSignatureColumn {
  roleHeader: string;
  title: string;
  namePlaceholder: string;
  datePlaceholder: string;
}

export interface ProjectApprovalSheetData {
  companyTitle: string;
  regionLocationSubtitle: string;
  documentTitle: "LEMBAR PERSETUJUAN PROYEK";
  documentSubtitle: string;
  identityPairs: Array<[ApprovalSheetKeyValue, ApprovalSheetKeyValue]>;
  technicalDescription: string;
  budgetSchedulePairs: Array<[ApprovalSheetKeyValue, ApprovalSheetKeyValue]>;
  budgetAmountWords: string;
  workItems: ApprovalSheetWorkItemRow[];
  workItemsTotalWeightLabel: string;
  boqItems: ApprovalSheetBoqRow[];
  boqTotalLabel: string;
  approvalStatement: string;
  signatureColumns: ApprovalSheetSignatureColumn[];
  fileBaseName: string;
  footerLeft: string;
}

const ONES = [
  "",
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
  "Sebelas",
];

function spellPositiveInteger(n: number): string {
  if (n <= 0) return "";
  if (n < 12) return ONES[n];
  if (n < 20) return `${ONES[n - 10]} Belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return rem > 0 ? `${ONES[tens]} Puluh ${spellPositiveInteger(rem)}` : `${ONES[tens]} Puluh`;
  }
  if (n < 200) {
    const rem = n - 100;
    return rem > 0 ? `Seratus ${spellPositiveInteger(rem)}` : "Seratus";
  }
  if (n < 1_000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    return rem > 0
      ? `${ONES[hundreds]} Ratus ${spellPositiveInteger(rem)}`
      : `${ONES[hundreds]} Ratus`;
  }
  if (n < 2_000) {
    const rem = n - 1_000;
    return rem > 0 ? `Seribu ${spellPositiveInteger(rem)}` : "Seribu";
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1_000);
    const rem = n % 1_000;
    return rem > 0
      ? `${spellPositiveInteger(thousands)} Ribu ${spellPositiveInteger(rem)}`
      : `${spellPositiveInteger(thousands)} Ribu`;
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return rem > 0
      ? `${spellPositiveInteger(millions)} Juta ${spellPositiveInteger(rem)}`
      : `${spellPositiveInteger(millions)} Juta`;
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000);
    const rem = n % 1_000_000_000;
    return rem > 0
      ? `${spellPositiveInteger(billions)} Miliar ${spellPositiveInteger(rem)}`
      : `${spellPositiveInteger(billions)} Miliar`;
  }
  const trillions = Math.floor(n / 1_000_000_000_000);
  const rem = n % 1_000_000_000_000;
  return rem > 0
    ? `${spellPositiveInteger(trillions)} Triliun ${spellPositiveInteger(rem)}`
    : `${spellPositiveInteger(trillions)} Triliun`;
}

/**
 * Mengubah nominal Rupiah menjadi ejaan kalimat Bahasa Indonesia formal.
 */
export function terbilangRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return "Nol Rupiah";
  }
  const rounded = Math.round(amount);
  if (rounded <= 0) {
    return "Nol Rupiah";
  }
  return `${spellPositiveInteger(rounded)} Rupiah`;
}

/**
 * Membersihkan teks dokumen dari em-dash/en-dash dan spasi berlebih agar aman saat dicetak ke PDF/DOCX.
 */
export function sanitizeDocumentText(
  value: string | null | undefined,
  fallback = "-"
): string {
  if (value === null || value === undefined) return fallback;
  const cleaned = String(value)
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u00A0/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeFileSegment(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "PROYEK";
}

function formatStatusLabelID(status: string | undefined | null): string {
  if (!status) return "-";
  const normalized = status.trim().toLowerCase();
  if (normalized === "need revision" || normalized === "needs revision") {
    return "Perlu Revisi";
  }
  return sanitizeDocumentText(getStatusSemanticClass(status).label);
}

function formatProjectTypeLabel(projectType: string | undefined): string {
  switch (projectType) {
    case "Physical Work":
      return "Pekerjaan Fisik";
    case "Material Purchase":
      return "Pengadaan Material";
    case "Combined":
      return "Gabungan Fisik dan Material";
    default:
      return sanitizeDocumentText(projectType);
  }
}

function formatNumberID(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Membangun view-model terpadu untuk generasi PDF dan DOCX Lembar Persetujuan Proyek.
 * Seluruh blok tanda tangan selalu terdiri atas 4 kolom tetap sampai Regional Head dengan nama dan tanggal kosong.
 */
export function buildProjectApprovalSheetData(
  project: Project,
  afce?: AFCEDocument,
  meta?: ApprovalSheetMeta
): ProjectApprovalSheetData {
  const generatedAt = meta?.generatedAt ?? new Date();
  const generatedBy = sanitizeDocumentText(meta?.generatedBy, "");

  const companyTitle = sanitizeDocumentText(
    project.companyName,
    "WM-Toolkit - Divisi Teknik Perkebunan"
  );

  const locationDisplay =
    project.locationNames && project.locationNames.length > 0
      ? project.locationNames.join(", ")
      : project.locationName || "-";

  const blockDisplay =
    project.blockCodes && project.blockCodes.length > 0
      ? project.blockCodes.join(", ")
      : project.blockCode || "-";

  const regionParts: string[] = [];
  if (project.regionName?.trim()) {
    regionParts.push(`Region: ${sanitizeDocumentText(project.regionName)}`);
  }
  if (locationDisplay !== "-") {
    regionParts.push(`Kebun: ${sanitizeDocumentText(locationDisplay)}`);
  }
  const regionLocationSubtitle =
    regionParts.length > 0
      ? regionParts.join(" | ")
      : "Operasional Proyek Teknik Perkebunan";

  const afceNumber = sanitizeDocumentText(afce?.afceNumber || project.afceNumber);
  const sapDocNumber = sanitizeDocumentText(
    afce?.sapDocNumber || project.sapDocNumber
  );
  const afceValue = afce?.value ?? project.afceValue ?? 0;
  const afceStatus = afce?.status ?? project.afceStatus;
  const projectCode = sanitizeDocumentText(project.code, "PROYEK");

  const identityPairs: Array<[ApprovalSheetKeyValue, ApprovalSheetKeyValue]> = [
    [
      { label: "Kode Proyek", value: projectCode },
      { label: "Status Proyek", value: formatStatusLabelID(project.status) },
    ],
    [
      { label: "Nama Proyek", value: sanitizeDocumentText(project.name) },
      {
        label: "Kategori Proyek",
        value: sanitizeDocumentText(project.projectCategoryName),
      },
    ],
    [
      { label: "Perusahaan", value: companyTitle },
      { label: "Region", value: sanitizeDocumentText(project.regionName) },
    ],
    [
      { label: "Lokasi Kebun", value: sanitizeDocumentText(locationDisplay) },
      { label: "Kode Blok", value: sanitizeDocumentText(blockDisplay) },
    ],
    [
      {
        label: "Jenis dan Pengadaan",
        value: `${formatProjectTypeLabel(project.projectType)} / ${sanitizeDocumentText(
          project.procurementType
        )}`,
      },
      { label: "PIC Proyek", value: sanitizeDocumentText(project.picName) },
    ],
  ];

  const technicalDescription = sanitizeDocumentText(
    project.description,
    "Tidak ada uraian teknis tambahan."
  );

  const durationText =
    project.durationDays > 0 ? `${project.durationDays} Hari` : "-";
  const scheduleStatusText =
    project.scheduleVarianceDays > 0
      ? `Terlambat +${project.scheduleVarianceDays} Hari (Progres ${project.progress}%)`
      : `Sesuai Rencana (Progres ${project.progress}%)`;

  const budgetSchedulePairs: Array<
    [ApprovalSheetKeyValue, ApprovalSheetKeyValue]
  > = [
    [
      { label: "Nomor AFCE", value: afceNumber },
      {
        label: "Mulai Baseline",
        value: sanitizeDocumentText(formatIDDate(project.baselineStartDate)),
      },
    ],
    [
      { label: "Referensi SAP", value: sapDocNumber },
      {
        label: "Selesai Baseline",
        value: sanitizeDocumentText(formatIDDate(project.baselineEndDate)),
      },
    ],
    [
      { label: "Nilai Anggaran AFCE", value: sanitizeDocumentText(formatIDR(afceValue)) },
      {
        label: "Target Selesai",
        value: sanitizeDocumentText(formatIDDate(project.targetEndDate)),
      },
    ],
    [
      { label: "Status AFCE", value: formatStatusLabelID(afceStatus) },
      { label: "Durasi Rencana", value: durationText },
    ],
    [
      {
        label: "Tanggal Pengajuan AFCE",
        value: afce?.submittedAt
          ? sanitizeDocumentText(formatIDDate(afce.submittedAt))
          : "-",
      },
      { label: "Status Jadwal", value: scheduleStatusText },
    ],
  ];

  const workItemsList = project.workItems || [];
  const workItems: ApprovalSheetWorkItemRow[] = workItemsList.map((wi, idx) => ({
    no: idx + 1,
    name: sanitizeDocumentText(wi.name),
    typeLabel: wi.type === "Material" ? "Material" : "Fisik",
    periodLabel: `${formatIDDate(wi.startDate)} sampai ${formatIDDate(wi.endDate)}`,
    weightLabel: `${formatNumberID(wi.weight)}%`,
  }));
  const totalWeight = workItemsList.reduce(
    (sum, wi) => sum + (Number.isFinite(wi.weight) ? wi.weight : 0),
    0
  );

  const boqList = project.surveyAndBoq || [];
  const boqItems: ApprovalSheetBoqRow[] = boqList.map((item, idx) => ({
    no: idx + 1,
    itemCode: sanitizeDocumentText(item.itemCode),
    name: sanitizeDocumentText(item.name),
    volumeUnit: `${formatNumberID(item.volume)} ${sanitizeDocumentText(item.unit, "")}`.trim(),
    unitPriceLabel: sanitizeDocumentText(formatIDR(item.unitPrice)),
    totalPriceLabel: sanitizeDocumentText(formatIDR(item.totalPrice)),
  }));
  const totalBoq = boqList.reduce(
    (sum, item) => sum + (Number.isFinite(item.totalPrice) ? item.totalPrice : 0),
    0
  );

  // Blok tanda tangan wajib selalu 4 kolom tetap sampai Regional Head dengan nama dan tanggal kosong.
  const signatureColumns: ApprovalSheetSignatureColumn[] = [
    {
      roleHeader: "Diajukan oleh",
      title: "Water Management",
      namePlaceholder: "( .......................... )",
      datePlaceholder: "Tgl: .... / .... / 20....",
    },
    {
      roleHeader: "Diperiksa oleh",
      title: "Estate Manager",
      namePlaceholder: "( .......................... )",
      datePlaceholder: "Tgl: .... / .... / 20....",
    },
    {
      roleHeader: "Diketahui oleh",
      title: "General Estate Manager",
      namePlaceholder: "( .......................... )",
      datePlaceholder: "Tgl: .... / .... / 20....",
    },
    {
      roleHeader: "Disetujui oleh",
      title: "Regional Head",
      namePlaceholder: "( .......................... )",
      datePlaceholder: "Tgl: .... / .... / 20....",
    },
  ];

  const printedAt = `${formatIDDate(generatedAt, true)} ${formatWibTime(generatedAt)} WIB`;
  const printedBySuffix = generatedBy ? ` oleh ${generatedBy}` : "";

  return {
    companyTitle,
    regionLocationSubtitle,
    documentTitle: "LEMBAR PERSETUJUAN PROYEK",
    documentSubtitle: `Kode Proyek: ${projectCode} | No. AFCE: ${afceNumber}`,
    identityPairs,
    technicalDescription,
    budgetSchedulePairs,
    budgetAmountWords: terbilangRupiah(afceValue),
    workItems,
    workItemsTotalWeightLabel: `${formatNumberID(totalWeight)}%`,
    boqItems,
    boqTotalLabel: sanitizeDocumentText(formatIDR(totalBoq)),
    approvalStatement:
      "Demikian lembar persetujuan proyek ini disusun sebagai dasar otorisasi dan pelaksanaan proyek sesuai ketentuan perusahaan.",
    signatureColumns,
    fileBaseName: `Lembar-Persetujuan-${sanitizeFileSegment(projectCode)}-${formatWibDateStamp(
      generatedAt
    )}`,
    footerLeft: sanitizeDocumentText(
      `Dicetak melalui WM-Toolkit pada ${printedAt}${printedBySuffix} | ${projectCode}`
    ),
  };
}
