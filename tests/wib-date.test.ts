import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addCalendarDaysUtc,
  getTodayWibDateKey,
  getWibDateParts,
  toWibCalendarUtcMidnight,
  toWibDateKey,
} from "@/lib/wib-date";
import { getTodayDateString } from "@/context/domains/shared-helpers";

describe("wib-date", () => {
  it("mengonversi timestamp UTC rentang 00:00-06:59 WIB ke hari kalender WIB yang benar", () => {
    // 2026-10-23T16:59:59.000Z = 2026-10-23 23:59:59 WIB
    assert.equal(toWibDateKey("2026-10-23T16:59:59.000Z"), "2026-10-23");
    // 2026-10-23T17:00:00.000Z = 2026-10-24 00:00:00 WIB
    assert.equal(toWibDateKey("2026-10-23T17:00:00.000Z"), "2026-10-24");
    // 2026-10-23T23:59:59.000Z = 2026-10-24 06:59:59 WIB
    assert.equal(toWibDateKey("2026-10-23T23:59:59.000Z"), "2026-10-24");

    assert.equal(getTodayWibDateKey(new Date("2026-10-23T18:30:00.000Z")), "2026-10-24");
    assert.equal(getTodayDateString(new Date("2026-10-23T18:30:00.000Z")), "2026-10-24");
  });

  it("mempertahankan tanggal polos tanpa zona waktu dan menolak input tidak valid", () => {
    assert.equal(toWibDateKey("2026-10-23"), "2026-10-23");
    assert.equal(toWibDateKey("2026-10-23T00:00:00"), "2026-10-23");
    assert.equal(toWibDateKey(""), null);
    assert.equal(toWibDateKey(null), null);
    assert.equal(toWibDateKey("2026-02-30"), null);
    assert.equal(toWibDateKey("bukan-tanggal"), null);
  });

  it("mengurai bagian tanggal WIB dan membangun batas hari UTC midnight secara konsisten", () => {
    // 2026-12-31T18:00:00.000Z = 2027-01-01 01:00 WIB (pergantian tahun!)
    const newYearWib = new Date("2026-12-31T18:00:00.000Z");
    assert.deepEqual(getWibDateParts(newYearWib), { year: 2027, month: 1, day: 1 });

    const utcMidnight = toWibCalendarUtcMidnight(newYearWib)!;
    assert.equal(utcMidnight.toISOString(), "2027-01-01T00:00:00.000Z");

    const plusThree = addCalendarDaysUtc(utcMidnight, 3);
    assert.equal(plusThree.toISOString(), "2027-01-04T00:00:00.000Z");
  });
});
