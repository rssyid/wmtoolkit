import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAutoSCurveData,
  calculateLinearPlannedProgress,
  calculateVolumeProgressPercent,
  computeDailyVolumeInRange,
  computeUnifiedRealizedVolume,
  filterPhysicalWorkItems,
  filterWorkItemsForPr,
  filterWorkItemsForUspk,
  isPhysicalWorkItem,
  resolveWorkItemVolumeTarget,
} from "@/lib/work-item-progress-utils";
import type {
  DailyProgressRecord,
  Project,
  SPKContract,
  USPKItem,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";

const WORK_ITEMS: WorkItem[] = [
  {
    id: "wi-phys",
    projectId: "prj-1",
    name: "Pembangunan Jalan Kebun",
    type: "Physical",
    weight: 50,
    startDate: "2026-10-01",
    endDate: "2026-11-30",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 0,
    status: "Planned",
    phase: "Physical Execution",
  },
  {
    id: "wi-mat",
    projectId: "prj-1",
    name: "Pengadaan Sirtu & Batu",
    type: "Material",
    weight: 30,
    startDate: "2026-10-01",
    endDate: "2026-11-15",
    procurementType: "Purchase",
    progressMode: "Weekly",
    progress: 0,
    status: "Planned",
    phase: "Supporting Materials",
  },
  {
    id: "wi-prep",
    projectId: "prj-1",
    name: "Mobilisasi & Tender",
    type: "Physical",
    weight: 20,
    startDate: "2026-09-20",
    endDate: "2026-09-30",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 0,
    status: "Planned",
    phase: "Tender",
  },
];

describe("work-item-progress-utils", () => {
  it("memisahkan item pekerjaan PR (non Physical Execution) dan USPK (non Supporting Materials)", () => {
    const prItems = filterWorkItemsForPr(WORK_ITEMS);
    assert.deepEqual(
      prItems.map((i) => i.id),
      ["wi-mat", "wi-prep"]
    );

    const uspkItems = filterWorkItemsForUspk(WORK_ITEMS);
    assert.deepEqual(
      uspkItems.map((i) => i.id),
      ["wi-phys", "wi-prep"]
    );
  });

  it("menarik target volume dan satuan berdasarkan prioritas SPK -> USPK -> Log", () => {
    const uspks: USPKItem[] = [
      {
        id: "uspk-rej",
        projectId: "prj-1",
        projectCode: "PRJ-1",
        workItemId: "wi-phys",
        uspkNumber: "USPK-001",
        vendorName: "CV A",
        scope: "Galian",
        value: 50_000_000,
        targetVolume: 200,
        unit: "M3",
        startDate: "2026-10-01",
        endDate: "2026-10-30",
        status: "REJECTED",
        createdBy: "Admin",
        createdAt: "2026-10-01",
      },
      {
        id: "uspk-ok",
        projectId: "prj-1",
        projectCode: "PRJ-1",
        workItemId: "wi-phys",
        uspkNumber: "USPK-002",
        vendorName: "Tim Swakelola Kebun",
        scope: "Galian",
        value: 45_000_000,
        targetVolume: 150,
        unit: "M3",
        startDate: "2026-10-02",
        endDate: "2026-10-30",
        status: "SUBMITTED",
        createdBy: "Admin",
        createdAt: "2026-10-02",
      },
    ];

    const spks: SPKContract[] = [
      {
        id: "spk-1",
        uspkId: "uspk-ok",
        uspkNumber: "USPK-002",
        projectId: "prj-1",
        projectCode: "PRJ-1",
        workItemId: "wi-phys",
        spkNumber: "SPK-002",
        vendorName: "CV Kontraktor",
        value: 45_000_000,
        targetVolume: 180,
        unit: "Ha",
        startDate: "2026-10-03",
        endDate: "2026-10-30",
        status: "ACTIVE",
        createdBy: "Admin",
        createdAt: "2026-10-03",
      },
    ];

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-log",
        projectId: "prj-1",
        workItemId: "wi-prep",
        workItemName: "Mobilisasi & Tender",
        date: "2026-10-05",
        activity: "Pembersihan",
        plannedVolume: 80,
        unit: "Titik",
        progressPercent: 25,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-10-05T10:00:00Z",
      },
    ];

    // Ada SPK aktif -> prioritaskan SPK
    const fromSpk = resolveWorkItemVolumeTarget({
      workItemId: "wi-phys",
      projectId: "prj-1",
      spkContracts: spks,
      uspks,
      dailyProgress,
    });
    assert.equal(fromSpk.sourceType, "SPK");
    assert.equal(fromSpk.targetVolume, 180);
    assert.equal(fromSpk.unit, "Ha");

    // Tidak ada SPK (atau selectedSpkId="none") -> tarik USPK non-rejected
    const fromUspk = resolveWorkItemVolumeTarget({
      workItemId: "wi-phys",
      projectId: "prj-1",
      spkContracts: [],
      uspks,
      dailyProgress,
    });
    assert.equal(fromUspk.sourceType, "USPK");
    assert.equal(fromUspk.targetVolume, 150);
    assert.equal(fromUspk.unit, "M3");
    assert.equal(fromUspk.sourceLabel, "USPK USPK-002");

    // Tidak ada SPK & USPK -> fallback ke log harian sebelumnya
    const fromLog = resolveWorkItemVolumeTarget({
      workItemId: "wi-prep",
      projectId: "prj-1",
      spkContracts: spks,
      uspks,
      dailyProgress,
    });
    assert.equal(fromLog.sourceType, "LOG");
    assert.equal(fromLog.targetVolume, 80);
    assert.equal(fromLog.unit, "Titik");

    // Tidak ada target sama sekali
    const none = resolveWorkItemVolumeTarget({
      workItemId: "wi-mat",
      projectId: "prj-1",
      spkContracts: spks,
      uspks,
      dailyProgress,
    });
    assert.equal(none.sourceType, "NONE");
    assert.equal(none.targetVolume, 0);

    // Mode strictSource mengabaikan log harian lama saat belum ada SPK/USPK
    const strictNone = resolveWorkItemVolumeTarget({
      workItemId: "wi-prep",
      projectId: "prj-1",
      spkContracts: spks,
      uspks,
      dailyProgress,
      strictSource: true,
    });
    assert.equal(strictNone.sourceType, "NONE");
    assert.equal(strictNone.targetVolume, 0);

    // Mengabaikan selectedSpkId yang terikat pada workItemId lain
    const mismatchedSpk = resolveWorkItemVolumeTarget({
      workItemId: "wi-prep",
      projectId: "prj-1",
      spkContracts: spks,
      uspks,
      selectedSpkId: "spk-1",
      strictSource: true,
    });
    assert.equal(mismatchedSpk.sourceType, "NONE");
    assert.equal(mismatchedSpk.targetVolume, 0);
  });

  it("memfilter pekerjaan fisik, menjumlahkan kolam volume terpadu, dan membentuk Kurva-S otomatis", () => {
    assert.equal(isPhysicalWorkItem(WORK_ITEMS[0]), true);
    assert.equal(isPhysicalWorkItem(WORK_ITEMS[1]), false);
    assert.deepEqual(
      filterPhysicalWorkItems(WORK_ITEMS).map((i) => i.id),
      ["wi-phys", "wi-prep"]
    );

    const project: Project = {
      id: "prj-1",
      code: "PRJ-1",
      name: "Proyek Drainase",
      description: "",
      afceNumber: "AFCE-1",
      afceValue: 100_000_000,
      afceStatus: "Approved",
      approvalStatus: "Disetujui",
      locationId: "loc-1",
      locationName: "Kebun A",
      projectType: "Combined",
      procurementType: "Tender",
      status: "In Progress",
      progress: 0,
      baselineStartDate: "2026-10-01",
      baselineEndDate: "2026-10-28",
      targetEndDate: "2026-10-28",
      durationDays: 28,
      scheduleVarianceDays: 0,
      ewsStatus: "Normal",
      lastUpdated: "2026-10-15",
      workItems: [
        { ...WORK_ITEMS[0], weight: 100, startDate: "2026-10-01", endDate: "2026-10-28" },
        { ...WORK_ITEMS[1], weight: 0 },
      ],
      revisions: [],
      surveyAndBoq: [],
    };

    const uspks: USPKItem[] = [
      {
        id: "uspk-phys",
        projectId: "prj-1",
        projectCode: "PRJ-1",
        workItemId: "wi-phys",
        uspkNumber: "USPK-010",
        vendorName: "Tim Swakelola Kebun",
        scope: "Galian",
        value: 50_000_000,
        targetVolume: 100,
        unit: "M3",
        startDate: "2026-10-01",
        endDate: "2026-10-28",
        status: "APPROVED",
        createdBy: "Admin",
        createdAt: "2026-10-01",
      },
    ];

    const dailyLogs: DailyProgressRecord[] = [
      {
        id: "d1",
        projectId: "prj-1",
        workItemId: "wi-phys",
        workItemName: "Pembangunan Jalan Kebun",
        date: "2026-10-03",
        activity: "Segmen 1",
        actualVolume: 20,
        unit: "M3",
        progressPercent: 20,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-10-03T10:00:00Z",
      },
    ];

    const weeklyLogs: WeeklyProgressRecord[] = [
      {
        id: "w1",
        projectId: "prj-1",
        workItemId: "wi-phys",
        workItemName: "Pembangunan Jalan Kebun",
        periodType: "WEEKLY",
        period: "Minggu 2",
        startDate: "2026-10-08",
        endDate: "2026-10-14",
        actualVolume: 30,
        unit: "M3",
        plannedProgress: 50,
        actualProgress: 50,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-10-14T10:00:00Z",
      },
    ];

    const unifiedDailyMode = computeUnifiedRealizedVolume({
      workItemId: "wi-phys",
      projectId: "prj-1",
      dailyProgress: dailyLogs,
      weeklyProgress: weeklyLogs,
      progressMode: "Daily",
    });
    assert.equal(unifiedDailyMode, 20);

    const unifiedWeeklyMode = computeUnifiedRealizedVolume({
      workItemId: "wi-phys",
      projectId: "prj-1",
      dailyProgress: dailyLogs,
      weeklyProgress: weeklyLogs,
      progressMode: "Weekly",
    });
    assert.equal(unifiedWeeklyMode, 30);

    assert.equal(
      computeDailyVolumeInRange({
        workItemId: "wi-phys",
        projectId: "prj-1",
        startDate: "2026-10-01",
        endDate: "2026-10-07",
        dailyProgress: dailyLogs,
      }),
      20
    );
    assert.equal(
      computeDailyVolumeInRange({
        workItemId: "wi-phys",
        projectId: "prj-1",
        startDate: "2026-10-08",
        endDate: "2026-10-14",
        dailyProgress: dailyLogs,
      }),
      0
    );

    assert.equal(calculateLinearPlannedProgress("2026-10-01", "2026-10-11", "2026-10-06"), 50);

    const curveDaily = buildAutoSCurveData({
      project,
      workItems: [{ ...project.workItems[0], progressMode: "Daily" }],
      dailyProgress: dailyLogs,
      weeklyProgress: weeklyLogs,
      uspks,
      today: new Date(2026, 9, 15),
    });
    assert.equal(curveDaily.length, 4);
    assert.equal(curveDaily[0].week, "M1");
    assert.equal(curveDaily[0].actual, 20);
    assert.equal(curveDaily[1].actual, 20);
    assert.equal(curveDaily[3].actual, null);

    const curveWeekly = buildAutoSCurveData({
      project,
      workItems: [{ ...project.workItems[0], progressMode: "Weekly" }],
      dailyProgress: dailyLogs,
      weeklyProgress: weeklyLogs,
      uspks,
      today: new Date(2026, 9, 15),
    });
    assert.equal(curveWeekly[0].actual, 0);
    assert.equal(curveWeekly[1].actual, 30);
  });

  it("menghitung persentase progres berdasarkan volume kumulatif / target", () => {
    assert.equal(calculateVolumeProgressPercent(50, 200), 25);
    assert.equal(calculateVolumeProgressPercent(250, 200), 100);
    assert.equal(calculateVolumeProgressPercent(0, 200), 0);
    assert.equal(calculateVolumeProgressPercent(30, 0, 42), 42);
  });
});
