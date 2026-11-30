import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildMergedScheduleMatrix,
  calculateDynamicWeekColumns,
  formatShortIdDate,
  groupWeeksByMonth,
  parseLocalDate,
} from "@/lib/gantt-matrix-utils";
import type {
  DailyProgressRecord,
  GoodsHandover,
  Project,
  PurchaseOrder,
  WorkItem,
} from "@/types";

function makeWorkItem(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: "wi-1",
    projectId: "prj-gantt",
    name: "Galian Parit Utama",
    type: "Physical",
    weight: 50,
    startDate: "2026-08-03",
    endDate: "2026-08-16",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 50,
    status: "In Progress",
    phase: "Physical Execution",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-gantt",
    code: "PRJ-G-01",
    name: "Proyek Uji Gantt",
    description: "Pengujian matriks Gantt",
    afceNumber: "AFCE-G-01",
    afceValue: 150_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui",
    locationId: "loc-1",
    locationName: "Kebun A",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 50,
    baselineStartDate: "2026-08-03",
    baselineEndDate: "2026-09-06",
    targetEndDate: "2026-09-06",
    durationDays: 35,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-08-20",
    workItems: [],
    revisions: [],
    surveyAndBoq: [],
    ...overrides,
  };
}

describe("gantt-matrix-utils", () => {
  it("mengurai tanggal YYYY-MM-DD menjadi Date lokal pukul 00:00", () => {
    const parsed = parseLocalDate("2026-08-03T23:30:00Z");
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 7);
    assert.equal(parsed.getDate(), 3);
    assert.equal(parsed.getHours(), 0);
    assert.equal(formatShortIdDate("2026-08-03"), "03-Agu");
  });

  it("menghitung minimal 16 minggu dan mengelompokkan kolom bulan", () => {
    const project = makeProject();
    const today = parseLocalDate("2026-08-10");
    const weeks = calculateDynamicWeekColumns(project, today);

    assert.equal(weeks.length, 16);
    assert.equal(weeks[0].key, "W1");
    assert.equal(weeks[1].isCurrentWeek, true);

    const monthSpans = groupWeeksByMonth(weeks);
    const totalCols = monthSpans.reduce((acc, m) => acc + m.colSpan, 0);
    assert.equal(totalCols, weeks.length);
  });

  it("membangun matriks terpadu dengan simbol # untuk progress log dan DONE untuk BAST selesai", () => {
    const wiPhysical = makeWorkItem({
      id: "wi-phys",
      name: "Galian Drainase",
      status: "In Progress",
      progress: 40,
      phase: "Physical Execution",
    });
    const wiMaterial = makeWorkItem({
      id: "wi-mat",
      name: "Pengadaan Pipa PVC",
      type: "Material",
      status: "Planned",
      progress: 0,
      phase: "Supporting Materials",
      startDate: "2026-08-03",
      endDate: "2026-08-23",
    });

    const project = makeProject({
      workItems: [wiPhysical, wiMaterial],
      scheduleMatrix: [
        {
          id: "grp-manual",
          number: 2,
          title: "Pelaksanaan Pekerjaan Fisik",
          tasks: [
            {
              id: "gen-wi-phys",
              workItemId: "wi-phys",
              code: "a",
              name: "Galian Drainase",
              planStartDate: "2026-08-03",
              planEndDate: "2026-08-16",
              cells: {
                W4: { type: "plan", symbol: "#", note: "Override manual", manual: true },
              },
            },
          ],
        },
      ],
    });

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-1",
        projectId: "prj-gantt",
        workItemId: "wi-phys",
        workItemName: "Galian Drainase",
        date: "2026-08-11",
        activity: "Galian segmen 1",
        progressPercent: 40,
        weather: "Cerah",
        notes: "Lancar",
        createdBy: "Pengawas",
        recordedAt: "2026-08-11T17:00:00Z",
      },
    ];

    const pos: PurchaseOrder[] = [
      {
        id: "po-mat",
        poNumber: "PO-MAT-01",
        relatedPrId: "pr-1",
        relatedPrNumber: "PR-1",
        projectId: "prj-gantt",
        projectCode: "PRJ-G-01",
        workItemId: "wi-mat",
        supplierId: "sup-1",
        supplierName: "PT Pipa",
        poDate: "2026-08-05",
        releaseDate: "2026-08-06",
        poValue: 50_000_000,
        status: "Closed",
        items: [],
        receiptProgressPercent: 100,
      },
    ];

    const goodsHandovers: GoodsHandover[] = [
      {
        id: "gh-1",
        handoverNumber: "BAST-01",
        poId: "po-mat",
        poNumber: "PO-MAT-01",
        projectId: "prj-gantt",
        supplierName: "PT Pipa",
        handoverDate: "2026-08-18",
        receiverName: "Kepala Kebun",
        giverName: "Kurir PT Pipa",
        status: "COMPLETED",
        notes: "Lengkap",
        createdAt: "2026-08-18",
      },
    ];

    const today = parseLocalDate("2026-08-12");
    const weeks = calculateDynamicWeekColumns(project, today);
    const groups = buildMergedScheduleMatrix({
      project,
      weeks,
      today,
      dailyProgress,
      pos,
      goodsHandovers,
    });

    assert.equal(groups.length, 2);

    const physTask = groups[0].tasks[0];
    assert.equal(physTask.cells.W2?.symbol, "#");
    assert.equal(physTask.cells.W4?.manual, true);
    assert.equal(physTask.cells.W4?.note, "Override manual");

    const matTask = groups[1].tasks[0];
    assert.equal(matTask.status, "Completed");
    assert.equal(matTask.progress, 100);
    assert.equal(matTask.cells.W3?.symbol, "DONE");
  });
});
