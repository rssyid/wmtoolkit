import { randomBytes } from "crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import bcrypt from "bcryptjs";
import {
  INITIAL_REGIONS,
  INITIAL_COMPANIES,
  INITIAL_LOCATIONS,
  INITIAL_BLOCKS,
  INITIAL_MATERIALS,
  INITIAL_SUPPLIERS,
  INITIAL_USERS,
  INITIAL_APPROVAL_MATRIX,
  INITIAL_PROJECT_CATEGORIES,
  INITIAL_PROJECT_TYPES,
  INITIAL_PROCUREMENT_TYPES,
} from "@/lib/mock-data/master-data";
import { INITIAL_NOTIFICATION_SETTINGS } from "@/lib/mock-data/notifications";
import {
  cleanupAllStorageObjectsTx,
  type StorageCleanupHandle,
} from "@/server/document-attachments";

export type MaintenanceTxClient = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export const CLEAR_DEMO_CONFIRMATION_PHRASE = "HAPUS DATA DEMO";
export const SEED_DEMO_CONFIRMATION_PHRASE = "MUAT DATA DEMO";
export const RESET_PRODUCTION_CONFIRMATION_PHRASE = "PRODUKSI";

/**
 * Menghasilkan kata sandi acak kuat (144-bit entropi) sebagai pengganti kata sandi bawaan statis.
 */
export function generateStrongTemporaryPassword(): string {
  return randomBytes(18).toString("base64url");
}

/**
 * Menentukan kata sandi awal untuk akun pengguna baru tanpa pernah memakai fallback hardcoded.
 * Prioritas: input eksplisit -> variabel lingkungan DEFAULT_USER_PASSWORD -> kata sandi acak kuat.
 */
export function resolveProvisionedUserPassword(
  inputPassword?: string | null,
  envDefaultPassword?: string | null
): { password: string; isGenerated: boolean } {
  const explicit = inputPassword?.trim();
  if (explicit) {
    return { password: explicit, isGenerated: false };
  }
  const fromEnv = envDefaultPassword?.trim();
  if (fromEnv) {
    return { password: fromEnv, isGenerated: false };
  }
  return { password: generateStrongTemporaryPassword(), isGenerated: true };
}

/**
 * Memvalidasi izin pembersihan data demo agar tidak dapat dijalankan tidak sengaja
 * di produksi maupun tanpa frasa konfirmasi eksplisit.
 */
export function evaluateClearDemoDataGuard(params: {
  nodeEnv?: string;
  allowProdDemoReset?: string;
  confirmationPhrase?: string;
}): { allowed: true } | { allowed: false; message: string } {
  if (params.nodeEnv === "production" && params.allowProdDemoReset !== "true") {
    return {
      allowed: false,
      message:
        "Pembersihan data demo dinonaktifkan di lingkungan produksi demi menjaga data operasional. Hubungi Admin infrastruktur jika izin sementara (ALLOW_PROD_DEMO_RESET) memang diperlukan.",
    };
  }

  if (params.confirmationPhrase !== CLEAR_DEMO_CONFIRMATION_PHRASE) {
    return {
      allowed: false,
      message: `Konfirmasi belum cocok. Ketik frasa "${CLEAR_DEMO_CONFIRMATION_PHRASE}" secara tepat untuk melanjutkan.`,
    };
  }

  return { allowed: true };
}

/**
 * Memvalidasi izin pemuatan ulang data demo agar tidak menimpa data operasional di produksi
 * maupun dijalankan tanpa frasa konfirmasi eksplisit.
 */
export function evaluateSeedDemoProjectsGuard(params: {
  nodeEnv?: string;
  allowProdDemoReset?: string;
  confirmationPhrase?: string;
}): { allowed: true } | { allowed: false; message: string } {
  if (params.nodeEnv === "production" && params.allowProdDemoReset !== "true") {
    return {
      allowed: false,
      message:
        "Pemuatan data demo dinonaktifkan di lingkungan produksi demi menjaga data operasional. Hubungi Admin infrastruktur jika izin sementara (ALLOW_PROD_DEMO_RESET) memang diperlukan.",
    };
  }

  if (params.confirmationPhrase !== SEED_DEMO_CONFIRMATION_PHRASE) {
    return {
      allowed: false,
      message: `Konfirmasi belum cocok. Ketik frasa "${SEED_DEMO_CONFIRMATION_PHRASE}" secara tepat untuk melanjutkan.`,
    };
  }

  return { allowed: true };
}

/**
 * Memvalidasi izin reset basis data transaksi ke kondisi produksi bersih agar terlindungi
 * dari eksekusi tidak sengaja di lingkungan produksi.
 */
export function evaluateResetToEmptyProductionGuard(params: {
  nodeEnv?: string;
  allowProdDemoReset?: string;
  confirmationText?: string;
}): { allowed: true } | { allowed: false; message: string } {
  if (params.nodeEnv === "production" && params.allowProdDemoReset !== "true") {
    return {
      allowed: false,
      message:
        "Reset basis data transaksi dinonaktifkan di lingkungan produksi demi menjaga data operasional. Hubungi Admin infrastruktur jika izin sementara (ALLOW_PROD_DEMO_RESET) memang diperlukan.",
    };
  }

  if (params.confirmationText !== RESET_PRODUCTION_CONFIRMATION_PHRASE) {
    return {
      allowed: false,
      message: `Konfirmasi belum cocok. Ketik kata kunci "${RESET_PRODUCTION_CONFIRMATION_PHRASE}" secara tepat untuk melanjutkan.`,
    };
  }

  return { allowed: true };
}

/**
 * Menyinkronkan seluruh Master Data standar, akun pengguna operasional, aturan matriks approval,
 * dan preferensi notifikasi ke basis data PostgreSQL secara idempoten.
 */
export async function syncStandardMasterData(
  client: PrismaClient,
  fallbackUserId?: string
): Promise<void> {
  const envDefaultPwd = process.env.DEFAULT_USER_PASSWORD?.trim();
  const sharedEnvPasswordHash = envDefaultPwd ? bcrypt.hashSync(envDefaultPwd, 10) : null;

  for (const r of INITIAL_REGIONS) {
    const existing = await client.region.findFirst({
      where: { OR: [{ code: r.code }, { id: r.id }] },
    });
    if (existing) {
      await client.region.update({
        where: { id: existing.id },
        data: { code: r.code, name: r.name, description: r.description, status: r.status },
      });
    } else {
      await client.region.create({
        data: { id: r.id, code: r.code, name: r.name, description: r.description, status: r.status },
      });
    }
  }

  for (const c of INITIAL_COMPANIES) {
    const existing = await client.company.findFirst({
      where: { OR: [{ code: c.code }, { id: c.id }] },
    });
    if (existing) {
      await client.company.update({
        where: { id: existing.id },
        data: { code: c.code, name: c.name, npwp: c.npwp ?? null, status: c.status },
      });
    } else {
      await client.company.create({
        data: { id: c.id, code: c.code, name: c.name, npwp: c.npwp ?? null, status: c.status },
      });
    }
  }

  for (const loc of INITIAL_LOCATIONS) {
    const existing = await client.estateLocation.findFirst({
      where: { OR: [{ code: loc.code }, { id: loc.id }] },
    });
    if (existing) {
      await client.estateLocation.update({
        where: { id: existing.id },
        data: {
          code: loc.code,
          name: loc.name,
          regionId: loc.regionId,
          companyId: loc.companyId,
          district: loc.district,
          hectares: loc.hectares,
          status: loc.status,
        },
      });
    } else {
      await client.estateLocation.create({
        data: {
          id: loc.id,
          code: loc.code,
          name: loc.name,
          regionId: loc.regionId,
          companyId: loc.companyId,
          district: loc.district,
          hectares: loc.hectares,
          status: loc.status,
        },
      });
    }
  }

  for (const b of INITIAL_BLOCKS) {
    const existing = await client.estateBlock.findUnique({ where: { id: b.id } });
    if (existing) {
      await client.estateBlock.update({
        where: { id: b.id },
        data: {
          estateId: b.estateId,
          code: b.code,
          name: b.name,
          afdeling: b.afdeling,
          cropType: b.cropType,
          plantingYear: b.plantingYear,
          hectares: b.hectares,
          status: b.status,
        },
      });
    } else {
      await client.estateBlock.create({
        data: {
          id: b.id,
          estateId: b.estateId,
          code: b.code,
          name: b.name,
          afdeling: b.afdeling,
          cropType: b.cropType,
          plantingYear: b.plantingYear,
          hectares: b.hectares,
          status: b.status,
        },
      });
    }
  }

  for (const m of INITIAL_MATERIALS) {
    const existing = await client.materialCatalogItem.findFirst({
      where: { OR: [{ sapCode: m.sapCode }, { id: m.id }] },
    });
    if (existing) {
      await client.materialCatalogItem.update({
        where: { id: existing.id },
        data: {
          name: m.name,
          category: m.category,
          unit: m.unit,
          standardPrice: m.standardPrice,
          status: m.status,
        },
      });
    } else {
      await client.materialCatalogItem.create({
        data: {
          id: m.id,
          sapCode: m.sapCode,
          name: m.name,
          category: m.category,
          unit: m.unit,
          standardPrice: m.standardPrice,
          status: m.status,
        },
      });
    }
  }

  for (const s of INITIAL_SUPPLIERS) {
    const existing = await client.supplier.findFirst({
      where: { OR: [{ code: s.code }, { id: s.id }] },
    });
    if (existing) {
      await client.supplier.update({
        where: { id: existing.id },
        data: {
          name: s.name,
          category: s.category,
          contactPerson: s.contactPerson,
          phone: s.phone,
          npwp: s.npwp,
          rating: s.rating,
          status: s.status,
        },
      });
    } else {
      await client.supplier.create({
        data: {
          id: s.id,
          code: s.code,
          name: s.name,
          category: s.category,
          contactPerson: s.contactPerson,
          phone: s.phone,
          npwp: s.npwp,
          rating: s.rating,
          status: s.status,
        },
      });
    }
  }

  const defaultCompanyIds = INITIAL_COMPANIES.map((c) => c.id);
  const userActualIdMap = new Map<string, string>();
  for (const u of INITIAL_USERS) {
    const existing = await client.user.findFirst({
      where: { OR: [{ email: u.email }, { id: u.id }] },
    });
    if (existing) {
      await client.user.update({
        where: { id: existing.id },
        data: {
          email: u.email,
          name: u.name,
          role: u.systemRole as never,
          jabatan: u.jabatan,
          estateName: u.estateName,
          isActive: u.status === "Active",
        },
      });
      userActualIdMap.set(u.id, existing.id);
    } else {
      const passwordHashForUser =
        sharedEnvPasswordHash ?? bcrypt.hashSync(generateStrongTemporaryPassword(), 10);
      const created = await client.user.create({
        data: {
          id: u.id,
          email: u.email,
          passwordHash: passwordHashForUser,
          name: u.name,
          role: u.systemRole as never,
          jabatan: u.jabatan,
          estateName: u.estateName,
          assignedCompanyIds:
            u.systemRole !== "ADMIN" ? (defaultCompanyIds as never) : undefined,
          isActive: u.status === "Active",
        },
      });
      userActualIdMap.set(u.id, created.id);
    }
  }

  for (const rule of INITIAL_APPROVAL_MATRIX) {
    await client.approvalMatrixRule.upsert({
      where: { id: rule.id },
      update: {
        tierName: rule.tierName,
        minValue: rule.minValue,
        maxValue: rule.maxValue,
        levels: rule.levels as never,
        active: rule.active,
      },
      create: {
        id: rule.id,
        tierName: rule.tierName,
        minValue: rule.minValue,
        maxValue: rule.maxValue,
        levels: rule.levels as never,
        active: rule.active,
      },
    });
  }

  for (const cat of INITIAL_PROJECT_CATEGORIES) {
    await client.projectCategoryItem.upsert({
      where: { code: cat.code },
      update: { name: cat.name, description: cat.description, status: cat.status },
      create: { id: cat.id, code: cat.code, name: cat.name, description: cat.description, status: cat.status },
    });
  }

  for (const pt of INITIAL_PROJECT_TYPES) {
    await client.projectTypeItem.upsert({
      where: { code: pt.code },
      update: { name: pt.name, description: pt.description, status: pt.status },
      create: { id: pt.id, code: pt.code, name: pt.name, description: pt.description, status: pt.status },
    });
  }

  for (const proc of INITIAL_PROCUREMENT_TYPES) {
    await client.procurementTypeItem.upsert({
      where: { code: proc.code },
      update: { name: proc.name, description: proc.description, status: proc.status },
      create: { id: proc.id, code: proc.code, name: proc.name, description: proc.description, status: proc.status },
    });
  }

  const resolvedDefaultUserId =
    userActualIdMap.get("usr-1") ||
    fallbackUserId ||
    userActualIdMap.values().next().value;

  if (resolvedDefaultUserId) {
    for (const setting of INITIAL_NOTIFICATION_SETTINGS) {
      const targetUserId =
        (setting.userId ? userActualIdMap.get(setting.userId) : undefined) || resolvedDefaultUserId;
      await client.notificationSetting.upsert({
        where: {
          userId_notificationType: {
            userId: targetUserId,
            notificationType: setting.notificationType,
          },
        },
        update: { isEnabled: setting.isEnabled },
        create: {
          id: setting.id,
          userId: targetUserId,
          notificationType: setting.notificationType,
          isEnabled: setting.isEnabled,
        },
      });
    }
  }
}

/**
 * Menghapus seluruh data transaksi proyek, notifikasi, serta indeks StorageObject secara aman
 * berurutan sesuai relasi FK sambil mempertahankan Master Data, akun pengguna, dan audit log.
 * Panggil `deletePhysicalFiles()` dari nilai kembalian setelah transaksi commit.
 */
export async function deleteAllTransactionTablesTx(
  tx: MaintenanceTxClient
): Promise<StorageCleanupHandle> {
  await tx.progressLog.deleteMany();
  await tx.goodsHandover.deleteMany();
  await tx.goodsReceipt.deleteMany();
  await tx.poItem.deleteMany();
  await tx.purchaseOrder.deleteMany();
  await tx.vendorEvaluation.deleteMany();
  await tx.purchaseRequisition.deleteMany();
  await tx.technicalEvaluation.deleteMany();
  await tx.serviceHandover.deleteMany();
  await tx.spk.deleteMany();
  await tx.uspk.deleteMany();
  await tx.afceApprovalRecord.deleteMany();
  await tx.afceApprovalLevel.deleteMany();
  await tx.afce.deleteMany();
  await tx.scheduleRevision.deleteMany();
  await tx.boqItem.deleteMany();
  if (typeof tx.workItemWeeklyEntry?.deleteMany === "function") {
    await tx.workItemWeeklyEntry.deleteMany();
  }
  await tx.workItem.deleteMany();
  await tx.projectAttachment.deleteMany();
  await tx.projectComment.deleteMany();
  await tx.project.deleteMany();
  await tx.notification.deleteMany();
  return cleanupAllStorageObjectsTx(tx);
}
