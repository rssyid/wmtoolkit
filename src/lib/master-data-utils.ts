import { formatIDR } from "@/lib/utils";
import type {
  ApprovalMatrixRule,
  AppUser,
  Company,
  EstateBlock,
  EstateLocation,
  MaterialCatalogItem,
  ProcurementTypeItem,
  Project,
  ProjectCategoryItem,
  ProjectTypeItem,
  PurchaseOrder,
  Region,
  Supplier,
  VendorEvaluation,
} from "@/types";

export const UNLIMITED_APPROVAL_THRESHOLD = 10_000_000_000;
export const UNLIMITED_APPROVAL_MAX = 999_999_999_999;

export type StatusFilterValue = "ALL" | "Active" | "Inactive";
export type SortDirection = "asc" | "desc";

export interface SortState<K extends string = string> {
  key: K;
  direction: SortDirection;
}

/** Mengubah urutan sorting saat kolom yang sama diklik ulang, atau berpindah ke kolom baru. */
export function toggleSortState<K extends string>(
  current: SortState<K>,
  key: K,
  defaultDir: SortDirection = "asc"
): SortState<K> {
  if (current.key === key) {
    return {
      key,
      direction: current.direction === "asc" ? "desc" : "asc",
    };
  }
  return { key, direction: defaultDir };
}

/** Pembanding teks ramah Bahasa Indonesia dengan dukungan pengurutan numerik alami. */
export function compareTextId(a?: string | null, b?: string | null): number {
  return (a ?? "").localeCompare(b ?? "", "id-ID", {
    numeric: true,
    sensitivity: "base",
  });
}

/** Normalisasi kunci pencarian string agar konsisten lintas huruf besar/kecil dan spasi. */
export function normalizeLookupKey(value?: string | null): string {
  return (value ?? "").trim().toLowerCase();
}

/** Menyaring status Active/Inactive atau boolean active terhadap nilai filter status. */
export function matchesStatusFilter(
  status: "Active" | "Inactive" | boolean,
  filter: StatusFilterValue
): boolean {
  if (filter === "ALL") return true;
  const isActive = typeof status === "boolean" ? status : status === "Active";
  return filter === "Active" ? isActive : !isActive;
}

/** Mengecek apakah kode kandidat sudah dipakai item lain (abaikan item dengan excludeId). */
export function isDuplicateCode<T extends { id?: string }>(
  items: T[],
  getCode: (item: T) => string,
  candidate: string,
  excludeId?: string,
  getId: (item: T) => string | undefined = (item) => item.id
): boolean {
  const normalizedCandidate = normalizeLookupKey(candidate);
  if (!normalizedCandidate) return false;
  return items.some((item) => {
    if (excludeId && getId(item) === excludeId) return false;
    return normalizeLookupKey(getCode(item)) === normalizedCandidate;
  });
}

export interface LocationUsageCounts {
  projectsByLocation: Record<string, number>;
  projectsByCompany: Record<string, number>;
  projectsByRegion: Record<string, number>;
  projectsByBlock: Record<string, number>;
  blocksByEstate: Record<string, number>;
}

/** Menghitung pemakaian nyata Wilayah, PT, Kebun, dan Blok pada proyek dan blok aktif. */
export function buildLocationUsageCounts(
  projects: Project[],
  blocks: EstateBlock[]
): LocationUsageCounts {
  const projectsByLocation: Record<string, number> = {};
  const projectsByCompany: Record<string, number> = {};
  const projectsByRegion: Record<string, number> = {};
  const projectsByBlock: Record<string, number> = {};
  const blocksByEstate: Record<string, number> = {};

  for (const block of blocks) {
    if (block.estateId) {
      blocksByEstate[block.estateId] = (blocksByEstate[block.estateId] || 0) + 1;
    }
  }

  for (const project of projects) {
    if (project.deletedAt) continue;

    if (project.companyId) {
      projectsByCompany[project.companyId] =
        (projectsByCompany[project.companyId] || 0) + 1;
    }

    if (project.regionId) {
      projectsByRegion[project.regionId] =
        (projectsByRegion[project.regionId] || 0) + 1;
    }

    const estateIds = new Set<string>();
    if (project.locationId) estateIds.add(project.locationId);
    for (const locId of project.locationIds ?? []) {
      if (locId) estateIds.add(locId);
    }
    for (const locId of estateIds) {
      projectsByLocation[locId] = (projectsByLocation[locId] || 0) + 1;
    }

    const blockIds = new Set<string>();
    if (project.blockId) blockIds.add(project.blockId);
    for (const blkId of project.blockIds ?? []) {
      if (blkId) blockIds.add(blkId);
    }
    for (const blkId of blockIds) {
      projectsByBlock[blkId] = (projectsByBlock[blkId] || 0) + 1;
    }
  }

  return {
    projectsByLocation,
    projectsByCompany,
    projectsByRegion,
    projectsByBlock,
    blocksByEstate,
  };
}

export interface ClassificationUsageCounts {
  byCategoryId: Record<string, number>;
  byProjectTypeName: Record<string, number>;
  byProcurementTypeName: Record<string, number>;
}

/** Menghitung pemakaian kategori proyek, tipe proyek, dan metode pengadaan pada proyek aktif. */
export function buildClassificationUsageCounts(
  projects: Project[]
): ClassificationUsageCounts {
  const byCategoryId: Record<string, number> = {};
  const byProjectTypeName: Record<string, number> = {};
  const byProcurementTypeName: Record<string, number> = {};

  for (const project of projects) {
    if (project.deletedAt) continue;

    if (project.projectCategoryId) {
      byCategoryId[project.projectCategoryId] =
        (byCategoryId[project.projectCategoryId] || 0) + 1;
    }

    const pTypeKey = normalizeLookupKey(project.projectType);
    if (pTypeKey) {
      byProjectTypeName[pTypeKey] = (byProjectTypeName[pTypeKey] || 0) + 1;
    }

    const procKey = normalizeLookupKey(project.procurementType);
    if (procKey) {
      byProcurementTypeName[procKey] = (byProcurementTypeName[procKey] || 0) + 1;
    }
  }

  return {
    byCategoryId,
    byProjectTypeName,
    byProcurementTypeName,
  };
}

export interface MaterialUsageCounts {
  poIdsBySapCode: Record<string, string[]>;
  poIdsByName: Record<string, string[]>;
}

/** Memetakan PO aktif yang memakai tiap kode SAP atau nama material. */
export function buildMaterialUsageCounts(
  pos: PurchaseOrder[]
): MaterialUsageCounts {
  const sapSets = new Map<string, Set<string>>();
  const nameSets = new Map<string, Set<string>>();

  for (const po of pos) {
    if (po.deletedAt) continue;
    for (const item of po.items ?? []) {
      const sapKey = normalizeLookupKey(item.sapMaterialCode);
      if (sapKey) {
        if (!sapSets.has(sapKey)) sapSets.set(sapKey, new Set());
        sapSets.get(sapKey)!.add(po.id);
      }

      const nameKey = normalizeLookupKey(item.materialName);
      if (nameKey) {
        if (!nameSets.has(nameKey)) nameSets.set(nameKey, new Set());
        nameSets.get(nameKey)!.add(po.id);
      }
    }
  }

  const poIdsBySapCode: Record<string, string[]> = {};
  for (const [k, set] of sapSets.entries()) {
    poIdsBySapCode[k] = Array.from(set);
  }

  const poIdsByName: Record<string, string[]> = {};
  for (const [k, set] of nameSets.entries()) {
    poIdsByName[k] = Array.from(set);
  }

  return { poIdsBySapCode, poIdsByName };
}

/** Menghitung jumlah PO unik yang memakai suatu material (gabungan kecocokan kode SAP dan nama). */
export function getMaterialUsageCount(
  material: Pick<MaterialCatalogItem, "sapCode" | "name">,
  counts: MaterialUsageCounts
): number {
  const poSet = new Set<string>();
  const sapKey = normalizeLookupKey(material.sapCode);
  const nameKey = normalizeLookupKey(material.name);

  if (sapKey && counts.poIdsBySapCode[sapKey]) {
    for (const id of counts.poIdsBySapCode[sapKey]) poSet.add(id);
  }
  if (nameKey && counts.poIdsByName[nameKey]) {
    for (const id of counts.poIdsByName[nameKey]) poSet.add(id);
  }
  return poSet.size;
}

export interface SupplierUsageStat {
  poCount: number;
  evalCount: number;
  totalCount: number;
}

/** Menghitung riwayat PO aktif dan evaluasi vendor untuk setiap supplier. */
export function buildSupplierUsageCounts(
  pos: PurchaseOrder[],
  vendorEvaluations: VendorEvaluation[]
): Record<string, SupplierUsageStat> {
  const result: Record<string, SupplierUsageStat> = {};

  const ensure = (supplierId: string) => {
    if (!result[supplierId]) {
      result[supplierId] = { poCount: 0, evalCount: 0, totalCount: 0 };
    }
    return result[supplierId];
  };

  for (const po of pos) {
    if (po.deletedAt || !po.supplierId) continue;
    const entry = ensure(po.supplierId);
    entry.poCount += 1;
    entry.totalCount += 1;
  }

  for (const ev of vendorEvaluations) {
    if (!ev.supplierId) continue;
    const entry = ensure(ev.supplierId);
    entry.evalCount += 1;
    entry.totalCount += 1;
  }

  return result;
}

/** Menghitung jumlah proyek aktif yang ditangani oleh tiap user sebagai PIC. */
export function buildUserUsageCounts(
  projects: Project[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const project of projects) {
    if (project.deletedAt || !project.picId) continue;
    counts[project.picId] = (counts[project.picId] || 0) + 1;
  }
  return counts;
}

export type MatrixCoverageIssueType =
  | "NO_ACTIVE_TIER"
  | "EMPTY_LEVELS"
  | "OVERLAP"
  | "GAP";

export interface MatrixCoverageIssue {
  type: MatrixCoverageIssueType;
  severity: "danger" | "warning";
  message: string;
  tierIds: string[];
}

/** Menganalisis kesehatan cakupan rentang nominal dan level pada Matriks Approval AFCE. */
export function analyzeApprovalMatrixCoverage(
  matrix: ApprovalMatrixRule[]
): MatrixCoverageIssue[] {
  const issues: MatrixCoverageIssue[] = [];
  const activeTiers = (matrix ?? []).filter((t) => t.active);

  if (activeTiers.length === 0) {
    issues.push({
      type: "NO_ACTIVE_TIER",
      severity: "danger",
      message:
        "Belum ada tier persetujuan AFCE yang aktif. Aktifkan minimal satu tier agar pengajuan AFCE memiliki alur persetujuan.",
      tierIds: [],
    });
    return issues;
  }

  for (const tier of activeTiers) {
    const activeLevelsCount = (tier.levels ?? []).filter(Boolean).length;
    if (activeLevelsCount === 0) {
      issues.push({
        type: "EMPTY_LEVELS",
        severity: "warning",
        message: `Tier "${tier.tierName}" aktif tetapi belum memiliki level penyetuju wajib. Klik kolom level untuk memilih pejabat penyetuju.`,
        tierIds: [tier.id],
      });
    }
  }

  const sorted = [...activeTiers].sort((a, b) => {
    if (a.minValue !== b.minValue) return a.minValue - b.minValue;
    return a.maxValue - b.maxValue;
  });

  for (let i = 0; i < sorted.length - 1; i++) {
    const prev = sorted[i];
    const next = sorted[i + 1];

    if (next.minValue <= prev.maxValue) {
      const prevMaxLabel =
        prev.maxValue > UNLIMITED_APPROVAL_THRESHOLD
          ? "Tak Terbatas"
          : formatIDR(prev.maxValue);
      issues.push({
        type: "OVERLAP",
        severity: "danger",
        message: `Rentang "${prev.tierName}" (s.d. ${prevMaxLabel}) tumpang tindih dengan "${next.tierName}" (mulai ${formatIDR(next.minValue)}).`,
        tierIds: [prev.id, next.id],
      });
    } else if (
      next.minValue > prev.maxValue + 1 &&
      prev.maxValue <= UNLIMITED_APPROVAL_THRESHOLD
    ) {
      issues.push({
        type: "GAP",
        severity: "warning",
        message: `Terdapat celah pagu antara "${prev.tierName}" dan "${next.tierName}" pada rentang ${formatIDR(prev.maxValue + 1)} s.d. ${formatIDR(next.minValue - 1)}.`,
        tierIds: [prev.id, next.id],
      });
    }
  }

  return issues;
}

/** Mengecek daftar tier aktif lain yang rentangnya tumpang tindih dengan kandidat input. */
export function checkTierRangeOverlap(
  candidate: { minValue: number; maxValue: number },
  matrix: ApprovalMatrixRule[],
  excludeId?: string
): ApprovalMatrixRule[] {
  if (candidate.maxValue < candidate.minValue) return [];
  return (matrix ?? []).filter((tier) => {
    if (!tier.active) return false;
    if (excludeId && tier.id === excludeId) return false;
    return (
      candidate.minValue <= tier.maxValue && tier.minValue <= candidate.maxValue
    );
  });
}

export interface MasterDataGovernanceAlert {
  id: string;
  severity: "warning" | "danger";
  title: string;
  description: string;
  href: string;
  actionLabel: string;
}

export interface BuildMasterDataAlertsInput {
  regions: Region[];
  companies: Company[];
  locations: EstateLocation[];
  blocks: EstateBlock[];
  materials: MaterialCatalogItem[];
  suppliers: Supplier[];
  users: AppUser[];
  approvalMatrix: ApprovalMatrixRule[];
  projectCategories: ProjectCategoryItem[];
  projectTypes: ProjectTypeItem[];
  procurementTypes: ProcurementTypeItem[];
}

/** Menyusun daftar peringatan tata kelola nyata untuk Hub Master Data. */
export function buildMasterDataAlerts(
  input: BuildMasterDataAlertsInput
): MasterDataGovernanceAlert[] {
  const alerts: MasterDataGovernanceAlert[] = [];

  const unassignedActiveUsers = input.users.filter((u) => {
    if (u.status !== "Active") return false;
    const roleUpper = (u.systemRole || u.role || "").toUpperCase();
    if (roleUpper === "ADMIN") return false;
    return (u.assignedCompanyIds ?? []).length === 0;
  });

  if (unassignedActiveUsers.length > 0) {
    alerts.push({
      id: "unassigned-users",
      severity: "warning",
      title: `${unassignedActiveUsers.length} pengguna aktif non-Admin belum memiliki akses PT`,
      description:
        "Akun PIC, Approver, atau Viewer tanpa penugasan PT tidak dapat melihat proyek apa pun (fail-closed).",
      href: "/master-data/users?scope=unassigned",
      actionLabel: "Atur Akses PT",
    });
  }

  const matrixIssues = analyzeApprovalMatrixCoverage(input.approvalMatrix);
  if (matrixIssues.length > 0) {
    const hasDanger = matrixIssues.some((issue) => issue.severity === "danger");
    alerts.push({
      id: "approval-matrix-coverage",
      severity: hasDanger ? "danger" : "warning",
      title: `${matrixIssues.length} temuan pada cakupan Matriks Approval AFCE`,
      description: matrixIssues[0].message,
      href: "/master-data/approval-matrix",
      actionLabel: "Periksa Matriks",
    });
  }

  const emptyModules: Array<{ label: string; href: string }> = [];
  if (input.regions.filter((r) => r.status === "Active").length === 0) {
    emptyModules.push({ label: "Wilayah", href: "/master-data/locations?tab=regions" });
  }
  if (input.companies.filter((c) => c.status === "Active").length === 0) {
    emptyModules.push({ label: "Perusahaan (PT)", href: "/master-data/locations?tab=companies" });
  }
  if (input.locations.filter((l) => l.status === "Active").length === 0) {
    emptyModules.push({ label: "Kebun", href: "/master-data/locations?tab=estates" });
  }
  if (input.blocks.filter((b) => b.status === "Active").length === 0) {
    emptyModules.push({ label: "Blok HGU", href: "/master-data/locations?tab=blocks" });
  }
  if (input.projectCategories.filter((c) => c.status === "Active").length === 0) {
    emptyModules.push({ label: "Kategori Proyek", href: "/master-data/project-categories" });
  }
  if (input.projectTypes.filter((t) => t.status === "Active").length === 0) {
    emptyModules.push({ label: "Tipe Proyek", href: "/master-data/project-types" });
  }
  if (input.procurementTypes.filter((p) => p.status === "Active").length === 0) {
    emptyModules.push({ label: "Tipe Pengadaan", href: "/master-data/procurement-types" });
  }
  if (input.materials.filter((m) => m.status === "Active").length === 0) {
    emptyModules.push({ label: "Katalog Material", href: "/master-data/materials" });
  }
  if (input.suppliers.filter((s) => s.status === "Active").length === 0) {
    emptyModules.push({ label: "Supplier Rekanan", href: "/master-data/suppliers" });
  }

  if (emptyModules.length > 0) {
    const names = emptyModules.slice(0, 3).map((m) => m.label).join(", ");
    const extra = emptyModules.length > 3 ? `, dan ${emptyModules.length - 3} lainnya` : "";
    alerts.push({
      id: "empty-core-modules",
      severity: "warning",
      title: `${emptyModules.length} daftar master data inti belum memiliki entri aktif`,
      description: `Lengkapi ${names}${extra} agar form pembuatan proyek dan pengadaan dapat memilih referensi standar.`,
      href: emptyModules[0].href,
      actionLabel: `Buka ${emptyModules[0].label}`,
    });
  }

  return alerts;
}
