"use server";

import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { requireAuth } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { checkRateLimit } from "@/server/rate-limit";
import { normalizeOnboardingState } from "@/lib/onboarding-guide";
import {
  UpdateUserProfileSchema,
  ChangePasswordSchema,
  UpdateOnboardingStateSchema,
} from "@/server/schemas";
import bcrypt from "bcryptjs";

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  jabatan: true,
  estateName: true,
  bio: true,
  timeZone: true,
  avatarUrl: true,
  isActive: true,
  updatedAt: true,
};

export async function updateCurrentUserProfileAction(rawInput: unknown) {
  try {
    const user = await requireAuth();
    const parsed = UpdateUserProfileSchema.parse(rawInput);

    const existing = await db.user.findUnique({
      where: { id: user.id },
      select: USER_PUBLIC_SELECT,
    });
    if (!existing) {
      return { success: false, error: "Akun pengguna tidak ditemukan. Muat ulang halaman atau hubungi Admin." };
    }

    const updatedName = parsed.fullName || parsed.name || existing.name;
    const updatedJabatan = parsed.jabatan ?? parsed.role ?? existing.jabatan;
    const updatedEstate =
      parsed.selectedLocation !== undefined
        ? parsed.selectedLocation
        : parsed.estateName !== undefined
        ? parsed.estateName
        : existing.estateName;

    let updatedEmail = existing.email;
    if (parsed.email !== undefined) {
      const cleanEmail = parsed.email.trim().toLowerCase();
      if (cleanEmail !== existing.email.toLowerCase()) {
        const dup = await db.user.findFirst({
          where: { email: cleanEmail, NOT: { id: user.id } },
          select: { id: true },
        });
        if (dup) {
          return {
            success: false,
            error: `Alamat email "${cleanEmail}" sudah dipakai pengguna lain. Gunakan alamat email lain.`,
          };
        }
        updatedEmail = cleanEmail;
      }
    }

    const updatedUser = await db.user.update({
      where: { id: user.id },
      data: {
        name: updatedName,
        email: updatedEmail,
        jabatan: updatedJabatan,
        estateName: updatedEstate,
        ...(parsed.bio !== undefined ? { bio: parsed.bio } : {}),
        ...(parsed.timeZone !== undefined ? { timeZone: parsed.timeZone } : {}),
        ...(parsed.avatarUrl !== undefined ? { avatarUrl: parsed.avatarUrl } : {}),
      },
      select: USER_PUBLIC_SELECT,
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USER",
      entityId: user.id,
      entityTitle: updatedUser.name,
      beforeData: {
        name: existing.name,
        email: existing.email,
        jabatan: existing.jabatan,
        estateName: existing.estateName,
        timeZone: existing.timeZone,
      },
      afterData: {
        name: updatedUser.name,
        email: updatedUser.email,
        jabatan: updatedUser.jabatan,
        estateName: updatedUser.estateName,
        timeZone: updatedUser.timeZone,
      },
      notes: `Profil pengguna ${updatedUser.name} diperbarui.`,
    });

    return { success: true, user: updatedUser };
  } catch (err: unknown) {
    console.error("Gagal memperbarui profil pengguna:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui profil pengguna. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function changeCurrentUserPasswordAction(rawInput: unknown) {
  try {
    const user = await requireAuth();
    const rateLimit = await checkRateLimit(`password-change:user:${user.id}`, {
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Terlalu banyak percobaan ubah kata sandi. Silakan coba lagi dalam ${rateLimit.retryAfterSeconds} detik.`,
      };
    }

    const parsed = ChangePasswordSchema.parse(rawInput);

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, passwordHash: true },
    });

    if (!dbUser) {
      return { success: false, error: "Akun pengguna tidak ditemukan. Masuk kembali atau hubungi Admin." };
    }

    const isMatch = await bcrypt.compare(parsed.currentPassword, dbUser.passwordHash);
    if (!isMatch) {
      return {
        success: false,
        error: "Kata sandi saat ini belum cocok. Periksa kembali lalu coba lagi.",
      };
    }

    if (parsed.currentPassword === parsed.newPassword) {
      return {
        success: false,
        error: "Kata sandi baru harus berbeda dari kata sandi saat ini.",
      };
    }

    const newPasswordHash = await bcrypt.hash(parsed.newPassword, 10);

    await db.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        sessionVersion: { increment: 1 },
      },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USER",
      entityId: user.id,
      entityTitle: dbUser.name,
      notes: `Pengguna ${dbUser.name} memperbarui kata sandi akun.`,
    });

    return {
      success: true,
      message:
        "Kata sandi berhasil diperbarui. Demi keamanan, silakan masuk kembali dengan kata sandi baru.",
    };
  } catch (err: unknown) {
    console.error("Gagal mengganti kata sandi:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengganti kata sandi. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateCurrentUserOnboardingAction(rawInput: unknown) {
  try {
    const user = await requireAuth();
    const parsed = UpdateOnboardingStateSchema.parse(rawInput);

    const existing = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, onboardingState: true },
    });

    if (!existing) {
      return { success: false, error: "Akun pengguna tidak ditemukan. Muat ulang halaman atau hubungi Admin." };
    }

    const current = normalizeOnboardingState(existing.onboardingState);
    const mergedManualIds =
      parsed.manualCompletedStepIds !== undefined
        ? Array.from(new Set(parsed.manualCompletedStepIds))
        : current.manualCompletedStepIds;

    const nextState = normalizeOnboardingState({
      ...current,
      ...(parsed.welcomeDismissed !== undefined
        ? { welcomeDismissed: parsed.welcomeDismissed }
        : {}),
      ...(parsed.welcomeDismissedAt !== undefined
        ? { welcomeDismissedAt: parsed.welcomeDismissedAt }
        : {}),
      ...(parsed.dashboardWidgetHidden !== undefined
        ? { dashboardWidgetHidden: parsed.dashboardWidgetHidden }
        : {}),
      ...(parsed.visitedReports !== undefined
        ? { visitedReports: parsed.visitedReports }
        : {}),
      manualCompletedStepIds: mergedManualIds,
      updatedAt: new Date().toISOString(),
    });

    await db.user.update({
      where: { id: user.id },
      data: {
        onboardingState: nextState as unknown as Prisma.InputJsonValue,
      },
    });

    return { success: true, onboardingState: nextState };
  } catch (err: unknown) {
    console.error("Gagal menyimpan progres panduan onboarding:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan progres panduan pengguna. Coba beberapa saat lagi."
      ),
    };
  }
}
