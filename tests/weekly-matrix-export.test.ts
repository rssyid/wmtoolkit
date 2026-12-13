import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildWeeklyMatrixReport } from "@/lib/report-wm-weekly-matrix-utils";
import {
  buildWeeklyMatrixCsvContent,
  buildWeeklyMatrixXlsxSheets,
} from "@/lib/report-export-utils";
import { buildXlsxBlob, type XlsxMergeRange } from "@/lib/xlsx-writer";
import type {
  Company,
  DailyProgressRecord,
  EstateLocation,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  WorkItem,
  WorkItemWeeklyEntry,
} from "@/types";

function hasMerge(
  merges: XlsxMergeRange[] | undefined,
  expected: XlsxMergeRange
): boolean {
  if (!merges) return false;
  return merges.some(
    (m) =>
      m.startRow === expected.startRow &&
      m.startCol === expected.startCol &&
      m.endRow === expected.endRow &&
      m.endCol === expected.endCol
  );
}

function createWeeklyMatrixFixtureReport() {
  const companies: Company[] = [
    {
      id: "comp-thip",
      code: "THIP",
      name: "PT. THIP",
      status: "Active",
      updatedAt: "2026-12-01",
    },
  ];

  const locations: EstateLocation[] = [
    {
      id: "loc-thp7",
      code: "THP7",
      name: "Kebun THP 7",
      regionId: "reg-1",
      companyId: "comp-thip",
      district: "Riau",
      hectares: 1500,
      status: "Active",
      updatedAt: "2026-12-01",
    },
  ];

  const workItems: WorkItem[] = [
    {
      id: "wi-1",
      projectId: "prj-1",
      name: "Pembuatan tanggul sungai",
      type: "Physical",
      weight: 60,
      startDate: "2026-10-01",
      endDate: "2026-12-30",
      procurementType: "Tender",
      progressMode: "Daily",
      progress: 80,
      status: "In Progress",
      phase: "Physical Execution",
      locationId: "loc-thp7",
      unit: "M",
      plannedVolume: 4871,
      reportNotes: "Progres tanggul berjalan sesuai rencana",
    },
    {
      id: "wi-2",
      projectId: "prj-1",
      name: 'Pompa 20"',
      type: "Material",
      weight: 40,
      startDate: "2026-10-15",
      endDate: "2026-12-30",
      procurementType: "Purchase",
      progressMode: "Daily",
      progress: 100,
      status: "Completed",
      phase: "Supporting Materials",
      locationId: "loc-thp7",
      unit: "U",
      plannedVolume: 2,
      reportNotes: "Unit pompa tiba di lokasi",
    },
  ];

  const projects: Project[] = [
    {
      id: "prj-1",
      code: "WMP/25/01/09-01",
      name: "Midle zone A29-P",
      description: "Pengendalian air zona tengah",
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
      progress: 85,
      baselineStartDate: "2026-10-01",
      baselineEndDate: "2026-12-30",
      targetEndDate: "2026-12-30",
      durationDays: 91,
      scheduleVarianceDays: 0,
      ewsStatus: "Normal",
      lastUpdated: "2026-12-08",
      workItems,
      revisions: [],
      surveyAndBoq: [],
    },
  ];

  const pos: PurchaseOrder[] = [
    {
      id: "po-1",
      poNumber: "PO-THIP-001",
      relatedPrId: "pr-1",
      relatedPrNumber: "PR-THIP-001",
      projectId: "prj-1",
      projectCode: "WMP/25/01/09-01",
      workItemId: "wi-2",
      supplierId: "sup-1",
      supplierName: "PT Pompa Nusantara",
      poDate: "2026-11-01",
      releaseDate: "2026-11-02",
      poValue: 200_000_000,
      status: "Released",
      items: [
        {
          id: "poi-1",
          poId: "po-1",
          materialName: 'Pompa 20"',
          sapMaterialCode: "MAT-PMP-20",
          volume: 2,
          unit: "U",
          unitPrice: 100_000_000,
          totalPrice: 200_000_000,
          receivedVolume: 2,
          remainingVolume: 0,
          status: "Received",
        },
      ],
      receiptProgressPercent: 100,
    },
  ];

  const grs: GoodsReceipt[] = [
    {
      id: "gr-1",
      grNumber: "GR-THIP-001",
      poId: "po-1",
      poNumber: "PO-THIP-001",
      receiptDate: "2026-12-03",
      itemId: "poi-1",
      materialName: 'Pompa 20"',
      receivedVolume: 2,
      unit: "U",
      notes: "Diterima lengkap",
      recordedBy: "Gudang THP7",
    },
  ];

  const dailyProgress: DailyProgressRecord[] = [
    {
      id: "dp-1",
      projectId: "prj-1",
      workItemId: "wi-1",
      workItemName: "Pembuatan tanggul sungai",
      date: "2026-12-04",
      activity: "Penimbunan tanggul segmen 1",
      actualVolume: 500,
      progressPercent: 10,
      weather: "Cerah",
      notes: "Penimbunan tanggul segmen 1",
      recordedAt: "2026-12-04",
    },
  ];

  const workItemWeeklyEntries: WorkItemWeeklyEntry[] = [
    {
      id: "wwe-1",
      projectId: "prj-1",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      weekOrder: 1,
      plannedVolume: 600,
      manualActualVolume: null,
      notes: "Target W1",
      updatedAt: "2026-12-05",
    },
    {
      id: "wwe-2",
      projectId: "prj-1",
      workItemId: "wi-2",
      year: 2026,
      month: 12,
      weekOrder: 1,
      plannedVolume: 2,
      manualActualVolume: null,
      notes: "Pengiriman pompa W1",
      updatedAt: "2026-12-05",
    },
  ];

  return buildWeeklyMatrixReport({
    projects,
    companies,
    locations,
    pos,
    grs,
    uspks: [],
    spkContracts: [],
    dailyProgress,
    weeklyProgress: [],
    workItemWeeklyEntries,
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
    referenceDate: "2026-12-08",
  });
}

describe("weekly-matrix-export", () => {
  it("menyusun sheet Excel Matriks Mingguan dengan header 2 tingkat, merge grup proyek, dan merge vertikal Plan/Real", () => {
    const report = createWeeklyMatrixFixtureReport();
    const sheets = buildWeeklyMatrixXlsxSheets(report, {
      generatedBy: "Andi",
      generatedRole: "ADMIN",
      generatedAt: new Date("2026-12-08T03:00:00Z"),
      filterLabels: ["Perusahaan: PT. THIP"],
    });

    assert.ok(sheets.length >= 2);
    assert.equal(sheets[0].name, "Matriks Mingguan");
    assert.equal(sheets[1].name, "Info laporan");

    const matrixSheet = sheets[0];
    const weekCount = report.weeks.length;
    assert.ok(weekCount >= 4);

    const monthTotalCol = 6 + weekCount;
    const toDateCol = monthTotalCol + 1;
    const achievMiCol = toDateCol + 1;
    const achievSdMiCol = achievMiCol + 1;
    const achievYtdCol = achievSdMiCol + 1;
    const statusCol = achievYtdCol + 1;
    const targetCol = statusCol + 1;
    const remarksCol = targetCol + 1;
    const totalCols = remarksCol + 1;

    // Verifikasi baris header 2 tingkat (baris 3 dan 4)
    const headerTop = matrixSheet.rows[3];
    const headerSub = matrixSheet.rows[4];
    assert.equal(headerTop[0], "No");
    assert.equal(headerTop[1], "Pekerjaan");
    assert.equal(headerTop[2], "UO");
    assert.equal(headerTop[3], "UoM");
    assert.equal(headerTop[4], "Plan Qty");
    assert.equal(headerTop[5], "Plan/Real");
    assert.equal(headerTop[6], "Desember");
    assert.equal(headerTop[monthTotalCol], "Des");
    assert.equal(headerTop[toDateCol], "To Date");
    assert.equal(headerTop[achievMiCol], "Achiev. (%)");
    assert.equal(headerTop[statusCol], "Status");
    assert.equal(headerTop[targetCol], "Target selesai");
    assert.equal(headerTop[remarksCol], "Remarks");

    assert.equal(headerSub[6], report.weeks[0].weekName);
    assert.equal(headerSub[achievMiCol], "MI");
    assert.equal(headerSub[achievSdMiCol], "s.d MI");
    assert.equal(headerSub[achievYtdCol], "YTD");

    // Merge horizontal header bulan dan Achiev. (%)
    assert.equal(
      hasMerge(matrixSheet.merges, {
        startRow: 3,
        startCol: 6,
        endRow: 3,
        endCol: 6 + weekCount - 1,
      }),
      true
    );
    assert.equal(
      hasMerge(matrixSheet.merges, {
        startRow: 3,
        startCol: achievMiCol,
        endRow: 3,
        endCol: achievYtdCol,
      }),
      true
    );

    // Baris 5 adalah baris grup proyek
    const groupRowIdx = 5;
    assert.equal(
      matrixSheet.rows[groupRowIdx][0],
      "WMP/25/01/09-01 Midle zone A29-P"
    );
    assert.equal(
      hasMerge(matrixSheet.merges, {
        startRow: groupRowIdx,
        startCol: 0,
        endRow: groupRowIdx,
        endCol: totalCols - 1,
      }),
      true
    );

    // Pasangan Plan / Real untuk item pekerjaan ke-1 dan ke-2
    const verticalMergeCols = [
      0,
      1,
      2,
      3,
      4,
      achievMiCol,
      achievSdMiCol,
      achievYtdCol,
      statusCol,
      targetCol,
      remarksCol,
    ];

    for (let itemIdx = 0; itemIdx < report.totalRows; itemIdx += 1) {
      const rPlan = groupRowIdx + 1 + itemIdx * 2;
      const rReal = rPlan + 1;
      assert.equal(matrixSheet.rows[rPlan][5], "Plan");
      assert.equal(matrixSheet.rows[rReal][5], "Real");

      for (const colIdx of verticalMergeCols) {
        assert.equal(
          hasMerge(matrixSheet.merges, {
            startRow: rPlan,
            startCol: colIdx,
            endRow: rReal,
            endCol: colIdx,
          }),
          true,
          `Kolom ${colIdx} pada baris ${rPlan}-${rReal} harus di-merge vertikal`
        );
      }
    }
  });

  it("menghasilkan Blob Excel (.xlsx) yang valid dan tidak kosong", () => {
    const report = createWeeklyMatrixFixtureReport();
    const sheets = buildWeeklyMatrixXlsxSheets(report, {
      generatedBy: "Andi",
      generatedRole: "ADMIN",
      generatedAt: new Date("2026-12-08T03:00:00Z"),
      filterLabels: [],
    });

    const blob = buildXlsxBlob(sheets);
    assert.ok(blob instanceof Blob);
    assert.ok(blob.size > 0);
    assert.equal(
      blob.type,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
  });

  it("menghasilkan konten CSV Matriks Mingguan diawali BOM UTF-8 dengan header lengkap dan 2 baris Plan/Real per item", () => {
    const report = createWeeklyMatrixFixtureReport();
    const csv = buildWeeklyMatrixCsvContent(report);

    assert.equal(csv.startsWith("\uFEFF"), true);

    const lines = csv.slice(1).split("\r\n");
    assert.equal(lines.length, 1 + report.totalRows * 2);

    const expectedHeader = [
      "No",
      "Proyek",
      "Pekerjaan",
      "UO",
      "UoM",
      "Plan Qty",
      "Plan/Real",
      ...report.weeks.map((w) => w.weekName),
      "Des",
      "To Date",
      "Achiev. MI (%)",
      "Achiev. s.d MI (%)",
      "Achiev. YTD (%)",
      "Status",
      "Target selesai",
      "Remarks",
    ].join(",");

    assert.equal(lines[0], expectedHeader);

    // Setiap item pekerjaan menghasilkan pasangan baris Plan dan Real
    assert.equal(lines[1].includes(",Plan,"), true);
    assert.equal(lines[2].includes(",Real,"), true);
    assert.equal(lines[3].includes(",Plan,"), true);
    assert.equal(lines[4].includes(",Real,"), true);
    assert.equal(lines[1].includes("Pembuatan tanggul sungai"), true);
    assert.equal(lines[3].includes("THP7"), true);
  });
});
