import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildWmSummaryReport,
  formatLastUpdateLabel,
  formatQuantityBreakdown,
  formatShortDayMonth,
  mergeQuantityEntries,
  type WmSummaryInput,
} from "@/lib/report-wm-summary-utils";
import { DEFAULT_PORTFOLIO_FILTER } from "@/lib/report-portfolio-utils";
import type {
  AFCEDocument,
  DailyProgressRecord,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  WorkItem,
} from "@/types";

function makeWorkItem(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: "wi-mat-1",
    projectId: "prj-1",
    name: "FLAP GATE HDPE STD1 150600-1",
    type: "Material",
    weight: 50,
    startDate: "2026-04-01",
    endDate: "2026-11-25",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 60,
    status: "In Progress",
    phase: "Supporting Materials",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    code: "PRJ-001",
    name: "Pembangunan Pintu Klep Otomatis",
    description: "Pemasangan pintu klep saluran utama",
    picName: "Budi",
    afceNumber: "AFCE-001",
    afceValue: 100_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui Direksi",
    locationId: "loc-1",
    locationName: "Kebun THIP 1",
    companyName: "THIP",
    projectCategoryName: "BANGUNAN AIR",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 60,
    baselineStartDate: "2026-04-01",
    baselineEndDate: "2026-11-25",
    targetEndDate: "2026-11-25",
    durationDays: 238,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-11-30",
    workItems: [makeWorkItem()],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

function emptyInput(overrides: Partial<WmSummaryInput> = {}): WmSummaryInput {
  return {
    projects: [],
    afces: [],
    prs: [],
    pos: [],
    grs: [],
    spkContracts: [],
    dailyProgress: [],
    weeklyProgress: [],
    ...overrides,
  };
}

describe("report-wm-summary-utils", () => {
  it("memformat tanggal ringkas dd/MM dan label Last update Bahasa Indonesia", () => {
    assert.equal(formatShortDayMonth("2026-04-07"), "07/04");
    assert.equal(formatShortDayMonth("2026-11-25T10:30:00Z"), "25/11");
    assert.equal(formatShortDayMonth(null), "-");
    assert.equal(formatShortDayMonth(""), "-");

    assert.equal(formatLastUpdateLabel("2026-11-30"), "30 November");
    assert.equal(formatLastUpdateLabel("2026-08-05"), "5 Agustus");
  });

  it("hanya memasukkan WorkItem pembelian (bukan pekerjaan fisik murni) dan memisahkan beberapa pembelian dalam 1 proyek", () => {
    const wiPhysical = makeWorkItem({
      id: "wi-phys-1",
      name: "Pemasangan Bronjong Batu & Cerucuk",
      type: "Physical",
      phase: "Physical Execution",
      procurementType: "Swakelola",
      endDate: "2026-12-20",
    });
    const wiSiphon20 = makeWorkItem({
      id: "wi-mat-1",
      name: "SIPHON UNDERPASS 20\"-28M",
      unitCount: 17,
      poDeadlineDate: "2026-08-31",
      materialDeadlineDate: "2026-10-31",
      endDate: "2026-12-31",
      notes: "Material pipa siphon 20 inci",
    });
    const wiSiphon40 = makeWorkItem({
      id: "wi-mat-2",
      name: "SIPHON UNDERPASS 40\"X60M",
      unitCount: 7,
      poDeadlineDate: "2026-08-31",
      endDate: "2026-12-31",
      status: "Completed",
      notes: "Siphon 40 selesai diterima",
    });

    const project = makeProject({
      id: "prj-1",
      workItems: [wiPhysical, wiSiphon20, wiSiphon40],
    });

    const afces: AFCEDocument[] = [
      {
        id: "afce-1",
        afceNumber: "AFCE-001",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        projectName: project.name,
        value: 100_000_000,
        status: "Approved",
        currentLevel: 1,
        requiredLevels: 1,
        currentApproverRole: "WM",
        approvedAt: "2026-05-26",
        sapDocNumber: "SAP-1",
        history: [],
      },
    ];

    const prs: PurchaseRequisition[] = [
      {
        id: "pr-1",
        prNumber: "PR-001",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-mat-1",
        workItemName: wiSiphon20.name,
        releaseDate: "2026-08-15",
        prType: "Material",
        description: "PR Siphon 20",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "SAP-PR1",
        createdAt: "2026-08-15",
      },
      {
        id: "pr-2",
        prNumber: "PR-002",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-mat-1",
        workItemName: wiSiphon20.name,
        releaseDate: "2026-09-01",
        prType: "Material",
        description: "PR Susulan Siphon 20",
        status: "Released",
        linkedPoCount: 0,
        sapPrNumber: "SAP-PR2",
        createdAt: "2026-09-01",
      },
    ];

    const pos: PurchaseOrder[] = [
      {
        id: "po-1",
        poNumber: "PO-001",
        relatedPrId: "pr-1",
        relatedPrNumber: "PR-001",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-mat-1",
        supplierId: "sup-1",
        supplierName: "PT Pipa",
        poDate: "2026-08-26",
        releaseDate: "2026-08-26",
        poValue: 50_000_000,
        status: "Released",
        receiptProgressPercent: 40,
        items: [
          {
            id: "it-1",
            poId: "po-1",
            materialName: "Siphon 20",
            sapMaterialCode: "MAT-1",
            volume: 85,
            unit: "btg",
            unitPrice: 500_000,
            totalPrice: 42_500_000,
            receivedVolume: 40,
            remainingVolume: 45,
            status: "Partially Received",
          },
        ],
      },
      {
        id: "po-2",
        poNumber: "PO-002",
        relatedPrId: "pr-9",
        relatedPrNumber: "PR-009",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-mat-2",
        supplierId: "sup-1",
        supplierName: "PT Pipa",
        poDate: "2026-08-21",
        releaseDate: "2026-08-21",
        poValue: 40_000_000,
        status: "Closed",
        receiptProgressPercent: 100,
        items: [
          {
            id: "it-2",
            poId: "po-2",
            materialName: "Siphon 40",
            sapMaterialCode: "MAT-2",
            volume: 70,
            unit: "btg",
            unitPrice: 500_000,
            totalPrice: 35_000_000,
            receivedVolume: 70,
            remainingVolume: 0,
            status: "Received",
          },
        ],
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], afces, prs, pos }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    assert.equal(report.reportTitle, "Summary Project WM - THIP");
    assert.equal(report.lastUpdateLabel, "30 November");
    assert.equal(report.totalProjects, 1);
    assert.equal(report.totalItems, 3);
    assert.equal(report.grandTotalUnits, 92);

    const rows = report.groups[0].rows;
    assert.equal(rows[0].rowKey, "po:po-1");
    assert.equal(rows[0].rowKind, "po");
    assert.equal(rows[0].itemName, "Siphon 20");
    assert.equal(rows[0].workItemName, "SIPHON UNDERPASS 20\"-28M");
    assert.equal(rows[0].poNumber, "PO-001");
    assert.equal(rows[0].prNumber, "PR-001");
    assert.equal(rows[0].prCreateDate, "2026-08-15");
    assert.equal(rows[0].poSpkDate, "2026-08-26");
    assert.equal(rows[0].materialOnsitePercent, 47);
    assert.equal(rows[0].unitDisplay, "85 btg");
    assert.equal(rows[0].materialDeadlineDate, "2026-10-31");
    assert.equal(rows[0].riskStatus, "Delay");
    assert.equal(rows[0].remarks, "Material pipa siphon 20 inci");

    assert.equal(rows[1].rowKey, "pr:pr-2");
    assert.equal(rows[1].rowKind, "pr");
    assert.equal(rows[1].prNumber, "PR-002");
    assert.equal(rows[1].prCreateDate, "2026-09-01");
    assert.equal(rows[1].poSpkDate, null);
    assert.equal(rows[1].materialOnsitePercent, null);
    assert.equal(rows[1].unitDisplay, "-");

    assert.equal(rows[2].rowKey, "po:po-2");
    assert.equal(rows[2].itemName, "Siphon 40");
    assert.equal(rows[2].workItemName, "SIPHON UNDERPASS 40\"X60M");
    assert.equal(rows[2].poNumber, "PO-002");
    assert.equal(rows[2].prCreateDate, null);
    assert.equal(rows[2].poSpkDate, "2026-08-21");
    assert.equal(rows[2].materialOnsitePercent, 100);
    assert.equal(rows[2].unitDisplay, "7 Unit");
    assert.equal(rows[2].materialDeadlineDate, "2026-12-31");
    assert.equal(rows[2].materialDeadlineSource, "work_item");
    assert.equal(rows[2].riskStatus, "Done");
  });

  it("mengaitkan PR/PO tanpa workItemId ke item pembelian tunggal serta menguji fallback WBS, GR/Progress, dan Delay", () => {
    const wiTender = makeWorkItem({
      id: "wi-tender",
      projectId: "prj-2",
      name: "Tender Jasa Pasang",
      type: "Physical",
      phase: "Tender",
      procurementType: "Tender",
      endDate: "2026-07-30",
      status: "Completed",
    });
    const wiWeir = makeWorkItem({
      id: "wi-weir",
      projectId: "prj-2",
      name: "WEIR BESI STD1 120300",
      type: "Material",
      phase: "Supporting Materials",
      unitCount: 3,
      endDate: "2026-11-20",
      status: "In Progress",
      notes: "Catatan awal item weir",
    });
    const project = makeProject({
      id: "prj-2",
      code: "PRJ-002",
      workItems: [wiTender, wiWeir],
    });

    const prs: PurchaseRequisition[] = [
      {
        id: "pr-legacy",
        prNumber: "PR-LEG-1",
        projectId: "prj-2",
        projectCode: "PRJ-002",
        workItemId: "",
        workItemName: "",
        releaseDate: "2026-08-05",
        prType: "Material",
        description: "PR Weir",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "SAP-PR-LEG",
        createdAt: "2026-08-05",
      },
    ];

    const pos: PurchaseOrder[] = [
      {
        id: "po-legacy",
        poNumber: "PO-LEG-1",
        relatedPrId: "pr-legacy",
        relatedPrNumber: "PR-LEG-1",
        projectId: "prj-2",
        projectCode: "PRJ-002",
        workItemId: "",
        supplierId: "sup-1",
        supplierName: "PT Besi",
        poDate: "2026-09-02",
        releaseDate: "2026-09-02",
        poValue: 30_000_000,
        status: "Released",
        items: [],
        receiptProgressPercent: 80,
      },
    ];

    const grs: GoodsReceipt[] = [
      {
        id: "gr-1",
        grNumber: "GR-1",
        poId: "po-legacy",
        poNumber: "PO-LEG-1",
        receiptDate: "2026-11-29",
        itemId: "",
        materialName: "Plat Besi",
        receivedVolume: 10,
        unit: "lbr",
        notes: "Material Plat dan Angle Bar tiba di KPP 29/11",
        recordedBy: "Gudang",
      },
    ];

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-1",
        projectId: "prj-2",
        workItemId: "wi-weir",
        workItemName: wiWeir.name,
        date: "2026-11-25",
        activity: "Cek logistik",
        progressPercent: 80,
        weather: "Cerah",
        notes: "Progress logistik lama",
        recordedAt: "2026-11-25T09:00:00Z",
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], prs, pos, grs, dailyProgress }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    assert.equal(report.totalItems, 1);
    const row = report.groups[0].rows[0];
    assert.equal(row.prCreateDate, "2026-08-05");
    assert.equal(row.poSpkDate, "2026-09-02");
    assert.equal(row.materialOnsitePercent, 80);
    assert.equal(row.poDeadlineDate, "2026-07-30");
    assert.equal(row.poDeadlineSource, "wbs");
    assert.equal(row.materialDeadlineDate, "2026-11-20");
    assert.equal(row.materialDeadlineSource, "work_item");
    assert.equal(row.autoRiskStatus, "Delay");
    assert.equal(row.riskStatus, "Delay");
    assert.equal(row.remarks, "Material Plat dan Angle Bar tiba di KPP 29/11");
    assert.equal(row.remarksSource, "gr");
  });

  it("mengelompokkan per kategori proyek dengan reset nomor urut 1..N dan Tanpa Kategori di akhir", () => {
    const p1 = makeProject({
      id: "1",
      code: "PRJ-01",
      projectCategoryName: "JALAN & JEMBATAN",
      companyName: "PT A",
      locationName: "Kebun Alpha",
      workItems: [makeWorkItem({ id: "w-1", projectId: "1", name: "Gorong-Gorong", unitCount: 5 })],
    });
    const p2 = makeProject({
      id: "2",
      code: "PRJ-02",
      projectCategoryName: "BANGUNAN AIR",
      companyName: "PT B",
      locationName: "Kebun Beta",
      workItems: [makeWorkItem({ id: "w-2", projectId: "2", name: "Flap Gate", unitCount: 10 })],
    });
    const p3 = makeProject({
      id: "3",
      code: "PRJ-03",
      projectCategoryName: "",
      companyName: "PT A",
      locationName: "Kebun Alpha",
      workItems: [makeWorkItem({ id: "w-3", projectId: "3", name: "Batu Bronjong", unitCount: 4 })],
    });
    const p4NoPurchase = makeProject({
      id: "4",
      code: "PRJ-04",
      projectCategoryName: "BANGUNAN AIR",
      companyName: "PT A",
      locationName: "Kebun Alpha",
      workItems: [
        makeWorkItem({
          id: "w-4",
          projectId: "4",
          name: "Galian Saluran",
          type: "Physical",
          phase: "Physical Execution",
          procurementType: "Swakelola",
        }),
      ],
    });

    const reportAll = buildWmSummaryReport(
      emptyInput({ projects: [p1, p2, p3, p4NoPurchase] }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-10-01"
    );

    assert.equal(reportAll.totalItems, 3);
    assert.equal(reportAll.totalProjects, 3);
    assert.deepEqual(
      reportAll.groups.map((g) => g.categoryName),
      ["BANGUNAN AIR", "JALAN & JEMBATAN", "Tanpa Kategori"]
    );
    assert.equal(reportAll.grandTotalUnits, 19);

    const reportFilteredLoc = buildWmSummaryReport(
      emptyInput({ projects: [p1, p2, p3, p4NoPurchase] }),
      { ...DEFAULT_PORTFOLIO_FILTER, locationName: "Kebun Alpha" },
      "2026-10-01"
    );
    assert.equal(reportFilteredLoc.reportTitle, "Summary Project WM - Kebun Alpha");
    assert.equal(reportFilteredLoc.totalItems, 2);
    assert.equal(reportFilteredLoc.grandTotalUnits, 9);
    assert.equal(reportFilteredLoc.grandTotalUnitsDisplay, "9 Unit");

    const reportMultiPt = buildWmSummaryReport(
      emptyInput({ projects: [p1, p2, p3, p4NoPurchase] }),
      { ...DEFAULT_PORTFOLIO_FILTER, companyNames: ["PT A", "PT B"] },
      "2026-10-01"
    );
    assert.equal(reportMultiPt.reportTitle, "Summary Project WM - PT A dan PT B");
    assert.equal(reportMultiPt.totalItems, 3);
  });

  it("menarik kuantitas beserta satuan dari PoItem (multi-satuan & normalisasi casing), override manual desimal, dan menjumlahkan TOTAL per satuan", () => {
    const wi1 = makeWorkItem({
      id: "wi-po-multi",
      projectId: "prj-1",
      name: "Pembelian Bronjong & Semen",
    });
    const wi2 = makeWorkItem({
      id: "wi-po-case",
      projectId: "prj-1",
      name: "Pembelian Batu Pecah",
    });
    const wi3Manual = makeWorkItem({
      id: "wi-manual-dec",
      projectId: "prj-1",
      name: "Timbunan Pilihan",
      unitCount: 12.5,
      unitLabel: "m3",
    });

    const project = makeProject({
      id: "prj-1",
      workItems: [wi1, wi2, wi3Manual],
    });

    const pos: PurchaseOrder[] = [
      {
        id: "po-a",
        poNumber: "PO-A",
        relatedPrId: "pr-a",
        relatedPrNumber: "PR-A",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-po-multi",
        supplierId: "s-1",
        supplierName: "PT A",
        poDate: "2026-11-23",
        releaseDate: "2026-11-23",
        poValue: 100_000_000,
        status: "Closed",
        receiptProgressPercent: 100,
        items: [
          {
            id: "it-a1",
            poId: "po-a",
            materialName: "Bronjong",
            sapMaterialCode: "M1",
            volume: 1,
            unit: "Tongkang",
            unitPrice: 50_000_000,
            totalPrice: 50_000_000,
            receivedVolume: 1,
            remainingVolume: 0,
            status: "Received",
          },
          {
            id: "it-a2",
            poId: "po-a",
            materialName: "Semen",
            sapMaterialCode: "M2",
            volume: 100,
            unit: "Sak",
            unitPrice: 100_000,
            totalPrice: 10_000_000,
            receivedVolume: 100,
            remainingVolume: 0,
            status: "Received",
          },
        ],
      },
      {
        id: "po-b",
        poNumber: "PO-B",
        relatedPrId: "pr-b",
        relatedPrNumber: "PR-B",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-po-case",
        supplierId: "s-2",
        supplierName: "PT B",
        poDate: "2026-11-24",
        releaseDate: "2026-11-24",
        poValue: 50_000_000,
        status: "Released",
        receiptProgressPercent: 50,
        items: [
          {
            id: "it-b1",
            poId: "po-b",
            materialName: "Batu 10/15",
            sapMaterialCode: "M3",
            volume: 50,
            unit: "m3",
            unitPrice: 300_000,
            totalPrice: 15_000_000,
            receivedVolume: 25,
            remainingVolume: 25,
            status: "Partially Received",
          },
          {
            id: "it-b2",
            poId: "po-b",
            materialName: "Batu 20/30",
            sapMaterialCode: "M4",
            volume: 50,
            unit: "M3",
            unitPrice: 300_000,
            totalPrice: 15_000_000,
            receivedVolume: 25,
            remainingVolume: 25,
            status: "Partially Received",
          },
        ],
      },
    ];

    const merged = mergeQuantityEntries([
      { quantity: 50, unit: "m3" },
      { quantity: 50, unit: "M3" },
    ]);
    assert.equal(formatQuantityBreakdown(merged), "100 m3");

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], pos }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    const rows = report.groups[0].rows;
    // Diurutkan berdasarkan workItemName: Pembelian Batu Pecah, Pembelian Bronjong & Semen, Timbunan Pilihan
    assert.equal(rows[0].itemName, "Batu 10/15, Batu 20/30");
    assert.equal(rows[0].workItemName, "Pembelian Batu Pecah");
    assert.equal(rows[0].poNumber, "PO-B");
    assert.equal(rows[0].poItemDetails.length, 2);
    assert.equal(rows[0].unitDisplay, "100 m3");
    assert.equal(rows[0].unitSource, "po");

    assert.equal(rows[1].itemName, "Bronjong, Semen");
    assert.equal(rows[1].workItemName, "Pembelian Bronjong & Semen");
    assert.equal(rows[1].poNumber, "PO-A");
    assert.equal(rows[1].poItemDetails.length, 2);
    assert.equal(rows[1].unitDisplay, "1 Tongkang, 100 Sak");
    assert.equal(rows[1].unitSource, "po");

    assert.equal(rows[2].itemName, "Timbunan Pilihan");
    assert.equal(rows[2].rowKind, "work_item");
    assert.equal(rows[2].unitDisplay, "12,5 m3");
    assert.equal(rows[2].unitSource, "manual");

    assert.equal(
      report.groups[0].subtotalUnitsDisplay,
      "112,5 m3, 1 Tongkang, 100 Sak"
    );
    assert.equal(
      report.grandTotalUnitsDisplay,
      "112,5 m3, 1 Tongkang, 100 Sak"
    );
  });

  it("memprioritaskan releaseDate PR serta menarik Deadline PO dari PR dan Deadline Material dari PO", () => {
    const wi = makeWorkItem({
      id: "wi-int",
      projectId: "prj-int",
      name: "Pembelian Pipa HDPE",
      endDate: "2026-12-20",
    });
    const project = makeProject({
      id: "prj-int",
      workItems: [wi],
    });
    const prs: PurchaseRequisition[] = [
      {
        id: "pr-int",
        prNumber: "PR-INT-1",
        projectId: "prj-int",
        projectCode: "PRJ-001",
        workItemId: "wi-int",
        workItemName: wi.name,
        releaseDate: "2026-08-23",
        poDeadlineDate: "2026-09-05",
        prType: "Material",
        description: "PR Pipa",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "1001",
        createdAt: "2026-11-24",
      },
    ];
    const pos: PurchaseOrder[] = [
      {
        id: "po-int",
        poNumber: "PO-INT-1",
        relatedPrId: "pr-int",
        relatedPrNumber: "PR-INT-1",
        projectId: "prj-int",
        projectCode: "PRJ-001",
        workItemId: "wi-int",
        supplierId: "sup-1",
        supplierName: "PT Pipa",
        poDate: "2026-08-28",
        releaseDate: "2026-08-30",
        materialDeadlineDate: "2026-10-15",
        poValue: 25_000_000,
        status: "Released",
        receiptProgressPercent: 0,
        items: [
          {
            id: "it-int",
            poId: "po-int",
            materialName: "Pipa HDPE",
            sapMaterialCode: "M-HDPE",
            volume: 20,
            unit: "Btg",
            unitPrice: 1_250_000,
            totalPrice: 25_000_000,
            receivedVolume: 0,
            remainingVolume: 20,
            status: "Ordered",
          },
        ],
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], prs, pos }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    const row = report.groups[0].rows[0];
    assert.equal(row.itemName, "Pipa HDPE");
    assert.equal(row.poNumber, "PO-INT-1");
    assert.equal(row.prCreateDate, "2026-08-23");
    assert.equal(row.poDeadlineDate, "2026-09-05");
    assert.equal(row.poDeadlineSource, "pr");
    assert.equal(row.materialDeadlineDate, "2026-10-15");
    assert.equal(row.materialDeadlineSource, "po");
  });

  it("memecah 1 WorkItem dengan 2 PO berbeda menjadi baris per nomor PO beserta material, tanggal, dan GR terisolasi", () => {
    const wi = makeWorkItem({
      id: "wi-split",
      projectId: "prj-split",
      name: "Pembelian Bronjong Batu & Cerucuk",
      unitCount: 99,
      unitLabel: "Paket",
      endDate: "2026-12-20",
    });
    const project = makeProject({
      id: "prj-split",
      code: "PRJ-2026-001",
      workItems: [wi],
    });
    const prs: PurchaseRequisition[] = [
      {
        id: "pr-1",
        prNumber: "PR-2026-0001",
        projectId: "prj-split",
        projectCode: "PRJ-2026-001",
        workItemId: "wi-split",
        workItemName: wi.name,
        releaseDate: "2026-11-26",
        poDeadlineDate: "2026-11-28",
        prType: "Material",
        description: "PR Bronjong",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "1",
        createdAt: "2026-11-26",
      },
      {
        id: "pr-2",
        prNumber: "PR-2026-0002",
        projectId: "prj-split",
        projectCode: "PRJ-2026-001",
        workItemId: "wi-split",
        workItemName: wi.name,
        releaseDate: "2026-11-27",
        poDeadlineDate: "2026-11-29",
        prType: "Material",
        description: "PR Semen",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "2",
        createdAt: "2026-11-27",
      },
    ];
    const pos: PurchaseOrder[] = [
      {
        id: "po-1",
        poNumber: "PO-2026-0001",
        relatedPrId: "pr-1",
        relatedPrNumber: "PR-2026-0001",
        projectId: "prj-split",
        projectCode: "PRJ-2026-001",
        workItemId: "wi-split",
        supplierId: "sup-1",
        supplierName: "PT Wira",
        poDate: "2026-11-24",
        releaseDate: "2026-11-24",
        materialDeadlineDate: "2026-12-05",
        poValue: 50_000_000,
        status: "Closed",
        receiptProgressPercent: 100,
        items: [
          {
            id: "it-1",
            poId: "po-1",
            materialName: "Bronjong 1 Tongkang",
            sapMaterialCode: "MAT-B1",
            volume: 1,
            unit: "Tongkang",
            unitPrice: 50_000_000,
            totalPrice: 50_000_000,
            receivedVolume: 1,
            remainingVolume: 0,
            status: "Received",
          },
        ],
      },
      {
        id: "po-3",
        poNumber: "PO-2026-0003",
        relatedPrId: "pr-2",
        relatedPrNumber: "PR-2026-0002",
        projectId: "prj-split",
        projectCode: "PRJ-2026-001",
        workItemId: "wi-split",
        supplierId: "sup-2",
        supplierName: "PT Semen",
        poDate: "2026-11-26",
        releaseDate: "2026-11-26",
        materialDeadlineDate: "2026-12-10",
        poValue: 10_000_000,
        status: "Released",
        receiptProgressPercent: 40,
        items: [
          {
            id: "it-3",
            poId: "po-3",
            materialName: "Semen Portland Tipe 1 (50kg)",
            sapMaterialCode: "MAT-S1",
            volume: 100,
            unit: "Sak",
            unitPrice: 100_000,
            totalPrice: 10_000_000,
            receivedVolume: 40,
            remainingVolume: 60,
            status: "Partially Received",
          },
        ],
      },
    ];
    const grs: GoodsReceipt[] = [
      {
        id: "gr-1",
        grNumber: "GR-001",
        poId: "po-1",
        poNumber: "PO-2026-0001",
        receiptDate: "2026-11-28",
        itemId: "it-1",
        materialName: "Bronjong 1 Tongkang",
        receivedVolume: 1,
        unit: "Tongkang",
        notes: "Bronjong tiba lengkap di dermaga",
        recordedBy: "Gudang",
      },
      {
        id: "gr-2",
        grNumber: "GR-002",
        poId: "po-3",
        poNumber: "PO-2026-0003",
        receiptDate: "2026-11-29",
        itemId: "it-3",
        materialName: "Semen Portland Tipe 1 (50kg)",
        receivedVolume: 40,
        unit: "Sak",
        notes: "40 sak diterima tahap pertama",
        recordedBy: "Gudang",
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], prs, pos, grs }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    assert.equal(report.totalItems, 2);
    const rows = report.groups[0].rows;
    assert.equal(rows[0].rowKey, "po:po-1");
    assert.equal(rows[0].itemName, "Bronjong 1 Tongkang");
    assert.equal(rows[0].poNumber, "PO-2026-0001");
    assert.equal(rows[0].prNumber, "PR-2026-0001");
    assert.equal(rows[0].unitDisplay, "1 Tongkang");
    assert.equal(rows[0].prCreateDate, "2026-11-26");
    assert.equal(rows[0].poSpkDate, "2026-11-24");
    assert.equal(rows[0].materialOnsitePercent, 100);
    assert.equal(rows[0].poDeadlineDate, "2026-11-28");
    assert.equal(rows[0].materialDeadlineDate, "2026-12-05");
    assert.equal(rows[0].riskStatus, "Done");
    assert.equal(rows[0].remarks, "Bronjong tiba lengkap di dermaga");
    assert.equal(rows[0].siblingRowCount, 2);

    assert.equal(rows[1].rowKey, "po:po-3");
    assert.equal(rows[1].itemName, "Semen Portland Tipe 1 (50kg)");
    assert.equal(rows[1].poNumber, "PO-2026-0003");
    assert.equal(rows[1].prNumber, "PR-2026-0002");
    assert.equal(rows[1].unitDisplay, "100 Sak");
    assert.equal(rows[1].prCreateDate, "2026-11-27");
    assert.equal(rows[1].poSpkDate, "2026-11-26");
    assert.equal(rows[1].materialOnsitePercent, 40);
    assert.equal(rows[1].poDeadlineDate, "2026-11-29");
    assert.equal(rows[1].materialDeadlineDate, "2026-12-10");
    assert.equal(rows[1].riskStatus, "WIP");
    assert.equal(rows[1].remarks, "40 sak diterima tahap pertama");
    assert.equal(rows[1].siblingRowCount, 2);

    assert.equal(report.grandTotalUnitsDisplay, "1 Tongkang, 100 Sak");
  });

  it("memilih remark terbaru per PO dari indeks GR, log harian, dan log mingguan tanpa bocor antar PO", () => {
    const wi = makeWorkItem({
      id: "wi-idx",
      projectId: "prj-1",
      name: "Pipa HDPE 12 Inci",
    });
    const project = makeProject({
      id: "prj-1",
      workItems: [wi],
    });
    const pos: PurchaseOrder[] = [
      {
        id: "po-a",
        poNumber: "PO-A",
        relatedPrId: "",
        relatedPrNumber: "",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-idx",
        supplierId: "sup-1",
        supplierName: "PT A",
        poDate: "2026-11-01",
        releaseDate: "2026-11-01",
        poValue: 10_000_000,
        status: "Released",
        items: [],
        receiptProgressPercent: 50,
      },
      {
        id: "po-b",
        poNumber: "PO-B",
        relatedPrId: "",
        relatedPrNumber: "",
        projectId: "prj-1",
        projectCode: "PRJ-001",
        workItemId: "wi-idx",
        supplierId: "sup-2",
        supplierName: "PT B",
        poDate: "2026-11-02",
        releaseDate: "2026-11-02",
        poValue: 20_000_000,
        status: "Released",
        items: [],
        receiptProgressPercent: 20,
      },
    ];
    const grs: GoodsReceipt[] = [
      {
        id: "gr-a-old",
        grNumber: "GR-A1",
        poId: "po-a",
        poNumber: "PO-A",
        receiptDate: "2026-11-10",
        itemId: "",
        materialName: "Pipa",
        receivedVolume: 5,
        unit: "Btg",
        notes: "GR lama PO-A",
        recordedBy: "Gudang",
      },
      {
        id: "gr-a-new",
        grNumber: "GR-A2",
        poId: "po-a",
        poNumber: "PO-A",
        receiptDate: "2026-11-28",
        itemId: "",
        materialName: "Pipa",
        receivedVolume: 5,
        unit: "Btg",
        notes: "GR terbaru PO-A",
        recordedBy: "Gudang",
      },
      {
        id: "gr-b-old",
        grNumber: "GR-B1",
        poId: "po-b",
        poNumber: "PO-B",
        receiptDate: "2026-11-12",
        itemId: "",
        materialName: "Pipa",
        receivedVolume: 2,
        unit: "Btg",
        notes: "GR lama PO-B",
        recordedBy: "Gudang",
      },
    ];
    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-newer",
        projectId: "prj-1",
        workItemId: "wi-idx",
        workItemName: wi.name,
        date: "2026-11-25",
        activity: "Cek kedatangan",
        progressPercent: 40,
        weather: "Cerah",
        notes: "Catatan progres WBS 25/11",
        recordedAt: "2026-11-25T10:00:00Z",
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project], pos, grs, dailyProgress }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    assert.equal(report.totalItems, 2);
    const rowA = report.groups[0].rows.find((r) => r.poId === "po-a")!;
    const rowB = report.groups[0].rows.find((r) => r.poId === "po-b")!;
    assert.equal(rowA.remarks, "GR terbaru PO-A");
    assert.equal(rowA.remarksSource, "gr");
    assert.equal(rowB.remarks, "Catatan progres WBS 25/11");
    assert.equal(rowB.remarksSource, "progress");
  });

  it("memakai tanggal kalender WIB pada rentang 00:00-06:59 WIB tanpa bergeser mundur ke hari UTC sebelumnya", () => {
    // 2026-11-25T17:30:00.000Z = 2026-11-26 00:30 WIB
    assert.equal(formatShortDayMonth("2026-11-25T17:30:00.000Z"), "26/11");
    assert.equal(formatLastUpdateLabel("2026-11-25T17:30:00.000Z"), "26 November");

    const wi = makeWorkItem({
      id: "wi-wib",
      endDate: "2026-11-25",
      status: "In Progress",
    });
    const project = makeProject({
      id: "prj-wib",
      targetEndDate: "2026-11-25",
      lastUpdated: "2026-11-25T18:00:00.000Z", // 2026-11-26 01:00 WIB
      workItems: [wi],
    });

    const report = buildWmSummaryReport(
      emptyInput({ projects: [project] }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-25T18:00:00.000Z" // 2026-11-26 01:00 WIB -> target 2026-11-25 sudah lewat (Delay)
    );

    assert.equal(report.lastUpdateDate, "2026-11-26");
    assert.equal(report.lastUpdateLabel, "26 November");
    const row = report.groups[0].rows[0];
    assert.equal(row.riskStatus, "Delay");
  });

  it("memicu status Delay otomatis pada baris PO saat tenggat material manual atau proyek sudah terlewat", () => {
    const wiManualDeadline = makeWorkItem({
      id: "wi-mat-manual",
      projectId: "prj-delay-1",
      name: "Pipa HDPE 16 Inci",
      endDate: "2026-12-31",
      materialDeadlineDate: "2026-11-15",
      status: "In Progress",
    });
    const projectManual = makeProject({
      id: "prj-delay-1",
      code: "PRJ-D1",
      workItems: [wiManualDeadline],
    });

    const wiProjectFallback = makeWorkItem({
      id: "wi-mat-proj",
      projectId: "prj-delay-2",
      name: "Flap Gate Baja",
      endDate: "",
      materialDeadlineDate: null,
      status: "In Progress",
    });
    const projectFallback = makeProject({
      id: "prj-delay-2",
      code: "PRJ-D2",
      materialDeadlineDate: "2026-11-10",
      workItems: [wiProjectFallback],
    });

    const wiOnSchedule = makeWorkItem({
      id: "wi-mat-ok",
      projectId: "prj-ok",
      name: "Pompa Air 10 Inci",
      endDate: "2026-12-31",
      materialDeadlineDate: "2026-12-15",
      status: "In Progress",
    });
    const projectOk = makeProject({
      id: "prj-ok",
      code: "PRJ-OK",
      workItems: [wiOnSchedule],
    });

    const pos: PurchaseOrder[] = [
      {
        id: "po-manual",
        poNumber: "PO-MAN-01",
        relatedPrId: "",
        relatedPrNumber: "",
        projectId: "prj-delay-1",
        projectCode: "PRJ-D1",
        workItemId: "wi-mat-manual",
        supplierId: "sup-1",
        supplierName: "PT Pipa",
        poDate: "2026-10-01",
        releaseDate: "2026-10-01",
        poValue: 25_000_000,
        status: "Released",
        receiptProgressPercent: 50,
        items: [],
      },
      {
        id: "po-proj",
        poNumber: "PO-PRJ-01",
        relatedPrId: "",
        relatedPrNumber: "",
        projectId: "prj-delay-2",
        projectCode: "PRJ-D2",
        workItemId: "wi-mat-proj",
        supplierId: "sup-1",
        supplierName: "PT Baja",
        poDate: "2026-10-01",
        releaseDate: "2026-10-01",
        poValue: 30_000_000,
        status: "Released",
        receiptProgressPercent: 25,
        items: [],
      },
      {
        id: "po-ok",
        poNumber: "PO-OK-01",
        relatedPrId: "",
        relatedPrNumber: "",
        projectId: "prj-ok",
        projectCode: "PRJ-OK",
        workItemId: "wi-mat-ok",
        supplierId: "sup-1",
        supplierName: "PT Pompa",
        poDate: "2026-10-01",
        releaseDate: "2026-10-01",
        poValue: 40_000_000,
        status: "Released",
        receiptProgressPercent: 60,
        items: [],
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({
        projects: [projectManual, projectFallback, projectOk],
        pos,
      }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    const allRows = report.groups.flatMap((g) => g.rows);
    const manualRow = allRows.find((r) => r.poId === "po-manual")!;
    const fallbackRow = allRows.find((r) => r.poId === "po-proj")!;
    const okRow = allRows.find((r) => r.poId === "po-ok")!;

    assert.equal(manualRow.materialDeadlineDate, "2026-11-15");
    assert.equal(manualRow.materialDeadlineSource, "manual");
    assert.equal(manualRow.autoRiskStatus, "Delay");
    assert.equal(manualRow.riskStatus, "Delay");

    assert.equal(fallbackRow.materialDeadlineDate, "2026-11-10");
    assert.equal(fallbackRow.materialDeadlineSource, "project");
    assert.equal(fallbackRow.autoRiskStatus, "Delay");
    assert.equal(fallbackRow.riskStatus, "Delay");

    assert.equal(okRow.materialDeadlineDate, "2026-12-15");
    assert.equal(okRow.autoRiskStatus, "WIP");
    assert.equal(okRow.riskStatus, "WIP");
  });

  it("menampilkan fallback baris PR dan PO tanpa workItemId pada proyek tanpa WBS material maupun multi-WBS (P2 #11)", () => {
    const projectNoMatWbs = makeProject({
      id: "prj-nomat",
      code: "PRJ-NOMAT",
      name: "Pekerjaan Drainase Tanpa WBS Material",
      workItems: [
        makeWorkItem({
          id: "wi-phys-only",
          projectId: "prj-nomat",
          name: "Galian Mekanis",
          type: "Physical",
          phase: "Physical Execution",
          procurementType: "Tender",
        }),
      ],
    });
    const projectMultiMatWbs = makeProject({
      id: "prj-multimat",
      code: "PRJ-MULTIMAT",
      name: "Pekerjaan Pintu Air Multi Material",
      workItems: [
        makeWorkItem({ id: "wi-mat-a", projectId: "prj-multimat", name: "Pipa HDPE 20 Inci" }),
        makeWorkItem({ id: "wi-mat-b", projectId: "prj-multimat", name: "Flap Gate 600mm" }),
      ],
    });

    const prs: PurchaseRequisition[] = [
      {
        id: "pr-orphan-1",
        prNumber: "PR-ORPHAN-01",
        projectId: "prj-nomat",
        projectCode: "PRJ-NOMAT",
        workItemId: "",
        workItemName: "",
        prType: "Material",
        description: "PR Pembelian Umum Tanpa WBS",
        releaseDate: "2026-10-05",
        status: "Released",
        linkedPoCount: 0,
        sapPrNumber: "10010",
        createdAt: "2026-10-05",
      },
      {
        id: "pr-orphan-2",
        prNumber: "PR-ORPHAN-02",
        projectId: "prj-multimat",
        projectCode: "PRJ-MULTIMAT",
        workItemId: "",
        workItemName: "",
        prType: "Material",
        description: "PR Tambahan Umum Multi WBS",
        releaseDate: "2026-10-08",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "10011",
        createdAt: "2026-10-08",
      },
    ];

    const pos: PurchaseOrder[] = [
      {
        id: "po-orphan-2",
        poNumber: "PO-ORPHAN-02",
        relatedPrId: "pr-orphan-2",
        relatedPrNumber: "PR-ORPHAN-02",
        projectId: "prj-multimat",
        projectCode: "PRJ-MULTIMAT",
        workItemId: "",
        supplierId: "sup-1",
        supplierName: "PT Supplier Umum",
        poDate: "2026-10-12",
        releaseDate: "2026-10-12",
        poValue: 18_500_000,
        status: "Released",
        receiptProgressPercent: 40,
        items: [],
      },
    ];

    const report = buildWmSummaryReport(
      emptyInput({
        projects: [projectNoMatWbs, projectMultiMatWbs],
        prs,
        pos,
      }),
      DEFAULT_PORTFOLIO_FILTER,
      "2026-11-30"
    );

    const allRows = report.groups.flatMap((g) => g.rows);
    const orphanPrRow = allRows.find(
      (r) => r.projectId === "prj-nomat" && r.prNumber === "PR-ORPHAN-01"
    );
    assert.ok(orphanPrRow, "PR tanpa workItemId pada proyek tanpa WBS material wajib tetap tampil");
    assert.match(orphanPrRow.workItemName, /Pengadaan Umum/i);
    assert.equal(orphanPrRow.itemName, "PR Pembelian Umum Tanpa WBS");

    const orphanPoRow = allRows.find(
      (r) => r.projectId === "prj-multimat" && r.poNumber === "PO-ORPHAN-02"
    );
    assert.ok(orphanPoRow, "PO tanpa workItemId pada proyek multi-WBS wajib tetap tampil");
    assert.equal(orphanPoRow.prNumber, "PR-ORPHAN-02");
    assert.match(orphanPoRow.workItemName, /Pengadaan Umum/i);
  });
});
