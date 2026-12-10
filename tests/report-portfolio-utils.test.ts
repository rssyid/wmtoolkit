import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPortfolioReportRows,
  computeLocationBreakdown,
  computePortfolioSummary,
  countActivePortfolioFilters,
  DEFAULT_PORTFOLIO_FILTER,
  describeActiveFilters,
  extractPortfolioFilterOptions,
  formatCompactIDR,
  matchesPortfolioFilter,
  toCalendarDateKey,
} from "@/lib/report-portfolio-utils";
import type { Project, PurchaseOrder, SPKContract } from "@/types";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    code: "PRJ-2026-001",
    name: "Normalisasi Parit Utama",
    description: "Pekerjaan normalisasi saluran",
    picName: "Budi Santoso",
    afceNumber: "AFCE-2026-001",
    afceValue: 200_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui",
    locationId: "loc-1",
    locationName: "Kebun Sei Rokan",
    regionName: "Riau",
    companyName: "PT Sawit Nusantara",
    projectCategoryName: "Drainase & Parit",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 45,
    baselineStartDate: "2026-08-01",
    baselineEndDate: "2026-10-01",
    targetEndDate: "2026-10-15",
    durationDays: 61,
    scheduleVarianceDays: 14,
    ewsStatus: "Warning",
    lastUpdated: "2026-09-10",
    workItems: [],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

function makePO(overrides: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return {
    id: "po-1",
    poNumber: "PO-001",
    relatedPrId: "pr-1",
    relatedPrNumber: "PR-001",
    projectId: "prj-1",
    projectCode: "PRJ-2026-001",
    workItemId: "wi-1",
    supplierId: "sup-1",
    supplierName: "PT Baja Makmur",
    poDate: "2026-08-05",
    releaseDate: "2026-08-06",
    poValue: 60_000_000,
    status: "Released",
    items: [],
    receiptProgressPercent: 50,
    ...overrides,
  };
}

function makeSPK(overrides: Partial<SPKContract> = {}): SPKContract {
  return {
    id: "spk-1",
    uspkId: "uspk-1",
    uspkNumber: "USPK-001",
    projectId: "prj-1",
    projectCode: "PRJ-2026-001",
    spkNumber: "SPK-001",
    vendorName: "CV Karya Mandiri",
    value: 40_000_000,
    startDate: "2026-08-10",
    endDate: "2026-09-30",
    status: "ACTIVE",
    createdBy: "Admin",
    createdAt: "2026-08-10",
    ...overrides,
  };
}

describe("report-portfolio-utils", () => {
  const projects: Project[] = [
    makeProject({ id: "prj-1", locationName: "Kebun Sei Rokan", regionName: "Riau" }),
    makeProject({
      id: "prj-2",
      code: "PRJ-2026-002",
      name: "Pintu Air Blok B",
      locationName: "Kebun Mentaya",
      regionName: "Kalimantan Tengah",
      status: "Completed",
      ewsStatus: "Normal",
      scheduleVarianceDays: 0,
      afceValue: 100_000_000,
      progress: 100,
      targetEndDate: "2026-09-20",
      revisions: [
        {
          id: "rev-1",
          revisionNumber: 1,
          previousEndDate: "2026-09-10",
          newEndDate: "2026-09-20",
          extendedWeeks: 2,
          reason: "Cuaca",
          revisedAt: "2026-09-01",
          revisedBy: "PIC",
          approvalStatus: "Approved",
        },
      ],
    }),
    makeProject({
      id: "prj-deleted",
      code: "PRJ-DEL",
      deletedAt: "2026-09-01",
    }),
  ];

  const pos: PurchaseOrder[] = [
    makePO({ id: "po-1", projectId: "prj-1", poValue: 60_000_000 }),
    makePO({ id: "po-cancelled", projectId: "prj-1", poValue: 25_000_000, status: "Cancelled" }),
    makePO({ id: "po-deleted", projectId: "prj-1", poValue: 15_000_000, deletedAt: "2026-08-20" }),
  ];

  const spks: SPKContract[] = [
    makeSPK({ id: "spk-1", projectId: "prj-1", value: 40_000_000 }),
    makeSPK({ id: "spk-del", projectId: "prj-2", value: 30_000_000, deletedAt: "2026-08-25" }),
  ];

  it("mengekstrak opsi filter unik dan mengabaikan proyek terhapus", () => {
    const opts = extractPortfolioFilterOptions(projects);
    assert.deepEqual(opts.regions, ["Kalimantan Tengah", "Riau"]);
    assert.deepEqual(opts.locations, ["Kebun Mentaya", "Kebun Sei Rokan"]);
  });

  it("membangun baris laporan dan menghitung komitmen PO/SPK tanpa entri batal/hapus", () => {
    const rows = buildPortfolioReportRows(projects, pos, spks, DEFAULT_PORTFOLIO_FILTER);
    assert.equal(rows.length, 2);

    const row1 = rows.find((r) => r.id === "prj-1")!;
    assert.equal(row1.poCommittedValue, 60_000_000);
    assert.equal(row1.spkCommittedValue, 40_000_000);
    assert.equal(row1.totalCommittedValue, 100_000_000);
    assert.equal(row1.remainingAfceValue, 100_000_000);
    assert.equal(row1.budgetAbsorptionPercent, 50);
    assert.equal(row1.poCount, 1);

    const delayedOnly = buildPortfolioReportRows(projects, pos, spks, {
      ...DEFAULT_PORTFOLIO_FILTER,
      ewsStatus: "delayed",
    });
    assert.deepEqual(delayedOnly.map((r) => r.id), ["prj-1"]);
  });

  it("menghitung ringkasan portofolio dan breakdown lokasi dengan benar", () => {
    const rows = buildPortfolioReportRows(projects, pos, spks, DEFAULT_PORTFOLIO_FILTER);
    const summary = computePortfolioSummary(rows);

    assert.equal(summary.totalProjects, 2);
    assert.equal(summary.inProgressCount, 1);
    assert.equal(summary.completedCount, 1);
    assert.equal(summary.delayedCount, 1);
    assert.equal(summary.totalAfceValue, 300_000_000);
    assert.equal(summary.totalCommittedValue, 100_000_000);
    assert.equal(summary.overallAbsorptionPercent, 33);
    assert.equal(summary.avgProgress, 73);
    assert.equal(summary.totalRevisions, 1);

    const emptySummary = computePortfolioSummary([]);
    assert.equal(emptySummary.overallAbsorptionPercent, 0);
    assert.equal(emptySummary.avgProgress, 0);

    const breakdown = computeLocationBreakdown(rows);
    assert.equal(breakdown[0].locationName, "Kebun Sei Rokan");
    assert.equal(breakdown[0].absorptionPercent, 50);
  });

  it("menghitung filter aktif dan memformat nominal ringkas", () => {
    const customFilter = {
      ...DEFAULT_PORTFOLIO_FILTER,
      search: "Parit",
      regionName: "Riau",
      ewsStatus: "delayed",
    };
    assert.equal(countActivePortfolioFilters(customFilter), 3);
    const labels = describeActiveFilters(customFilter);
    assert.ok(labels.includes("Region: Riau"));
    assert.ok(labels.includes("EWS: Terlambat / Peringatan"));

    assert.equal(formatCompactIDR(1_500_000_000), "Rp1,5 miliar");
    assert.equal(formatCompactIDR(250_000_000), "Rp250 juta");
    assert.equal(formatCompactIDR(0), "Rp0");
  });

  it("menyaring rentang tanggal portofolio konsisten pada kalender WIB", () => {
    assert.equal(toCalendarDateKey("2026-10-23"), "2026-10-23");
    assert.equal(toCalendarDateKey("2026-10-23T17:30:00.000Z"), "2026-10-24");

    const prjExact = makeProject({ targetEndDate: "2026-10-24" });
    const prjUtcCrossMidnight = makeProject({ targetEndDate: "2026-10-23T17:30:00.000Z" });
    const prjBefore = makeProject({ targetEndDate: "2026-10-22" });

    const rangeFilter = {
      ...DEFAULT_PORTFOLIO_FILTER,
      dateFrom: "2026-10-24",
      dateTo: "2026-10-24",
    };

    assert.equal(matchesPortfolioFilter(prjExact, rangeFilter), true);
    assert.equal(matchesPortfolioFilter(prjUtcCrossMidnight, rangeFilter), true);
    assert.equal(matchesPortfolioFilter(prjBefore, rangeFilter), false);
  });

  it("mendukung filter Multi-PT (companyNames) untuk 1 PT maupun banyak PT sekaligus", () => {
    const pPt1 = makeProject({ id: "p-pt1", companyName: "PT PTW" });
    const pPt2 = makeProject({ id: "p-pt2", companyName: "PT KPP" });
    const pPt3 = makeProject({ id: "p-pt3", companyName: "PT BGA" });

    const singlePt = buildPortfolioReportRows([pPt1, pPt2, pPt3], [], [], {
      ...DEFAULT_PORTFOLIO_FILTER,
      companyNames: ["PT PTW"],
    });
    assert.deepEqual(singlePt.map((r) => r.id), ["p-pt1"]);

    const multiPt = buildPortfolioReportRows([pPt1, pPt2, pPt3], [], [], {
      ...DEFAULT_PORTFOLIO_FILTER,
      companyNames: ["PT PTW", "PT BGA"],
    });
    assert.deepEqual(multiPt.map((r) => r.id), ["p-pt1", "p-pt3"]);

    const customFilter = {
      ...DEFAULT_PORTFOLIO_FILTER,
      companyNames: ["PT PTW", "PT BGA"],
    };
    assert.equal(countActivePortfolioFilters(customFilter), 1);
    assert.ok(describeActiveFilters(customFilter).includes("Perusahaan: PT PTW, PT BGA"));
  });
});
