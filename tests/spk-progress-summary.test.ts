import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeSpkProgressSummary } from "@/context/domains/shared-helpers";
import type {
  DailyProgressRecord,
  Project,
  SPKContract,
  WeeklyProgressRecord,
  WorkItem,
} from "@/types";

function makeWorkItem(overrides: Partial<WorkItem>): WorkItem {
  return {
    id: "wi-daily",
    projectId: "prj-1",
    name: "Galian Saluran",
    type: "Physical",
    weight: 100,
    startDate: "2026-08-01",
    endDate: "2026-10-31",
    procurementType: "Tender",
    progressMode: "Daily",
    progress: 0,
    status: "In Progress",
    phase: "Physical Execution",
    ...overrides,
  };
}

function makeProject(workItems: WorkItem[]): Project {
  return {
    id: "prj-1",
    code: "WMP/26/01-01",
    name: "Normalisasi Saluran",
    description: "Pekerjaan saluran",
    picName: "Budi",
    afceNumber: "AFCE-001",
    afceValue: 100_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui Direksi",
    locationId: "loc-1",
    locationName: "Kebun 1",
    projectType: "Physical Work",
    procurementType: "Tender",
    status: "In Progress",
    progress: 40,
    baselineStartDate: "2026-08-01",
    baselineEndDate: "2026-10-31",
    targetEndDate: "2026-10-31",
    durationDays: 91,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-09-01",
    workItems,
    revisions: [],
    surveyAndBoq: [],
  };
}

function makeSpk(overrides: Partial<SPKContract> = {}): SPKContract {
  return {
    id: "spk-1",
    uspkId: "uspk-1",
    uspkNumber: "USPK-001",
    projectId: "prj-1",
    projectCode: "WMP/26/01-01",
    workItemId: "wi-daily",
    spkNumber: "SPK-001",
    vendorName: "CV Karya",
    value: 100_000_000,
    targetVolume: 100,
    unit: "M3",
    startDate: "2026-08-01",
    endDate: "2026-10-31",
    status: "ACTIVE",
    createdBy: "Admin",
    createdAt: "2026-08-01",
    ...overrides,
  };
}

describe("spk-progress-summary", () => {
  it("tidak menghitung ganda volume pada WBS mode Daily saat terdapat log mingguan/rollup", () => {
    const project = makeProject([makeWorkItem({ id: "wi-daily", progressMode: "Daily" })]);
    const spk = makeSpk({ id: "spk-1", workItemId: "wi-daily", targetVolume: 100, unit: "M3" });

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-1",
        projectId: "prj-1",
        workItemId: "wi-daily",
        workItemName: "Galian Saluran",
        periodType: "DAILY",
        spkId: "spk-1",
        date: "2026-08-10",
        activity: "Galian hari 1",
        actualVolume: 25,
        progressPercent: 25,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-10T10:00:00Z",
      },
      {
        id: "dp-2",
        projectId: "prj-1",
        workItemId: "wi-daily",
        workItemName: "Galian Saluran",
        spkId: "spk-1",
        date: "2026-08-11",
        activity: "Galian hari 2",
        actualVolume: 15,
        progressPercent: 40,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-11T10:00:00Z",
      },
      {
        // Entri bertipe WEEKLY di array dailyProgress harus diabaikan pada mode Daily
        id: "dp-weekly-tag",
        projectId: "prj-1",
        workItemId: "wi-daily",
        workItemName: "Galian Saluran",
        periodType: "WEEKLY",
        spkId: "spk-1",
        date: "2026-08-14",
        activity: "Rekap mingguan",
        actualVolume: 40,
        progressPercent: 40,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-14T10:00:00Z",
      },
    ];

    const weeklyProgress: WeeklyProgressRecord[] = [
      {
        // Rekap mingguan untuk WBS mode Daily tidak boleh ikut dijumlahkan
        id: "wp-rollup",
        projectId: "prj-1",
        workItemId: "wi-daily",
        workItemName: "Galian Saluran",
        periodType: "WEEKLY",
        spkId: "spk-1",
        period: "Minggu 2 Agu",
        startDate: "2026-08-10",
        endDate: "2026-08-16",
        actualVolume: 40,
        plannedProgress: 40,
        actualProgress: 40,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-16T10:00:00Z",
      },
    ];

    const summary = computeSpkProgressSummary({
      spkId: "spk-1",
      spkContracts: [spk],
      projects: [project],
      dailyProgress,
      weeklyProgress,
    });

    assert.equal(summary.realizedVolume, 40);
    assert.equal(summary.remainingVolume, 60);
    assert.equal(summary.percentComplete, 40);
    assert.equal(summary.unit, "M3");
  });

  it("hanya menjumlahkan weeklyProgress untuk WBS mode Weekly dan mengabaikan dailyProgress", () => {
    const project = makeProject([makeWorkItem({ id: "wi-weekly", progressMode: "Weekly" })]);
    const spk = makeSpk({ id: "spk-w", workItemId: "wi-weekly", targetVolume: 200, unit: "Meter" });

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-ignored",
        projectId: "prj-1",
        workItemId: "wi-weekly",
        workItemName: "Galian Saluran",
        periodType: "DAILY",
        spkId: "spk-w",
        date: "2026-08-10",
        activity: "Log harian lama",
        actualVolume: 50,
        progressPercent: 25,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-10T10:00:00Z",
      },
    ];

    const weeklyProgress: WeeklyProgressRecord[] = [
      {
        id: "wp-1",
        projectId: "prj-1",
        workItemId: "wi-weekly",
        workItemName: "Galian Saluran",
        periodType: "WEEKLY",
        spkId: "spk-w",
        period: "W1",
        startDate: "2026-08-01",
        endDate: "2026-08-07",
        actualVolume: 70,
        plannedProgress: 35,
        actualProgress: 35,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-07T10:00:00Z",
      },
      {
        id: "wp-2",
        projectId: "prj-1",
        workItemId: "wi-weekly",
        workItemName: "Galian Saluran",
        periodType: "WEEKLY",
        spkId: "spk-w",
        period: "W2",
        startDate: "2026-08-08",
        endDate: "2026-08-14",
        actualVolume: 80,
        plannedProgress: 75,
        actualProgress: 75,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-14T10:00:00Z",
      },
      {
        // SPK lain harus diabaikan
        id: "wp-other-spk",
        projectId: "prj-1",
        workItemId: "wi-weekly",
        workItemName: "Galian Saluran",
        periodType: "WEEKLY",
        spkId: "spk-lain",
        period: "W2",
        startDate: "2026-08-08",
        endDate: "2026-08-14",
        actualVolume: 99,
        plannedProgress: 50,
        actualProgress: 50,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-14T10:00:00Z",
      },
    ];

    const summary = computeSpkProgressSummary({
      spkId: "spk-w",
      spkContracts: [spk],
      projects: [project],
      dailyProgress,
      weeklyProgress,
    });

    assert.equal(summary.realizedVolume, 150);
    assert.equal(summary.remainingVolume, 50);
    assert.equal(summary.percentComplete, 75);
  });

  it("memisahkan filter log per WBS saat satu SPK mencakup WBS Daily dan WBS Weekly", () => {
    const project = makeProject([
      makeWorkItem({ id: "wi-d", progressMode: "Daily" }),
      makeWorkItem({ id: "wi-w", progressMode: "Weekly" }),
    ]);
    const spk = makeSpk({ id: "spk-mix", workItemId: undefined, targetVolume: 100, unit: "M3" });

    const dailyProgress: DailyProgressRecord[] = [
      {
        id: "dp-d",
        projectId: "prj-1",
        workItemId: "wi-d",
        workItemName: "WBS Daily",
        periodType: "DAILY",
        spkId: "spk-mix",
        date: "2026-08-10",
        activity: "Daily",
        actualVolume: 30,
        progressPercent: 30,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-10T10:00:00Z",
      },
      {
        id: "dp-w-ignored",
        projectId: "prj-1",
        workItemId: "wi-w",
        workItemName: "WBS Weekly",
        periodType: "DAILY",
        spkId: "spk-mix",
        date: "2026-08-10",
        activity: "Daily on weekly WBS",
        actualVolume: 99,
        progressPercent: 50,
        weather: "Cerah",
        notes: "",
        recordedAt: "2026-08-10T10:00:00Z",
      },
    ];

    const weeklyProgress: WeeklyProgressRecord[] = [
      {
        id: "wp-d-ignored",
        projectId: "prj-1",
        workItemId: "wi-d",
        workItemName: "WBS Daily",
        periodType: "WEEKLY",
        spkId: "spk-mix",
        period: "W1",
        startDate: "2026-08-08",
        endDate: "2026-08-14",
        actualVolume: 30,
        plannedProgress: 30,
        actualProgress: 30,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-14T10:00:00Z",
      },
      {
        id: "wp-w",
        projectId: "prj-1",
        workItemId: "wi-w",
        workItemName: "WBS Weekly",
        periodType: "WEEKLY",
        spkId: "spk-mix",
        period: "W1",
        startDate: "2026-08-08",
        endDate: "2026-08-14",
        actualVolume: 45,
        plannedProgress: 45,
        actualProgress: 45,
        variance: 0,
        achievement: 100,
        notes: "",
        recordedAt: "2026-08-14T10:00:00Z",
      },
    ];

    const summary = computeSpkProgressSummary({
      spkId: "spk-mix",
      spkContracts: [spk],
      projects: [project],
      dailyProgress,
      weeklyProgress,
    });

    assert.equal(summary.realizedVolume, 75);
    assert.equal(summary.remainingVolume, 25);
    assert.equal(summary.percentComplete, 75);
  });
});
