import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeApprovalMatrixCoverage,
  buildClassificationUsageCounts,
  buildLocationUsageCounts,
  buildMasterDataAlerts,
  buildMaterialUsageCounts,
  buildSupplierUsageCounts,
  buildUserUsageCounts,
  checkTierRangeOverlap,
  compareTextId,
  getMaterialUsageCount,
  isDuplicateCode,
  matchesStatusFilter,
  normalizeLookupKey,
  toggleSortState,
  UNLIMITED_APPROVAL_MAX,
} from "@/lib/master-data-utils";
import type {
  ApprovalMatrixRule,
  AppUser,
  EstateBlock,
  Project,
  PurchaseOrder,
  VendorEvaluation,
} from "@/types";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    code: "PRJ-2026-001",
    name: "Normalisasi Parit",
    description: "Deskripsi proyek",
    afceNumber: "AFCE-001",
    afceValue: 100_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui",
    locationId: "loc-1",
    locationName: "Kebun A",
    projectType: "Physical Work",
    procurementType: "Tender",
    status: "In Progress",
    progress: 50,
    baselineStartDate: "2026-01-01",
    baselineEndDate: "2026-06-01",
    targetEndDate: "2026-06-01",
    durationDays: 150,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-03-01",
    workItems: [],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

describe("master-data-utils", () => {
  it("mengelola sorting, status filter, dan deteksi kode duplikat", () => {
    const first = toggleSortState({ key: "code", direction: "asc" }, "code");
    assert.deepEqual(first, { key: "code", direction: "desc" });

    const switched = toggleSortState(first, "name", "asc");
    assert.deepEqual(switched, { key: "name", direction: "asc" });

    assert.ok(compareTextId("KBN-2", "KBN-10") < 0);
    assert.equal(matchesStatusFilter("Active", "ALL"), true);
    assert.equal(matchesStatusFilter("Active", "Active"), true);
    assert.equal(matchesStatusFilter("Inactive", "Active"), false);
    assert.equal(matchesStatusFilter(false, "Inactive"), true);

    const list = [
      { id: "1", code: "KBN-01" },
      { id: "2", code: "KBN-02" },
    ];
    assert.equal(isDuplicateCode(list, (x) => x.code, " kbn-01 "), true);
    assert.equal(isDuplicateCode(list, (x) => x.code, " kbn-01 ", "1"), false);
    assert.equal(isDuplicateCode(list, (x) => x.code, "KBN-99"), false);
  });

  it("menghitung pemakaian lokasi, klasifikasi, material, supplier, dan user tanpa menghitung data terhapus", () => {
    const blocks: EstateBlock[] = [
      {
        id: "blk-1",
        estateId: "loc-1",
        code: "BLK-01",
        name: "Blok A1",
        afdeling: "Afd I",
        cropType: "Sawit",
        plantingYear: 2018,
        hectares: 30,
        status: "Active",
        updatedAt: "2026-01-01",
      },
      {
        id: "blk-2",
        estateId: "loc-1",
        code: "BLK-02",
        name: "Blok A2",
        afdeling: "Afd I",
        cropType: "Sawit",
        plantingYear: 2019,
        hectares: 35,
        status: "Active",
        updatedAt: "2026-01-01",
      },
    ];

    const projects: Project[] = [
      makeProject({
        id: "p1",
        companyId: "cmp-1",
        regionId: "reg-1",
        locationId: "loc-1",
        locationIds: ["loc-1", "loc-2"],
        blockId: "blk-1",
        blockIds: ["blk-1", "blk-2"],
        projectCategoryId: "cat-1",
        projectType: "Physical Work",
        procurementType: "Tender",
        picId: "usr-1",
      }),
      makeProject({
        id: "p2-deleted",
        deletedAt: "2026-02-01",
        companyId: "cmp-1",
        regionId: "reg-1",
        locationId: "loc-1",
        blockId: "blk-1",
        projectCategoryId: "cat-1",
        picId: "usr-1",
      }),
    ];

    const locUsage = buildLocationUsageCounts(projects, blocks);
    assert.equal(locUsage.blocksByEstate["loc-1"], 2);
    assert.equal(locUsage.projectsByLocation["loc-1"], 1);
    assert.equal(locUsage.projectsByLocation["loc-2"], 1);
    assert.equal(locUsage.projectsByBlock["blk-1"], 1);
    assert.equal(locUsage.projectsByBlock["blk-2"], 1);
    assert.equal(locUsage.projectsByCompany["cmp-1"], 1);
    assert.equal(locUsage.projectsByRegion["reg-1"], 1);

    const clsUsage = buildClassificationUsageCounts(projects);
    assert.equal(clsUsage.byCategoryId["cat-1"], 1);
    assert.equal(clsUsage.byProjectTypeName[normalizeLookupKey("Physical Work")], 1);
    assert.equal(clsUsage.byProcurementTypeName[normalizeLookupKey("Tender")], 1);

    const userUsage = buildUserUsageCounts(projects);
    assert.equal(userUsage["usr-1"], 1);

    const pos: PurchaseOrder[] = [
      {
        id: "po-1",
        poNumber: "PO-1",
        relatedPrId: "pr-1",
        relatedPrNumber: "PR-1",
        projectId: "p1",
        projectCode: "PRJ-1",
        workItemId: "wi-1",
        supplierId: "sup-1",
        supplierName: "PT Jaya",
        poDate: "2026-01-10",
        releaseDate: "2026-01-10",
        poValue: 50_000_000,
        status: "Released",
        receiptProgressPercent: 0,
        items: [
          {
            id: "i1",
            poId: "po-1",
            sapMaterialCode: "100234",
            materialName: "Semen Portland",
            volume: 10,
            unit: "Sak",
            unitPrice: 70000,
            totalPrice: 700000,
            receivedVolume: 0,
            remainingVolume: 10,
            status: "Ordered",
          },
          {
            id: "i2",
            poId: "po-1",
            sapMaterialCode: "100234",
            materialName: "Semen Portland",
            volume: 5,
            unit: "Sak",
            unitPrice: 70000,
            totalPrice: 350000,
            receivedVolume: 0,
            remainingVolume: 5,
            status: "Ordered",
          },
        ],
      },
      {
        id: "po-deleted",
        deletedAt: "2026-02-01",
        poNumber: "PO-2",
        relatedPrId: "pr-2",
        relatedPrNumber: "PR-2",
        projectId: "p1",
        projectCode: "PRJ-1",
        workItemId: "wi-1",
        supplierId: "sup-1",
        supplierName: "PT Jaya",
        poDate: "2026-01-11",
        releaseDate: "2026-01-11",
        poValue: 10_000_000,
        status: "Cancelled",
        receiptProgressPercent: 0,
        items: [],
      },
    ];

    const evals: VendorEvaluation[] = [
      {
        id: "ev-1",
        prId: "pr-1",
        prNumber: "PR-1",
        projectId: "p1",
        supplierId: "sup-1",
        supplierName: "PT Jaya",
        evaluatorName: "Andi",
        evaluationDate: "2026-01-05",
        result: "RECOMMENDED",
        notes: "Baik",
        createdAt: "2026-01-05",
      },
    ];

    const matCounts = buildMaterialUsageCounts(pos);
    assert.equal(
      getMaterialUsageCount({ sapCode: "100234", name: "Semen Portland" }, matCounts),
      1
    );

    const supCounts = buildSupplierUsageCounts(pos, evals);
    assert.deepEqual(supCounts["sup-1"], { poCount: 1, evalCount: 1, totalCount: 2 });
  });

  it("menganalisis kesehatan cakupan Matriks Approval AFCE (rapi, celah, overlap, level kosong)", () => {
    const cleanMatrix: ApprovalMatrixRule[] = [
      {
        id: "t1",
        tierName: "Tier 1",
        minValue: 0,
        maxValue: 100_000_000,
        levels: ["WM", "EM", null, null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
      {
        id: "t2",
        tierName: "Tier 2",
        minValue: 100_000_001,
        maxValue: UNLIMITED_APPROVAL_MAX,
        levels: ["WM", "EM", "GEM", null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
    ];
    assert.deepEqual(analyzeApprovalMatrixCoverage(cleanMatrix), []);
    assert.deepEqual(analyzeApprovalMatrixCoverage([]).map((i) => i.type), ["NO_ACTIVE_TIER"]);

    const brokenMatrix: ApprovalMatrixRule[] = [
      {
        id: "t1",
        tierName: "Tier A",
        minValue: 0,
        maxValue: 50_000_000,
        levels: [null, null, null, null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
      {
        id: "t2",
        tierName: "Tier B",
        minValue: 60_000_000,
        maxValue: 200_000_000,
        levels: ["WM", null, null, null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
      {
        id: "t3",
        tierName: "Tier C",
        minValue: 150_000_000,
        maxValue: 500_000_000,
        levels: ["WM", "EM", null, null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
    ];

    const issues = analyzeApprovalMatrixCoverage(brokenMatrix);
    assert.deepEqual(
      issues.map((i) => i.type),
      ["EMPTY_LEVELS", "GAP", "OVERLAP"]
    );

    const overlaps = checkTierRangeOverlap(
      { minValue: 100_000_000, maxValue: 180_000_000 },
      brokenMatrix,
      "t2"
    );
    assert.deepEqual(
      overlaps.map((o) => o.id),
      ["t3"]
    );
  });

  it("membangun peringatan tata kelola nyata untuk Hub Master Data", () => {
    const users: AppUser[] = [
      {
        id: "u1",
        name: "Admin",
        email: "admin@kebun.id",
        role: "ADMIN",
        systemRole: "ADMIN",
        assignedCompanyIds: [],
        status: "Active",
        updatedAt: "2026-01-01",
      },
      {
        id: "u2",
        name: "PIC Tanpa PT",
        email: "pic@kebun.id",
        role: "PIC",
        systemRole: "PIC",
        assignedCompanyIds: [],
        status: "Active",
        updatedAt: "2026-01-01",
      },
    ];

    const alerts = buildMasterDataAlerts({
      regions: [],
      companies: [],
      locations: [],
      blocks: [],
      materials: [],
      suppliers: [],
      users,
      approvalMatrix: [],
      projectCategories: [],
      projectTypes: [],
      procurementTypes: [],
    });

    assert.deepEqual(
      alerts.map((a) => a.id),
      ["unassigned-users", "approval-matrix-coverage", "empty-core-modules"]
    );
  });
});
