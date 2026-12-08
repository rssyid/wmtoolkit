import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateDaysBetween,
  calculateWeeksBetween,
  formatIDDate,
  formatIDR,
  formatWibDateStamp,
  getStatusSemanticClass,
  isProjectDelayed,
  resolveStatusMeta,
} from "@/lib/utils";

describe("utils", () => {
  it("memformat nominal Rupiah dan menangani NaN", () => {
    const formatted = formatIDR(120_000_000).replace(/\u00a0/g, " ");
    assert.equal(formatted, "Rp 120.000.000");
    assert.equal(formatIDR(Number.NaN), "Rp 0");
  });

  it("memformat tanggal Indonesia singkat, penuh, zona WIB, dan fallback kosong", () => {
    assert.equal(formatIDDate("2026-10-23"), "23 Okt 2026");
    assert.equal(formatIDDate("2026-10-23T00:00:00"), "23 Okt 2026");
    assert.equal(formatIDDate("2026-10-23T00:00:00", true), "23 Oktober 2026");
    assert.equal(formatIDDate("2026-10-23T17:30:00.000Z"), "24 Okt 2026");
    assert.equal(formatWibDateStamp(new Date("2026-10-23T17:30:00.000Z")), "20261024");
    assert.equal(formatIDDate(null), "-");
    assert.equal(formatIDDate(undefined), "-");
  });

  it("menghitung selisih hari dan minggu dengan guard tanggal terbalik", () => {
    assert.equal(calculateDaysBetween("2026-08-01", "2026-08-15"), 14);
    assert.equal(calculateDaysBetween("2026-08-15", "2026-08-01"), 0);
    assert.equal(calculateWeeksBetween("2026-08-01", "2026-08-16"), 3);
  });

  it("mendeteksi proyek terlambat / EWS Warning & Critical", () => {
    const fixedNow = new Date(2026, 9, 15);
    assert.equal(isProjectDelayed({ scheduleVarianceDays: 8, ewsStatus: "Normal" }, fixedNow), true);
    assert.equal(isProjectDelayed({ scheduleVarianceDays: 0, ewsStatus: "Warning" }, fixedNow), true);
    assert.equal(isProjectDelayed({ scheduleVarianceDays: 0, ewsStatus: "Critical" }, fixedNow), true);
    assert.equal(
      isProjectDelayed({ scheduleVarianceDays: 0, ewsStatus: "Normal", targetEndDate: "2026-10-10", status: "In Progress" }, fixedNow),
      true
    );
    assert.equal(
      isProjectDelayed({ scheduleVarianceDays: 0, ewsStatus: "Normal", targetEndDate: "2026-10-10", status: "Completed" }, fixedNow),
      false
    );
    assert.equal(isProjectDelayed({ scheduleVarianceDays: 7, ewsStatus: "Normal", targetEndDate: "2026-10-20" }, fixedNow), false);
  });

  it("memetakan label dan tone semantik status tanpa salah klasifikasi", () => {
    assert.deepEqual(resolveStatusMeta("In Progress"), { tone: "info", label: "Berjalan" });
    assert.deepEqual(resolveStatusMeta("Approved"), { tone: "success", label: "Disetujui" });
    assert.deepEqual(resolveStatusMeta("Partially Received"), {
      tone: "warning",
      label: "Diterima Sebagian",
    });
    assert.deepEqual(resolveStatusMeta("not_recommended"), {
      tone: "danger",
      label: "Tidak Direkomendasikan",
    });
    assert.deepEqual(resolveStatusMeta("recommended"), {
      tone: "success",
      label: "Direkomendasikan",
    });
    assert.deepEqual(resolveStatusMeta("Draft"), { tone: "neutral", label: "Draf" });
    assert.deepEqual(resolveStatusMeta("Need Revision"), {
      tone: "warning",
      label: "Perlu Revisi",
    });
    assert.deepEqual(resolveStatusMeta("need_revision"), {
      tone: "warning",
      label: "Perlu Revisi",
    });

    const semantic = getStatusSemanticClass("Cancelled");
    assert.equal(semantic.tone, "danger");
    assert.equal(semantic.label, "Dibatalkan");
    assert.match(semantic.badge, /bg-status-danger-bg/);
  });
});
