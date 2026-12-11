"use server";

import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { safeRevalidatePath as revalidatePath } from "@/server/revalidate";
import { buildResetOnboardingState } from "@/lib/onboarding-guide";
import { ResetAllOnboardingSchema } from "@/server/schemas";
import {
  deleteAllTransactionTablesTx,
  evaluateClearDemoDataGuard,
  evaluateResetToEmptyProductionGuard,
  evaluateSeedDemoProjectsGuard,
  syncStandardMasterData,
} from "@/server/admin-maintenance";
import { seedDemoProjectsWithClient } from "@/server/demo-projects-seed";

export async function seedMasterDataAction() {
  try {
    const user = await requireRole(["ADMIN"]);
    await syncStandardMasterData(db, user.id);

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SYSTEM",
      entityId: "master-data-seed",
      entityTitle: "Sinkronisasi master data",
      notes: `Admin ${user.name} menyinkronkan master data standar ke basis data.`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath("/settings");
    revalidatePath("/notifications");
    revalidatePath("/master-data/locations");
    return { success: true, message: "Master data berhasil disinkronkan ke basis data." };
  } catch (error: unknown) {
    console.error("Gagal sinkronisasi master data:", error);
    return {
      success: false,
      message: formatActionError(error, "Gagal menyinkronkan master data. Coba beberapa saat lagi."),
    };
  }
}

export async function seedDemoProjectsAction(confirmationPhrase?: string) {
  try {
    const user = await requireRole(["ADMIN"]);

    const guard = evaluateSeedDemoProjectsGuard({
      nodeEnv: process.env.NODE_ENV,
      allowProdDemoReset: process.env.ALLOW_PROD_DEMO_RESET,
      confirmationPhrase,
    });
    if (!guard.allowed) {
      return {
        success: false,
        message: guard.message,
      };
    }

    const summary = await seedDemoProjectsWithClient(db, {
      triggeredByUserId: user.id,
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "SYSTEM",
      entityId: "demo-projects-seed",
      entityTitle: "Muat Data Demo (8 Proyek)",
      afterData: summary as unknown as Record<string, unknown>,
      notes: `Admin ${user.name} memuat ulang 8 proyek demo lengkap beserta transaksi pengadaan, progres, revisi jadwal, diskusi, dan notifikasi.`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath("/settings");
    revalidatePath("/notifications");
    revalidatePath("/reports");
    return {
      success: true,
      message: `8 proyek demo lengkap berhasil dimuat (${summary.afces} AFCE, ${summary.pos} PO, ${summary.spks} SPK).`,
      summary,
    };
  } catch (error: unknown) {
    console.error("Gagal memuat data proyek demo:", error);
    return {
      success: false,
      message: formatActionError(error, "Gagal memuat data proyek demo. Coba beberapa saat lagi."),
    };
  }
}

export async function clearDemoDataAction(confirmationPhrase?: string) {
  try {
    const user = await requireRole(["ADMIN"]);

    const guard = evaluateClearDemoDataGuard({
      nodeEnv: process.env.NODE_ENV,
      allowProdDemoReset: process.env.ALLOW_PROD_DEMO_RESET,
      confirmationPhrase,
    });
    if (!guard.allowed) {
      return {
        success: false,
        message: guard.message,
      };
    }

    const storageCleanup = await db.$transaction(async (tx) => {
      return deleteAllTransactionTablesTx(tx);
    });
    await storageCleanup.deletePhysicalFiles();

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "SYSTEM",
      entityId: "system-clear",
      entityTitle: "Pembersihan Data Transaksi Proyek",
      notes: `Admin ${user.name} membersihkan seluruh data transaksi proyek (rekaman audit log tetap dipertahankan).`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath("/settings");
    revalidatePath("/notifications");
    return {
      success: true,
      message: "Seluruh transaksi proyek berhasil dibersihkan. Jejak audit tetap terjaga.",
    };
  } catch (error: unknown) {
    console.error("Gagal membersihkan data transaksi:", error);
    return {
      success: false,
      message: formatActionError(error, "Gagal membersihkan data transaksi. Coba beberapa saat lagi."),
    };
  }
}

export async function resetToEmptyProductionAction(confirmationText?: string) {
  try {
    const user = await requireRole(["ADMIN"]);

    const guard = evaluateResetToEmptyProductionGuard({
      nodeEnv: process.env.NODE_ENV,
      allowProdDemoReset: process.env.ALLOW_PROD_DEMO_RESET,
      confirmationText,
    });
    if (!guard.allowed) {
      return {
        success: false,
        message: guard.message,
      };
    }

    const storageCleanup = await db.$transaction(async (tx) => {
      return deleteAllTransactionTablesTx(tx);
    });
    await storageCleanup.deletePhysicalFiles();

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "SYSTEM",
      entityId: "system-prod-reset",
      entityTitle: "Reset Basis Data Transaksi Produksi",
      notes: `Admin ${user.name} melakukan reset seluruh tabel transaksi ke kondisi awal produksi bersih (rekaman audit log tetap dipertahankan).`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath("/settings");
    revalidatePath("/notifications");
    return {
      success: true,
      message:
        "Basis data transaksi berhasil direset ke kondisi produksi kosong. Rekaman audit log tetap dipertahankan.",
    };
  } catch (error: unknown) {
    console.error("Gagal melakukan reset produksi:", error);
    return {
      success: false,
      message: formatActionError(error, "Gagal mereset data produksi. Coba beberapa saat lagi."),
    };
  }
}

export async function resetAllUsersOnboardingAction(rawInput?: unknown) {
  try {
    const user = await requireRole(["ADMIN"]);
    const parsed = ResetAllOnboardingSchema.parse(rawInput ?? {});
    const resetPayload = buildResetOnboardingState({
      welcomeDismissed: !parsed.showWelcomeModal,
    });

    const updated = await db.user.updateMany({
      data: {
        onboardingState: resetPayload as unknown as Prisma.InputJsonValue,
      },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SYSTEM",
      entityId: "onboarding-all-users",
      entityTitle: "Reset panduan PIC semua pengguna",
      afterData: {
        affectedUsers: updated.count,
        showWelcomeModal: parsed.showWelcomeModal,
      },
      notes: `Admin ${user.name} mengatur ulang progres Panduan PIC seluruh pengguna (${updated.count} akun) ke 0/7.`,
    });

    revalidatePath("/guide");
    revalidatePath("/dashboard");
    revalidatePath("/settings");
    return {
      success: true,
      affectedUsers: updated.count,
      onboardingState: resetPayload,
    };
  } catch (error: unknown) {
    console.error("Gagal mereset panduan PIC seluruh pengguna:", error);
    return {
      success: false,
      error: formatActionError(
        error,
        "Gagal mereset panduan PIC semua pengguna. Coba beberapa saat lagi."
      ),
    };
  }
}
