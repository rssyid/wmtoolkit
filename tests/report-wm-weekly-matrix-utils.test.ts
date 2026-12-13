import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildWeeklyMatrixReport,
  type BuildWeeklyMatrixInput,
} from "@/lib/report-wm-weekly-matrix-utils";
import type {
  Company,
  DailyProgressRecord,
  EstateLocation,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  ReportingCalendarSetting,
  SPKContract,
  WeeklyProgressRecord,
  WorkItem,
  WorkItemWeeklyEntry,
} from "@/types";

function makeCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: "comp-thip",
    code: "THIP",
    name: "PT. THIP",
    status: "Active",
    updatedAt: "2026-12-01",
    ...overrides,
  };
}

function makeLocation(overrides: Partial<EstateLocation> = {}): EstateLocation {
  return {
    id: "loc-thp7",
    code: "THP7",
    name: "Kebun THP 7",
    regionId: "reg-1",
    companyId: "comp-thip",
    district: "Riau",
    hectares: 1500,
    status: "Active",
    updatedAt: "2026-12-01",
    ...overrides,
  };
}

function makeWorkItem(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: "wi-1",
    projectId: "prj-1",
    name: "Pembuatan kolektor sungai",
    type: "Physical",
    weight: 100,
    startDate: "2025-09-01",
    endDate: "2026-12-30",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 100,
    status: "Completed",
    phase: "Physical Execution",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    code: "WMP/25/01/09-01",
    name: "Midle zone A29-P",
    description: "Pekerjaan pengendalian air zona tengah",
    picName: "Andi",
    afceNumber: "AFCE-THIP-001",
    afceValue: 500_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui Direksi",
    locationId: "loc-thp7",
    locationName: "Kebun THP 7",
    companyId: "comp-thip",
    companyName: "PT. THIP",
    projectCategoryName: "WATER MANAGEMENT",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 70,
    baselineStartDate: "2025-09-01",
    baselineEndDate: "2026-12-30",
    targetEndDate: "2026-12-30",
    durationDays: 485,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-12-02",
    workItems: [],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

function makeEmptyInput(overrides: Partial<BuildWeeklyMatrixInput> = {}): BuildWeeklyMatrixInput {
  return {
    projects: [],
    companies: [makeCompany()],
    locations: [makeLocation()],
    pos: [],
    grs: [],
    uspks: [],
    spkContracts: [],
    dailyProgress: [],
    weeklyProgress: [],
    workItemWeeklyEntries: [],
    calendarSetting: {
      id: "cal-1",
      weekStartDay: 4,
      defaultWeekPrefix: "W",
    },
    weekDefinitions: [],
    year: 2026,
    month: 12,
    activeWeekOrder: 1,
    selectedCompanyName: "PT. THIP",
    referenceDate: "2026-12-02",
    ...overrides,
  };
}

describe("report-wm-weekly-matrix-utils", () => {
  it("menghitung laporan Weekly Matrix sesuai skenario contoh user (THIP, WMP/25/01/09-01 Midle zone A29-P, Des 2026 W1)", () => {
    const wi1 = makeWorkItem({
      id: "wi-1",
      name: "Pembuatan kolektor sungai",
      type: "Physical",
      locationId: "loc-thp7",
      unit: "M",
      plannedVolume: 4842,
      status: "Completed",
      progress: 100,
      endDate: "2026-11-30",
      reportNotes: "Pekerjaan kolektor selesai sesuai target",
    });

    const wi2 = makeWorkItem({
      id: "wi-2",
      name: "Pembuatan tanggul sungai",
      type: "Physical",
      locationId: "loc-thp7",
      unit: "M",
      plannedVolume: 4871,
      status: "In Progress",
      progressMode: "Daily",
      progress: 87,
      endDate: "2026-12-30",
    });

    const wi4 = makeWorkItem({
      id: "wi-4",
      name: "Pembuatan bendungan KCB",
      type: "Physical",
      locationId: "loc-thp7",
      unit: "U",
      plannedVolume: 2,
      status: "Planned",
      progress: 0,
      endDate: "2026-12-30",
    });

    const wi6 = makeWorkItem({
      id: "wi-6",
      name: 'Pompa 20"',
      type: "Material",
      procurementType: "Purchase",
      phase: "Supporting Materials",
      locationId: "loc-thp7",
      unit: "U",
      plannedVolume: 2,
      status: "In Progress",
      progress: 0,
      endDate: "2026-12-30",
    });

    const project = makeProject({
      workItems: [wi1, wi2, wi4, wi6],
    });

    const workItemWeeklyEntries: WorkItemWeeklyEntry[] = [
      {
        id: "entry-wi1-nov4",
        projectId: project.id,
        workItemId: wi1.id,
        year: 2026,
        month: 11,
        weekOrder: 4,
        plannedVolume: 4842,
        manualActualVolume: null,
      },
      {
        id: "entry-wi2-nov4",
        projectId: project.id,
        workItemId: wi2.id,
        year: 2026,
        month: 11,
        weekOrder: 4,
        plannedVolume: 2500,
        manualActualVolume: null,
      },
      {
        id: "entry-wi2-dec1",
        projectId: project.id,
        workItemId: wi2.id,
        year: 2026,
        month: 12,
        weekOrder: 1,
        plannedVolume: 300,
        manualActualVolume: null,
      },
    ];

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-wi1-nov",
        projectId: project.id,
        workItemId: wi1.id,
        workItemName: wi1.name,
        date: "2026-11-24",
        activity: "Galian kolektor",
        actualVolume: 4842,
        progressPercent: 100,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-24",
      },
      {
        id: "dp-wi2-nov",
        projectId: project.id,
        workItemId: wi2.id,
        workItemName: wi2.name,
        date: "2026-11-25",
        activity: "Timbunan tanggul s.d. Nov",
        actualVolume: 3904,
        progressPercent: 80,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-25",
      },
      {
        id: "dp-wi2-dec-w1",
        projectId: project.id,
        workItemId: wi2.id,
        workItemName: wi2.name,
        date: "2026-12-01",
        activity: "Timbunan tanggul Des W1",
        actualVolume: 315,
        progressPercent: 6,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-12-01",
      },
    ];

    const report = buildWeeklyMatrixReport(
      makeEmptyInput({
        projects: [project],
        workItemWeeklyEntries,
        dailyProgress,
      })
    );

    assert.equal(report.companyCode, "THIP");
    assert.equal(report.companyName, "PT. THIP");
    assert.equal(report.monthLabel, "Desember 2026");
    assert.equal(report.activeWeekOrder, 1);
    assert.equal(report.totalProjects, 1);
    assert.equal(report.totalRows, 4);

    const group = report.groups[0];
    assert.equal(group.title, "WMP/25/01/09-01 Midle zone A29-P");

    const [row1, row2, row4, row6] = group.rows;

    // Item 1: Pembuatan kolektor sungai
    assert.equal(row1.workItemName, "Pembuatan kolektor sungai");
    assert.equal(row1.workItemType, "Physical");
    assert.equal(row1.uo, "THP7");
    assert.equal(row1.uom, "M");
    assert.equal(row1.planQty, 4842);
    assert.equal(row1.status, "Done");
    assert.equal(row1.toDatePlan, 4842);
    assert.equal(row1.toDateReal, 4842);
    assert.equal(row1.achievSdMi, 100);
    assert.equal(row1.achievYtd, 100);
    assert.equal(row1.remarks, "Pekerjaan kolektor selesai sesuai target");

    // Item 2: Pembuatan tanggul sungai
    assert.equal(row2.workItemName, "Pembuatan tanggul sungai");
    assert.equal(row2.workItemType, "Physical");
    assert.equal(row2.uo, "THP7");
    assert.equal(row2.uom, "M");
    assert.equal(row2.planQty, 4871);
    assert.equal(row2.status, "WIP");
    assert.equal(row2.weeks[0].plan, 300);
    assert.equal(row2.weeks[0].real, 315);
    assert.equal(row2.toDatePlan, 2800);
    assert.equal(row2.toDateReal, 4219);
    assert.equal(row2.achievMi, 105);
    assert.equal(row2.achievSdMi, 151);
    assert.equal(row2.achievYtd, 87);

    // Item 4: Pembuatan bendungan KCB
    assert.equal(row4.workItemName, "Pembuatan bendungan KCB");
    assert.equal(row4.status, "Not yet");
    assert.equal(row4.toDateReal, 0);
    assert.equal(row4.achievMi, null);
    assert.equal(row4.achievSdMi, null);
    assert.equal(row4.achievYtd, null);

    // Item 6: Pompa 20"
    assert.equal(row6.workItemName, 'Pompa 20"');
    assert.equal(row6.workItemType, "Material");
    assert.equal(row6.uo, "THP7");
    assert.equal(row6.uom, "U");
    assert.equal(row6.planQty, 2);
    assert.equal(row6.status, "WIP");
    assert.equal(row6.achievMi, 0);
    assert.equal(row6.achievSdMi, 0);
    assert.equal(row6.achievYtd, 0);
  });

  it("mengagregasi otomatis ProgressLog (Daily dan Weekly) serta GoodsReceipt.receivedVolume berdasarkan receiptDate", () => {
    const calendarSetting: ReportingCalendarSetting = {
      id: "cal-1",
      weekStartDay: 4, // Kamis-Rabu: Des 2026 W1 = 2026-11-26..2026-12-02, W2 = 2026-12-03..2026-12-09
      defaultWeekPrefix: "W",
    };

    const wiDaily = makeWorkItem({
      id: "wi-daily",
      name: "Normalisasi Parit",
      type: "Physical",
      progressMode: "Daily",
      plannedVolume: 500,
      unit: "M",
      status: "In Progress",
    });

    const wiWeekly = makeWorkItem({
      id: "wi-weekly",
      name: "Pengerukan Kolam",
      type: "Physical",
      progressMode: "Weekly",
      plannedVolume: 400,
      unit: "M3",
      status: "In Progress",
    });

    const wiMaterial = makeWorkItem({
      id: "wi-mat",
      name: "Gorong-gorong Beton",
      type: "Material",
      procurementType: "Purchase",
      phase: "Supporting Materials",
      plannedVolume: null,
      status: "In Progress",
    });

    const project = makeProject({
      workItems: [wiDaily, wiWeekly, wiMaterial],
    });

    const pos: PurchaseOrder[] = [
      {
        id: "po-active",
        poNumber: "PO-001",
        relatedPrId: "pr-1",
        relatedPrNumber: "PR-001",
        projectId: project.id,
        projectCode: project.code,
        workItemId: wiMaterial.id,
        supplierId: "sup-1",
        supplierName: "PT Beton Jaya",
        poDate: "2026-11-20",
        releaseDate: "2026-11-21",
        poValue: 100_000_000,
        status: "Released",
        receiptProgressPercent: 50,
        items: [
          {
            id: "poi-1",
            poId: "po-active",
            materialName: "Gorong-gorong",
            sapMaterialCode: "MAT-01",
            volume: 10,
            unit: "Bh",
            unitPrice: 10_000_000,
            totalPrice: 100_000_000,
            receivedVolume: 5,
            remainingVolume: 5,
            status: "Partially Received",
          },
        ],
      },
      {
        id: "po-cancelled",
        poNumber: "PO-002",
        relatedPrId: "pr-2",
        relatedPrNumber: "PR-002",
        projectId: project.id,
        projectCode: project.code,
        workItemId: wiMaterial.id,
        supplierId: "sup-1",
        supplierName: "PT Beton Jaya",
        poDate: "2026-11-20",
        releaseDate: "2026-11-21",
        poValue: 50_000_000,
        status: "Cancelled",
        receiptProgressPercent: 0,
        items: [
          {
            id: "poi-2",
            poId: "po-cancelled",
            materialName: "Gorong-gorong",
            sapMaterialCode: "MAT-01",
            volume: 99,
            unit: "Bh",
            unitPrice: 1_000_000,
            totalPrice: 99_000_000,
            receivedVolume: 0,
            remainingVolume: 99,
            status: "Cancelled",
          },
        ],
      },
    ];

    const grs: GoodsReceipt[] = [
      {
        id: "gr-1",
        grNumber: "GR-001",
        poId: "po-active",
        poNumber: "PO-001",
        receiptDate: "2026-11-27", // masuk Des 2026 W1 (2026-11-26..2026-12-02)
        itemId: "poi-1",
        materialName: "Gorong-gorong",
        receivedVolume: 3,
        unit: "Bh",
        notes: "",
        recordedBy: "Gudang",
      },
      {
        id: "gr-2",
        grNumber: "GR-002",
        poId: "po-active",
        poNumber: "PO-001",
        receiptDate: "2026-12-04", // masuk Des 2026 W2 (2026-12-03..2026-12-09), setelah activeWeek W1
        itemId: "poi-1",
        materialName: "Gorong-gorong",
        receivedVolume: 2,
        unit: "Bh",
        notes: "",
        recordedBy: "Gudang",
      },
      {
        id: "gr-ignored",
        grNumber: "GR-003",
        poId: "po-cancelled",
        poNumber: "PO-002",
        receiptDate: "2026-11-28",
        itemId: "poi-2",
        materialName: "Gorong-gorong",
        receivedVolume: 50,
        unit: "Bh",
        notes: "",
        recordedBy: "Gudang",
      },
    ];

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-1",
        projectId: project.id,
        workItemId: wiDaily.id,
        workItemName: wiDaily.name,
        date: "2026-11-26",
        activity: "Hari 1",
        actualVolume: 60,
        progressPercent: 12,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-26",
      },
      {
        id: "dp-2",
        projectId: project.id,
        workItemId: wiDaily.id,
        workItemName: wiDaily.name,
        date: "2026-12-02",
        activity: "Hari 2",
        actualVolume: 40,
        progressPercent: 8,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-12-02",
      },
      {
        id: "dp-3-future",
        projectId: project.id,
        workItemId: wiDaily.id,
        workItemName: wiDaily.name,
        date: "2026-12-05", // W2, setelah activeWeek W1
        activity: "Hari 3",
        actualVolume: 50,
        progressPercent: 10,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-12-05",
      },
      {
        id: "dp-weekly-mirror",
        projectId: project.id,
        workItemId: wiDaily.id,
        workItemName: wiDaily.name,
        periodType: "WEEKLY", // harus diabaikan dari dailyByWorkItem
        date: "2026-12-02",
        activity: "Mirror weekly",
        actualVolume: 999,
        progressPercent: 50,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-12-02",
      },
    ];

    const weeklyProgress: WeeklyProgressRecord[] = [
      {
        id: "wp-1",
        projectId: project.id,
        workItemId: wiWeekly.id,
        workItemName: wiWeekly.name,
        period: "W1 Des 2026",
        startDate: "2026-11-26",
        endDate: "2026-12-02",
        actualVolume: 125,
        plannedProgress: 30,
        actualProgress: 31,
        variance: 1,
        achievement: 103,
        notes: "",
        recordedAt: "2026-12-02",
      },
    ];

    const report = buildWeeklyMatrixReport(
      makeEmptyInput({
        projects: [project],
        pos,
        grs,
        dailyProgress,
        weeklyProgress,
        calendarSetting,
        year: 2026,
        month: 12,
        activeWeekOrder: 1,
      })
    );

    const [rowDaily, rowWeekly, rowMat] = report.groups[0].rows;

    // Daily: W1 = 60 + 40 = 100, W2 = 50, toDateReal (s.d. W1) = 100
    assert.equal(rowDaily.weeks[0].autoReal, 100);
    assert.equal(rowDaily.weeks[0].real, 100);
    assert.equal(rowDaily.weeks[1].real, 50);
    assert.equal(rowDaily.monthReal, 150);
    assert.equal(rowDaily.toDateReal, 100);

    // Weekly: W1 = 125
    assert.equal(rowWeekly.weeks[0].autoReal, 125);
    assert.equal(rowWeekly.weeks[0].real, 125);
    assert.equal(rowWeekly.toDateReal, 125);

    // Material dari PO + GR: PO active planQty = 10, uom = Bh, W1 GR = 3, W2 GR = 2, toDateReal = 3
    assert.equal(rowMat.uom, "Bh");
    assert.equal(rowMat.planQty, 10);
    assert.equal(rowMat.weeks[0].autoReal, 3);
    assert.equal(rowMat.weeks[0].real, 3);
    assert.equal(rowMat.weeks[1].real, 2);
    assert.equal(rowMat.monthReal, 5);
    assert.equal(rowMat.toDateReal, 3);
  });

  it("menerapkan aturan anti-double-counting ketika manualActualVolume diisi pada minggu yang sudah memiliki log atau GR otomatis", () => {
    const wiPhys = makeWorkItem({
      id: "wi-phys-override",
      name: "Pemasangan Pintu Air",
      type: "Physical",
      progressMode: "Daily",
      plannedVolume: 100,
      unit: "U",
      status: "In Progress",
    });

    const wiMat = makeWorkItem({
      id: "wi-mat-override",
      name: "Pintu Air Fiber",
      type: "Material",
      procurementType: "Purchase",
      phase: "Supporting Materials",
      plannedVolume: 10,
      unit: "U",
      status: "In Progress",
    });

    const project = makeProject({
      workItems: [wiPhys, wiMat],
    });

    const pos: PurchaseOrder[] = [
      {
        id: "po-mat",
        poNumber: "PO-MAT-1",
        relatedPrId: "pr-mat",
        relatedPrNumber: "PR-MAT-1",
        projectId: project.id,
        projectCode: project.code,
        workItemId: wiMat.id,
        supplierId: "sup-1",
        supplierName: "PT Sumber Air",
        poDate: "2026-11-20",
        releaseDate: "2026-11-21",
        poValue: 50_000_000,
        status: "Released",
        receiptProgressPercent: 40,
        items: [],
      },
    ];

    const grs: GoodsReceipt[] = [
      {
        id: "gr-mat-w1",
        grNumber: "GR-MAT-1",
        poId: "po-mat",
        poNumber: "PO-MAT-1",
        receiptDate: "2026-12-01",
        itemId: "item-1",
        materialName: "Pintu Air",
        receivedVolume: 4,
        unit: "U",
        notes: "",
        recordedBy: "Gudang",
      },
    ];

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-phys-w1",
        projectId: project.id,
        workItemId: wiPhys.id,
        workItemName: wiPhys.name,
        date: "2026-12-01",
        activity: "Pasang pintu air",
        actualVolume: 30,
        progressPercent: 30,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-12-01",
      },
    ];

    const workItemWeeklyEntries: WorkItemWeeklyEntry[] = [
      {
        id: "entry-phys-w1",
        projectId: project.id,
        workItemId: wiPhys.id,
        year: 2026,
        month: 12,
        weekOrder: 1,
        plannedVolume: 40,
        manualActualVolume: 35, // menggantikan autoReal = 30 (bukan 30 + 35 = 65)
        notes: "Koreksi opname lapangan",
      },
      {
        id: "entry-mat-w1",
        projectId: project.id,
        workItemId: wiMat.id,
        year: 2026,
        month: 12,
        weekOrder: 1,
        plannedVolume: 5,
        manualActualVolume: 0, // override eksplisit 0 menggantikan autoReal = 4
        notes: "GR ditangguhkan karena inspeksi",
      },
    ];

    const report = buildWeeklyMatrixReport(
      makeEmptyInput({
        projects: [project],
        pos,
        grs,
        dailyProgress,
        workItemWeeklyEntries,
        year: 2026,
        month: 12,
        activeWeekOrder: 1,
      })
    );

    const [rowPhys, rowMat] = report.groups[0].rows;

    assert.equal(rowPhys.weeks[0].hasManualReal, true);
    assert.equal(rowPhys.weeks[0].autoReal, 30);
    assert.equal(rowPhys.weeks[0].real, 35);
    assert.equal(rowPhys.monthReal, 35);
    assert.equal(rowPhys.toDateReal, 35);
    assert.equal(rowPhys.weeks[0].notes, "Koreksi opname lapangan");

    assert.equal(rowMat.weeks[0].hasManualReal, true);
    assert.equal(rowMat.weeks[0].autoReal, 4);
    assert.equal(rowMat.weeks[0].real, 0);
    assert.equal(rowMat.monthReal, 0);
    assert.equal(rowMat.toDateReal, 0);
    assert.equal(rowMat.achievMi, 0);
  });

  it("melakukan lookup UO dari WorkItem.locationId dengan fallback ke Project.locationId serta Remarks dari reportNotes atau notes", () => {
    const locations: EstateLocation[] = [
      makeLocation({ id: "loc-proj", code: "THP1", name: "Kebun THP 1" }),
      makeLocation({ id: "loc-wi", code: "THP7", name: "Kebun THP 7" }),
    ];

    const spkContracts: SPKContract[] = [
      {
        id: "spk-1",
        uspkId: "uspk-1",
        uspkNumber: "USPK-001",
        projectId: "prj-lookup",
        projectCode: "WMP/26/01-01",
        workItemId: "wi-fallback-uo",
        workItemName: "Galian Drainase",
        spkNumber: "SPK-001",
        vendorName: "CV Karya Sawit",
        value: 150_000_000,
        targetVolume: 1200,
        unit: "M",
        startDate: "2026-10-01",
        endDate: "2026-12-30",
        status: "ACTIVE",
        createdBy: "admin",
        createdAt: "2026-10-01",
      },
    ];

    const wiSpecificUo = makeWorkItem({
      id: "wi-specific-uo",
      projectId: "prj-lookup",
      name: "Jembatan Afdeling",
      locationId: "loc-wi",
      unit: "U",
      plannedVolume: 3,
      reportNotes: "  Prioritas utama Desember  ",
      notes: "Catatan internal",
      status: "In Progress",
    });

    const wiFallbackUo = makeWorkItem({
      id: "wi-fallback-uo",
      projectId: "prj-lookup",
      name: "Galian Drainase",
      locationId: null,
      unit: null,
      plannedVolume: null,
      reportNotes: null,
      notes: "  Mengikuti catatan proyek  ",
      status: "In Progress",
    });

    const project = makeProject({
      id: "prj-lookup",
      code: "WMP/26/01-01",
      name: "Drainase Blok A",
      locationId: "loc-proj",
      locationName: "Kebun THP 1",
      workItems: [wiSpecificUo, wiFallbackUo],
    });

    const report = buildWeeklyMatrixReport(
      makeEmptyInput({
        projects: [project],
        locations,
        spkContracts,
        year: 2026,
        month: 12,
        activeWeekOrder: 1,
      })
    );

    const [rowSpecific, rowFallback] = report.groups[0].rows;

    assert.equal(rowSpecific.uo, "THP7");
    assert.equal(rowSpecific.remarks, "Prioritas utama Desember");

    assert.equal(rowFallback.uo, "THP1");
    assert.equal(rowFallback.uom, "M");
    assert.equal(rowFallback.planQty, 1200);
    assert.equal(rowFallback.remarks, "Mengikuti catatan proyek");
  });
});
