import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deduplicateBatchNotificationRows,
  groupProjectEwsUpdates,
} from "@/server/notifications";

describe("cron-batch-notifications", () => {
  it("mengelompokkan perubahan ewsStatus proyek menjadi 3 bucket batch update", () => {
    const todayMidnight = new Date("2026-12-09T00:00:00.000Z");
    const threeDaysLater = new Date("2026-12-12T00:00:00.000Z");

    const result = groupProjectEwsUpdates(
      [
        {
          id: "p-overdue",
          targetEndDate: new Date("2026-12-08T00:00:00.000Z"),
          scheduleVarianceDays: 0,
          ewsStatus: "Normal",
        },
        {
          id: "p-soon",
          targetEndDate: new Date("2026-12-11T00:00:00.000Z"),
          scheduleVarianceDays: 0,
          ewsStatus: "Normal",
        },
        {
          id: "p-recovered",
          targetEndDate: new Date("2026-12-25T00:00:00.000Z"),
          scheduleVarianceDays: 0,
          ewsStatus: "Warning",
        },
        {
          id: "p-unchanged",
          targetEndDate: new Date("2026-12-25T00:00:00.000Z"),
          scheduleVarianceDays: 0,
          ewsStatus: "Normal",
        },
      ],
      todayMidnight,
      threeDaysLater
    );

    assert.deepEqual(result.toCriticalIds, ["p-overdue"]);
    assert.deepEqual(result.toWarningIds, ["p-soon"]);
    assert.deepEqual(result.toNormalIds, ["p-recovered"]);
    assert.equal(result.nextStatusById.get("p-unchanged"), "Normal");
  });

  it("menyaring notifikasi non-aktif, opt-out setting, duplikasi DB 24 jam, dan duplikasi intra-batch", () => {
    const rows = deduplicateBatchNotificationRows({
      candidates: [
        {
          userIds: ["u-active", "u-inactive", "u-optout", "u-active"],
          type: "LATE_PROJECT",
          title: "Proyek Terlambat A",
          message: "Pesan 1",
          priority: "critical",
          projectId: "prj-1",
          dedupWindowHours: 24,
        },
        {
          // Duplikat persis dalam batch yang sama harus dilewati
          userIds: ["u-active"],
          type: "LATE_PROJECT",
          title: "Proyek Terlambat A",
          message: "Pesan 1 duplikat",
          priority: "critical",
          projectId: "prj-1",
          dedupWindowHours: 24,
        },
        {
          // Sudah ada di recentKeys (24 jam terakhir) harus dilewati
          userIds: ["u-active"],
          type: "PENDING_APPROVAL",
          title: "AFCE Menunggu",
          message: "Pesan 2",
          priority: "warning",
          projectId: "prj-2",
          dedupWindowHours: 24,
        },
        {
          // SYSTEM tetap dikirim meski user mematikan tipe lain
          userIds: ["u-optout"],
          type: "SYSTEM",
          title: "Info Sistem",
          message: "Pesan sistem",
          projectId: "prj-3",
        },
      ],
      activeUserIds: new Set(["u-active", "u-optout"]),
      disabledPairs: new Set(["u-optout|LATE_PROJECT"]),
      recentKeys: new Set(["u-active|PENDING_APPROVAL|prj-2|AFCE Menunggu"]),
    });

    assert.equal(rows.length, 2);
    assert.equal(rows[0].userId, "u-active");
    assert.equal(rows[0].title, "Proyek Terlambat A");
    assert.equal(rows[1].userId, "u-optout");
    assert.equal(rows[1].type, "SYSTEM");
  });
});
