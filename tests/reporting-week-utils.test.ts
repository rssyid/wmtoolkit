import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compareWeekKey,
  generateDefaultWeeksForMonth,
  resolveWeekForDate,
  resolveWeeksForMonth,
} from "@/lib/reporting-week-utils";
import type { ReportingCalendarSetting, ReportingWeekDefinition } from "@/types";

function expandDateRangeUtc(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  for (let cur = new Date(start); cur <= end; cur.setUTCDate(cur.getUTCDate() + 1)) {
    result.push(cur.toISOString().slice(0, 10));
  }
  return result;
}

describe("reporting-week-utils", () => {
  it("menghasilkan 4 minggu dan 5 minggu pada mode business week (Senin-Minggu)", () => {
    const feb2026 = generateDefaultWeeksForMonth(2026, 2, 1, "W");
    assert.equal(feb2026.length, 4);
    assert.deepEqual(
      feb2026.map((w) => ({
        weekOrder: w.weekOrder,
        weekName: w.weekName,
        startDate: w.startDate,
        endDate: w.endDate,
        isCustom: w.isCustom,
      })),
      [
        { weekOrder: 1, weekName: "W1", startDate: "2026-01-26", endDate: "2026-02-01", isCustom: false },
        { weekOrder: 2, weekName: "W2", startDate: "2026-02-02", endDate: "2026-02-08", isCustom: false },
        { weekOrder: 3, weekName: "W3", startDate: "2026-02-09", endDate: "2026-02-15", isCustom: false },
        { weekOrder: 4, weekName: "W4", startDate: "2026-02-16", endDate: "2026-02-22", isCustom: false },
      ]
    );

    const mar2026 = generateDefaultWeeksForMonth(2026, 3, 1, "W");
    assert.equal(mar2026.length, 5);
    assert.equal(mar2026[0].startDate, "2026-02-23");
    assert.equal(mar2026[0].endDate, "2026-03-01");
    assert.equal(mar2026[4].weekName, "W5");
    assert.equal(mar2026[4].startDate, "2026-03-23");
    assert.equal(mar2026[4].endDate, "2026-03-29");

    assert.deepEqual(generateDefaultWeeksForMonth(2026, 0, 1, "W"), []);
    assert.deepEqual(generateDefaultWeeksForMonth(2026, 13, 1, "W"), []);
  });

  it("menjaga kontinuitas siklus Kamis sampai Rabu untuk Desember 2026 dan Januari 2027 tanpa celah atau duplikasi", () => {
    const des2026 = generateDefaultWeeksForMonth(2026, 12, 4, "W");
    const jan2027 = generateDefaultWeeksForMonth(2027, 1, 4, "W");

    assert.equal(des2026.length, 5);
    assert.equal(jan2027.length, 4);

    assert.equal(des2026[0].startDate, "2026-11-26");
    assert.equal(des2026[0].endDate, "2026-12-02");
    assert.equal(des2026[4].startDate, "2026-12-24");
    assert.equal(des2026[4].endDate, "2026-12-30");

    assert.equal(jan2027[0].startDate, "2026-12-31");
    assert.equal(jan2027[0].endDate, "2027-01-06");
    assert.equal(jan2027[3].startDate, "2027-01-21");
    assert.equal(jan2027[3].endDate, "2027-01-27");

    const combinedWeeks = [...des2026, ...jan2027];
    const coveredDates: string[] = [];
    for (const week of combinedWeeks) {
      const startDay = new Date(`${week.startDate}T00:00:00Z`).getUTCDay();
      const endDay = new Date(`${week.endDate}T00:00:00Z`).getUTCDay();
      assert.equal(startDay, 4, `Awal minggu ${week.weekName} harus hari Kamis`);
      assert.equal(endDay, 3, `Akhir minggu ${week.weekName} harus hari Rabu`);
      const days = expandDateRangeUtc(week.startDate, week.endDate);
      assert.equal(days.length, 7);
      coveredDates.push(...days);
    }

    const expectedDates = expandDateRangeUtc("2026-11-26", "2027-01-27");
    assert.equal(coveredDates.length, expectedDates.length);
    assert.equal(new Set(coveredDates).size, expectedDates.length);
    assert.deepEqual(coveredDates, expectedDates);
  });

  it("menggunakan definisi minggu kustom di resolveWeeksForMonth dan fallback otomatis jika tidak ada definisi", () => {
    const setting: Pick<ReportingCalendarSetting, "weekStartDay" | "defaultWeekPrefix"> = {
      weekStartDay: 4,
      defaultWeekPrefix: "M",
    };

    const customDefs: ReportingWeekDefinition[] = [
      {
        id: "def-2",
        year: 2026,
        month: 12,
        weekOrder: 2,
        weekName: "Minggu 2",
        startDate: "2026-12-08",
        endDate: "2026-12-14",
      },
      {
        id: "def-1",
        year: 2026,
        month: 12,
        weekOrder: 1,
        weekName: "M1",
        startDate: "2026-12-01",
        endDate: "2026-12-07",
      },
    ];

    const resolvedCustom = resolveWeeksForMonth(2026, 12, setting, customDefs);
    assert.equal(resolvedCustom.length, 2);
    assert.deepEqual(resolvedCustom, [
      {
        year: 2026,
        month: 12,
        weekOrder: 1,
        weekName: "M1",
        startDate: "2026-12-01",
        endDate: "2026-12-07",
        isCustom: true,
      },
      {
        year: 2026,
        month: 12,
        weekOrder: 2,
        weekName: "Minggu 2",
        startDate: "2026-12-08",
        endDate: "2026-12-14",
        isCustom: true,
      },
    ]);

    const resolvedFallback = resolveWeeksForMonth(2027, 1, setting, customDefs);
    assert.equal(resolvedFallback.length, 4);
    assert.equal(resolvedFallback[0].isCustom, false);
    assert.equal(resolvedFallback[0].weekName, "M1");
    assert.equal(resolvedFallback[0].startDate, "2026-12-31");
    assert.equal(resolvedFallback[0].endDate, "2027-01-06");
  });

  it("memetakan tanggal ke minggu laporan melalui resolveWeekForDate dan membandingkan kunci minggu dengan compareWeekKey", () => {
    const setting: Pick<ReportingCalendarSetting, "weekStartDay" | "defaultWeekPrefix"> = {
      weekStartDay: 4,
      defaultWeekPrefix: "W",
    };
    const customDefs: ReportingWeekDefinition[] = [
      {
        id: "def-custom",
        year: 2026,
        month: 12,
        weekOrder: 1,
        weekName: "M1",
        startDate: "2026-12-01",
        endDate: "2026-12-07",
      },
    ];

    const customMatch = resolveWeekForDate("2026-12-05", setting, customDefs);
    assert.ok(customMatch);
    assert.equal(customMatch.isCustom, true);
    assert.equal(customMatch.weekName, "M1");
    assert.equal(customMatch.year, 2026);
    assert.equal(customMatch.month, 12);
    assert.equal(customMatch.weekOrder, 1);

    const crossYearMatch = resolveWeekForDate("2026-12-31T10:00:00+07:00", setting, customDefs);
    assert.ok(crossYearMatch);
    assert.equal(crossYearMatch.isCustom, false);
    assert.equal(crossYearMatch.year, 2027);
    assert.equal(crossYearMatch.month, 1);
    assert.equal(crossYearMatch.weekOrder, 1);
    assert.equal(crossYearMatch.startDate, "2026-12-31");
    assert.equal(crossYearMatch.endDate, "2027-01-06");

    assert.equal(resolveWeekForDate(null, setting, customDefs), null);
    assert.equal(resolveWeekForDate("tanggal-tidak-valid", setting, customDefs), null);

    assert.ok(
      compareWeekKey({ year: 2026, month: 12, weekOrder: 5 }, { year: 2027, month: 1, weekOrder: 1 }) < 0
    );
    assert.ok(
      compareWeekKey({ year: 2026, month: 12, weekOrder: 1 }, { year: 2026, month: 11, weekOrder: 5 }) > 0
    );
    assert.equal(
      compareWeekKey({ year: 2026, month: 12, weekOrder: 2 }, { year: 2026, month: 12, weekOrder: 2 }),
      0
    );
  });
});
