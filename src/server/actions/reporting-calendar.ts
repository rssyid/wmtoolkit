"use server";

import { db } from "@/server/db";
import { requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import {
  ResetReportingWeekDefinitionsSchema,
  SaveReportingCalendarSettingSchema,
  SaveReportingWeekDefinitionsSchema,
} from "@/server/schemas";
import { toWibCalendarUtcMidnight } from "@/lib/wib-date";

export async function saveReportingCalendarSettingAction(rawInput: unknown) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const parsed = SaveReportingCalendarSettingSchema.parse(rawInput);

    const existing = await db.reportingCalendarSetting.findUnique({
      where: { id: "default" },
    });

    const saved = await db.reportingCalendarSetting.upsert({
      where: { id: "default" },
      update: {
        weekStartDay: parsed.weekStartDay,
        defaultWeekPrefix: parsed.defaultWeekPrefix,
        updatedById: admin.id,
      },
      create: {
        id: "default",
        weekStartDay: parsed.weekStartDay,
        defaultWeekPrefix: parsed.defaultWeekPrefix,
        updatedById: admin.id,
      },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "MASTER_DATA",
      entityId: saved.id,
      entityTitle: "Pengaturan Siklus Minggu Laporan",
      beforeData: existing
        ? {
            weekStartDay: existing.weekStartDay,
            defaultWeekPrefix: existing.defaultWeekPrefix,
          }
        : null,
      afterData: {
        weekStartDay: saved.weekStartDay,
        defaultWeekPrefix: saved.defaultWeekPrefix,
      },
      notes: `Siklus kalender laporan diperbarui (hari mulai: ${saved.weekStartDay}, awalan: ${saved.defaultWeekPrefix}) oleh ${admin.name}`,
    });

    return { success: true, setting: toPlainObject(saved) };
  } catch (err: unknown) {
    console.error("Gagal menyimpan pengaturan siklus minggu laporan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan pengaturan siklus minggu laporan. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function saveReportingWeekDefinitionsAction(rawInput: unknown) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const parsed = SaveReportingWeekDefinitionsSchema.parse(rawInput);

    const sortedWeeks = [...parsed.weeks].sort((a, b) => a.weekOrder - b.weekOrder);
    const seenOrders = new Set<number>();
    const normalizedWeeks: Array<{
      weekOrder: number;
      weekName: string;
      startDate: Date;
      endDate: Date;
    }> = [];

    for (const w of sortedWeeks) {
      if (seenOrders.has(w.weekOrder)) {
        throw new UserFacingError(
          `Nomor urut minggu (${w.weekOrder}) tidak boleh duplikat dalam satu bulan.`
        );
      }
      seenOrders.add(w.weekOrder);

      const startUtc = toWibCalendarUtcMidnight(w.startDate);
      const endUtc = toWibCalendarUtcMidnight(w.endDate);
      if (!startUtc || !endUtc || startUtc > endUtc) {
        throw new UserFacingError(
          `Rentang tanggal pada ${w.weekName} tidak valid atau tanggal mulai melebihi tanggal selesai.`
        );
      }

      if (normalizedWeeks.length > 0) {
        const prev = normalizedWeeks[normalizedWeeks.length - 1];
        if (startUtc <= prev.endDate) {
          throw new UserFacingError(
            `Rentang tanggal ${w.weekName} tumpang tindih atau mendahului ${prev.weekName}. Pastikan minggu berurutan tanpa tumpang tindih.`
          );
        }
      }

      normalizedWeeks.push({
        weekOrder: w.weekOrder,
        weekName: w.weekName.trim(),
        startDate: startUtc,
        endDate: endUtc,
      });
    }

    const lockKey = `reporting-week:${parsed.year}-${parsed.month}`;
    const createdRows = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      await tx.reportingWeekDefinition.deleteMany({
        where: { year: parsed.year, month: parsed.month },
      });

      const inserted = [];
      for (const item of normalizedWeeks) {
        const row = await tx.reportingWeekDefinition.create({
          data: {
            year: parsed.year,
            month: parsed.month,
            weekOrder: item.weekOrder,
            weekName: item.weekName,
            startDate: item.startDate,
            endDate: item.endDate,
            updatedById: admin.id,
          },
        });
        inserted.push(row);
      }
      return inserted;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "MASTER_DATA",
      entityId: `${parsed.year}-${String(parsed.month).padStart(2, "0")}`,
      entityTitle: `Definisi Minggu Laporan ${parsed.month}/${parsed.year}`,
      afterData: {
        year: parsed.year,
        month: parsed.month,
        weeksCount: createdRows.length,
      },
      notes: `Override definisi minggu laporan ${parsed.month}/${parsed.year} disimpan (${createdRows.length} minggu) oleh ${admin.name}`,
    });

    return { success: true, definitions: toPlainObject(createdRows) };
  } catch (err: unknown) {
    console.error("Gagal menyimpan definisi minggu laporan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan definisi minggu laporan. Periksa rentang tanggal lalu coba lagi."
      ),
    };
  }
}

export async function resetReportingWeekDefinitionsAction(rawInput: unknown) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const parsed = ResetReportingWeekDefinitionsSchema.parse(rawInput);

    const lockKey = `reporting-week:${parsed.year}-${parsed.month}`;
    const deleted = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      return tx.reportingWeekDefinition.deleteMany({
        where: { year: parsed.year, month: parsed.month },
      });
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "MASTER_DATA",
      entityId: `${parsed.year}-${String(parsed.month).padStart(2, "0")}`,
      entityTitle: `Reset Minggu Laporan ${parsed.month}/${parsed.year}`,
      afterData: {
        year: parsed.year,
        month: parsed.month,
        deletedCount: deleted.count,
      },
      notes: `Override minggu laporan ${parsed.month}/${parsed.year} direset ke generasi otomatis oleh ${admin.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mereset definisi minggu laporan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mereset definisi minggu laporan. Coba beberapa saat lagi."
      ),
    };
  }
}
