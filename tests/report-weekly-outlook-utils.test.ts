import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildWeeklyOutlookReport,
  extractWeeklyOutlookYears,
  formatMonthYearShort,
  formatProgressPercent,
  parseCorrectiveActions,
  type WeeklyOutlookInput,
} from "@/lib/report-weekly-outlook-utils";
import { DEFAULT_PORTFOLIO_FILTER } from "@/lib/report-portfolio-utils";
import type {
  AFCEDocument,
  DailyProgressRecord,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  SPKContract,
  USPKItem,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";

function makeWorkItem(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: "wi-1",
    projectId: "prj-1",
    name: "Pemasangan Pintu Air",
    type: "Physical",
    weight: 100,
    startDate: "2026-08-01",
    endDate: "2026-11-30",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 60,
    status: "In Progress",
    phase: "Physical Execution",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    code: "WMP/26/02-01",
    name: "Kesatuan Banjir 1",
    description: "Pekerjaan pengendalian banjir",
    picName: "Budi",
    afceNumber: "AFCE-001",
    afceValue: 200_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui Direksi",
    locationId: "loc-1",
    locationName: "Kebun PTW 1",
    companyName: "PT. PTW",
    projectCategoryName: "KESATUAN BANJIR",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 60,
    baselineStartDate: "2026-01-10",
    baselineEndDate: "2026-11-25",
    targetEndDate: "2026-11-25",
    durationDays: 319,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-11-25",
    workItems: [makeWorkItem()],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

function emptyInput(overrides: Partial<WeeklyOutlookInput> = {}): WeeklyOutlookInput {
  return {
    projects: [],
    afces: [],
    prs: [],
    pos: [],
    grs: [],
    uspks: [],
    spkContracts: [],
    dailyProgress: [],
    weeklyProgress: [],
    ...overrides,
  };
}

describe("report-weekly-outlook-utils", () => {
  it("memformat persen dengan maksimal 1 desimal, tanggal MMM-YY, dan daftar corrective action", () => {
    assert.equal(formatProgressPercent(100), "100%");
    assert.equal(formatProgressPercent(99.84), "99.8%");
    assert.equal(formatProgressPercent(75), "75%");

    assert.equal(formatMonthYearShort("2026-11-25"), "Nov-26");
    assert.equal(formatMonthYearShort("2025-11-10"), "Nov-25");
    assert.equal(formatMonthYearShort(null), "-");

    assert.deepEqual(
      parseCorrectiveActions("- Reschedule pemasangan\n* Permohonan alokasi Exca\n\n1. Trial pompa"),
      ["Reschedule pemasangan", "Permohonan alokasi Exca", "Trial pompa"]
    );
  });

  it("menyaring Multi-PT, tahun target, dan mengecualikan proyek Cancelled secara default", () => {
    const p1 = makeProject({
      id: "p1",
      code: "WMP/26/02-01",
      companyName: "PT. PTW",
      targetEndDate: "2026-11-25",
    });
    const p2 = makeProject({
      id: "p2",
      code: "WMP/26/03-01",
      companyName: "PT. KPP",
      targetEndDate: "2026-11-30",
    });
    const p3OldYear = makeProject({
      id: "p3",
      code: "WMP/25/02-01",
      companyName: "PT. PTW",
      baselineEndDate: "2025-11-20",
      targetEndDate: "2025-11-20",
    });
    const p4Cancelled = makeProject({
      id: "p4",
      code: "WMP/26/09-01",
      companyName: "PT. PTW",
      status: "Cancelled",
      targetEndDate: "2026-12-01",
    });

    const years = extractWeeklyOutlookYears([p1, p2, p3OldYear, p4Cancelled]);
    assert.deepEqual(years, ["2026", "2025"]);

    const reportMultiPt = buildWeeklyOutlookReport(
      emptyInput({ projects: [p1, p2, p3OldYear, p4Cancelled] }),
      { ...DEFAULT_PORTFOLIO_FILTER, companyNames: ["PT. PTW", "PT. KPP"] },
      { targetYear: "2026", cutOffDate: "2026-11-25", referenceToday: "2026-11-25" }
    );

    assert.equal(reportMultiPt.summary.totalProjects, 2);
    assert.equal(reportMultiPt.reportTitle, "Laporan outlook proyek WM PT. PTW, PT. KPP 2026");
  });

  it("menghitung status AR, PO, SPK, serta progres Last Week vs This Week dari ProgressLog dan GoodsReceipt", () => {
    const wiPhys = makeWorkItem({
      id: "wi-phys",
      projectId: "prj-1",
      name: "Normalisasi Sungai",
      type: "Physical",
      phase: "Physical Execution",
      weight: 60,
      progressMode: "Weekly",
      progress: 100,
    });
    const wiMat = makeWorkItem({
      id: "wi-mat",
      projectId: "prj-1",
      name: "Flapgate HDPE 1500 mm",
      type: "Material",
      phase: "Supporting Materials",
      procurementType: "Purchase",
      weight: 40,
      progress: 100,
    });

    const p1 = makeProject({
      id: "prj-1",
      code: "WMP/26/05-01",
      name: "Desilting & Flapgate",
      projectCategoryName: "DESILTING",
      workItems: [wiPhys, wiMat],
      progress: 100,
      status: "In Progress",
    });

    const afces: AFCEDocument[] = [
      {
        id: "afce-1",
        afceNumber: "AFCE-001",
        projectId: "prj-1",
        projectCode: "WMP/26/05-01",
        projectName: "Desilting & Flapgate",
        value: 200_000_000,
        status: "Approved",
        currentLevel: 1,
        requiredLevels: 1,
        currentApproverRole: "WM",
        sapDocNumber: "SAP-1",
        history: [],
      },
    ];

    const prs: PurchaseRequisition[] = [
      {
        id: "pr-1",
        prNumber: "PR-001",
        projectId: "prj-1",
        projectCode: "WMP/26/05-01",
        workItemId: "wi-mat",
        workItemName: "Flapgate HDPE 1500 mm",
        releaseDate: "2026-09-01",
        prType: "Material",
        description: "PR Flapgate",
        status: "Released",
        linkedPoCount: 1,
        sapPrNumber: "1001",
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
        projectCode: "WMP/26/05-01",
        workItemId: "wi-mat",
        supplierId: "sup-1",
        supplierName: "PT Supplier",
        poDate: "2026-09-10",
        releaseDate: "2026-09-12",
        poValue: 80_000_000,
        status: "Released",
        receiptProgressPercent: 100,
        items: [
          {
            id: "poi-1",
            poId: "po-1",
            materialName: "Flapgate HDPE",
            sapMaterialCode: "MAT-1",
            volume: 10,
            unit: "Unit",
            unitPrice: 8_000_000,
            totalPrice: 80_000_000,
            receivedVolume: 10,
            remainingVolume: 0,
            status: "Received",
          },
        ],
      },
    ];

    const grs: GoodsReceipt[] = [
      {
        id: "gr-1",
        grNumber: "GR-001",
        poId: "po-1",
        poNumber: "PO-001",
        receiptDate: "2026-11-16",
        itemId: "poi-1",
        materialName: "Flapgate HDPE",
        receivedVolume: 5,
        unit: "Unit",
        notes: "Tahap 1",
        recordedBy: "Budi",
      },
      {
        id: "gr-2",
        grNumber: "GR-002",
        poId: "po-1",
        poNumber: "PO-001",
        receiptDate: "2026-11-24",
        itemId: "poi-1",
        materialName: "Flapgate HDPE",
        receivedVolume: 5,
        unit: "Unit",
        notes: "Tahap 2 lengkap",
        recordedBy: "Budi",
      },
    ];

    const uspks: USPKItem[] = [
      {
        id: "uspk-1",
        projectId: "prj-1",
        projectCode: "WMP/26/05-01",
        workItemId: "wi-phys",
        uspkNumber: "USPK-001",
        vendorName: "CV Karya",
        scope: "Normalisasi",
        value: 100_000_000,
        targetVolume: 1000,
        unit: "Meter",
        startDate: "2026-10-01",
        endDate: "2026-11-30",
        status: "APPROVED",
        createdBy: "Admin",
        createdAt: "2026-10-01",
      },
    ];

    const spkContracts: SPKContract[] = [
      {
        id: "spk-1",
        uspkId: "uspk-1",
        uspkNumber: "USPK-001",
        projectId: "prj-1",
        projectCode: "WMP/26/05-01",
        workItemId: "wi-phys",
        spkNumber: "SPK-001",
        vendorName: "CV Karya",
        value: 100_000_000,
        targetVolume: 1000,
        unit: "Meter",
        startDate: "2026-10-01",
        endDate: "2026-11-30",
        status: "ACTIVE",
        createdBy: "Admin",
        createdAt: "2026-10-01",
      },
    ];

    const weeklyProgress: WeeklyProgressRecord[] = [
      {
        id: "wp-1",
        projectId: "prj-1",
        workItemId: "wi-phys",
        workItemName: "Normalisasi Sungai",
        period: "W3 Nov",
        startDate: "2026-11-12",
        endDate: "2026-11-18",
        actualVolume: 996,
        plannedProgress: 90,
        actualProgress: 99.6,
        variance: 9.6,
        achievement: 110,
        notes: "Sisa pekerjaan FD",
        recordedAt: "2026-11-18T10:00:00Z",
      },
      {
        id: "wp-2",
        projectId: "prj-1",
        workItemId: "wi-phys",
        workItemName: "Normalisasi Sungai",
        period: "W4 Nov",
        startDate: "2026-11-19",
        endDate: "2026-11-25",
        actualVolume: 4,
        plannedProgress: 100,
        actualProgress: 100,
        variance: 0,
        achievement: 100,
        notes: "Desilting MD & CD Done",
        recordedAt: "2026-11-25T10:00:00Z",
      },
    ];

    const report = buildWeeklyOutlookReport(
      emptyInput({
        projects: [p1],
        afces,
        prs,
        pos,
        grs,
        uspks,
        spkContracts,
        weeklyProgress,
      }),
      DEFAULT_PORTFOLIO_FILTER,
      { targetYear: "2026", cutOffDate: "2026-11-25", referenceToday: "2026-11-25" }
    );

    const row = report.groups[0].rows[0];
    assert.equal(row.arStatus, "done");
    assert.equal(row.poStatus, "done");
    assert.equal(row.spkStatus, "done");
    assert.equal(row.uom, "Meter");
    assert.equal(row.workVolume, 1000);
    // Last Week (2026-11-18): Fisik 99.6% (bobot 60%) + Material 5/10=50% (bobot 40%) = 79.76 -> 79.8%
    assert.equal(row.lastWeekProgress, 79.8);
    // This Week (2026-11-25): Fisik 100% + Material 100% = 100%
    assert.equal(row.thisWeekProgress, 100);
    assert.equal(row.outlook, "Selesai");
    assert.equal(row.shortRemarks, "Desilting MD & CD Done");
  });

  it("memasukkan proyek ke daftar Perhatian Khusus jika ditandai manual atau berstatus Potensi Carry Forward", () => {
    const pManual = makeProject({
      id: "p-man",
      code: "WMP/26/04-01",
      name: "Flapgate HDPE 1500 mm",
      status: "In Progress",
      progress: 60,
      reportUom: "Unit",
      reportVolume: 5,
      needsAttention: true,
      weeklyIssue: "Sisa 2 unit reschedule karena air sungai tinggi",
      correctiveAction: "Reschedule pemasangan W1 Des\nPantau elevasi OGL harian",
      reportNotes: "Sisa 2 unit, start pasang W1 Des",
    });
    const pCarry = makeProject({
      id: "p-carry",
      code: "WMP/26/04-05",
      name: "Pompa Axial 2.250 m3/jam",
      status: "In Progress",
      ewsStatus: "Critical",
      progress: 10,
      targetEndDate: "2026-12-20",
    });
    const pOk = makeProject({
      id: "p-ok",
      code: "WMP/26/04-03",
      name: "Pilar PK STD9",
      status: "Completed",
      progress: 100,
      actualEndDate: "2026-10-15",
    });

    const report = buildWeeklyOutlookReport(
      emptyInput({ projects: [pManual, pCarry, pOk] }),
      DEFAULT_PORTFOLIO_FILTER,
      {
        targetYear: "2026",
        cutOffDate: "2026-11-25",
        referenceToday: "2026-11-25",
        outlookFilter: "Selesai",
      }
    );

    // KPI summary tetap menghitung seluruh 3 proyek meski tabel detail disaring "Selesai"
    assert.equal(report.summary.totalProjects, 3);
    assert.equal(report.summary.selesaiCount, 1);
    assert.equal(report.summary.onTargetCount, 1);
    assert.equal(report.summary.carryForwardCount, 1);
    assert.equal(report.totalFilteredRows, 1);

    // Blok Perhatian Khusus berisi pManual & pCarry
    assert.equal(report.attentionRows.length, 2);
    const manRow = report.attentionRows.find((r) => r.projectId === "p-man")!;
    assert.equal(manRow.uom, "Unit");
    assert.equal(manRow.workVolume, 5);
    assert.deepEqual(manRow.correctiveActionItems, [
      "Reschedule pemasangan W1 Des",
      "Pantau elevasi OGL harian",
    ]);

    const carryRow = report.attentionRows.find((r) => r.projectId === "p-carry")!;
    assert.equal(carryRow.outlook, "Potensi Carry Forward");
    assert.equal(carryRow.isIssueMissing, true);
  });

  it("menyertakan proyek baseline tahun target yang mundur ke tahun berikutnya dan mendeteksinya sebagai Potensi Carry Forward", () => {
    const pSlipToNextYear = makeProject({
      id: "p-slip-2027",
      code: "WMP/26/08-01",
      name: "Peninggian Tanggul Blok B",
      status: "In Progress",
      ewsStatus: "Normal",
      progress: 45,
      baselineEndDate: "2026-11-30",
      targetEndDate: "2027-02-20",
    });
    const pPure2027 = makeProject({
      id: "p-pure-2027",
      code: "WMP/27/01-01",
      name: "Normalisasi Baru 2027",
      status: "Planned",
      ewsStatus: "Normal",
      progress: 0,
      baselineEndDate: "2027-06-30",
      targetEndDate: "2027-06-30",
    });
    const pSlipCompleted = makeProject({
      id: "p-slip-done",
      code: "WMP/26/08-02",
      name: "Pintu Air Selesai",
      status: "Completed",
      ewsStatus: "Normal",
      progress: 100,
      baselineEndDate: "2026-12-15",
      targetEndDate: "2027-01-10",
      actualEndDate: "2026-12-20",
    });

    const years = extractWeeklyOutlookYears([pSlipToNextYear, pPure2027, pSlipCompleted]);
    assert.deepEqual(years, ["2027", "2026"]);

    const report2026 = buildWeeklyOutlookReport(
      emptyInput({ projects: [pSlipToNextYear, pPure2027, pSlipCompleted] }),
      DEFAULT_PORTFOLIO_FILTER,
      { targetYear: "2026", cutOffDate: "2026-11-25", referenceToday: "2026-11-25" }
    );

    assert.equal(report2026.summary.totalProjects, 2);
    assert.equal(report2026.summary.carryForwardCount, 1);
    assert.equal(report2026.summary.selesaiCount, 1);

    const allRows = report2026.groups.flatMap((g) => g.rows);
    const slipRow = allRows.find((r) => r.projectId === "p-slip-2027")!;
    assert.ok(slipRow);
    assert.equal(slipRow.outlook, "Potensi Carry Forward");
    assert.equal(slipRow.targetEndDate, "2027-02-20");
    assert.equal(report2026.attentionRows.length, 1);
    assert.equal(report2026.attentionRows[0].projectId, "p-slip-2027");
  });

  it("mengagregasi progres WBS multi-SPK dari total realisasi terhadap total target seluruh SPK aktif tanpa double-counting (P1 #5)", () => {
    const wiPhysical = makeWorkItem({
      id: "wi-multi-spk",
      projectId: "p-multi-spk",
      name: "Normalisasi Parit Utama",
      type: "Physical",
      phase: "Physical Execution",
      weight: 100,
      progressMode: "Daily",
      progress: 50,
    });
    const project = makeProject({
      id: "p-multi-spk",
      code: "WMP/26/09-01",
      name: "Normalisasi Parit Multi Kontraktor",
      status: "In Progress",
      progress: 50,
      baselineEndDate: "2026-12-15",
      targetEndDate: "2026-12-15",
      workItems: [wiPhysical],
    });
    const spkContracts: SPKContract[] = [
      {
        id: "spk-a",
        uspkId: "uspk-a",
        uspkNumber: "USPK-2026-A",
        projectId: "p-multi-spk",
        projectCode: "WMP/26/09-01",
        workItemId: "wi-multi-spk",
        spkNumber: "SPK-2026-A",
        vendorName: "CV Karya A",
        value: 100_000_000,
        targetVolume: 100,
        unit: "M3",
        startDate: "2026-08-01",
        endDate: "2026-11-30",
        status: "ACTIVE",
        createdBy: "Budi",
        createdAt: "2026-08-01",
      },
      {
        id: "spk-b",
        uspkId: "uspk-b",
        uspkNumber: "USPK-2026-B",
        projectId: "p-multi-spk",
        projectCode: "WMP/26/09-01",
        workItemId: "wi-multi-spk",
        spkNumber: "SPK-2026-B",
        vendorName: "CV Karya B",
        value: 100_000_000,
        targetVolume: 100,
        unit: "M3",
        startDate: "2026-08-01",
        endDate: "2026-11-30",
        status: "ACTIVE",
        createdBy: "Budi",
        createdAt: "2026-08-01",
      },
    ];
    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-a1",
        projectId: "p-multi-spk",
        workItemId: "wi-multi-spk",
        workItemName: "Normalisasi Parit Utama",
        spkId: "spk-a",
        periodType: "DAILY",
        date: "2026-11-10",
        activity: "Galian segmen A tahap 1",
        plannedVolume: 100,
        targetVolume: 100,
        actualVolume: 60,
        remainingVolume: 40,
        cumulativeVolume: 60,
        unit: "M3",
        progressPercent: 60,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-10T10:00:00Z",
      },
      {
        id: "dp-a2",
        projectId: "p-multi-spk",
        workItemId: "wi-multi-spk",
        workItemName: "Normalisasi Parit Utama",
        spkId: "spk-a",
        periodType: "DAILY",
        date: "2026-11-20",
        activity: "Galian segmen A tahap 2",
        plannedVolume: 100,
        targetVolume: 100,
        actualVolume: 40,
        remainingVolume: 0,
        cumulativeVolume: 100,
        unit: "M3",
        progressPercent: 100,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-20T10:00:00Z",
      },
      {
        id: "dp-b1",
        projectId: "p-multi-spk",
        workItemId: "wi-multi-spk",
        workItemName: "Normalisasi Parit Utama",
        spkId: "spk-b",
        periodType: "DAILY",
        date: "2026-11-22",
        activity: "Galian segmen B tahap 1",
        plannedVolume: 100,
        targetVolume: 100,
        actualVolume: 20,
        remainingVolume: 80,
        cumulativeVolume: 20,
        unit: "M3",
        progressPercent: 20,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-11-22T10:00:00Z",
      },
    ];

    const report = buildWeeklyOutlookReport(
      emptyInput({
        projects: [project],
        spkContracts,
        dailyProgress,
      }),
      DEFAULT_PORTFOLIO_FILTER,
      { targetYear: "2026", cutOffDate: "2026-11-25", referenceToday: "2026-11-25" }
    );

    const row = report.groups.flatMap((g) => g.rows).find((r) => r.projectId === "p-multi-spk");
    assert.ok(row);
    // Total realisasi = 60 + 40 + 20 = 120 dari total target 200 M3 => 60% (bukan 100% dari 1 SPK saja)
    assert.equal(row.thisWeekProgress, 60);
    // Pada cutoff minggu lalu (2026-11-18), baru dp-a1 (60 / 200 = 30%)
    assert.equal(row.lastWeekProgress, 30);
  });
});
