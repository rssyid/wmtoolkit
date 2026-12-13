import { extractStorageFileId, isGoogleDriveUrl, isR2FileId } from "@/lib/storage-utils";
import {
  MAX_UPLOAD_BYTES,
  extractFileExtension,
  validateUploadMagicBytes,
} from "@/lib/upload-validation";
import { isSafeHttpOrInternalUrl } from "@/server/schemas";
import { canViewProject, isProjectOwner } from "@/lib/access-control";
import type { SessionUser } from "@/server/auth-guard";
import { UserFacingError } from "@/server/errors";
import { checkRateLimit } from "@/server/rate-limit";
import { deleteFileFromStorage } from "@/server/storage";
import {
  decodeR2FileId,
  deleteFileFromR2,
  headR2Object,
  isR2Configured,
  readR2ObjectHeadBytes,
} from "@/server/cloudflare-r2";

type DbClient = typeof import("@/server/db").db;
type TxClient = Parameters<Parameters<DbClient["$transaction"]>[0]>[0];
type PrismaQueryClient = DbClient | TxClient;

export type StorageObjectStatus = "PENDING" | "VERIFIED";

async function getDb(): Promise<DbClient> {
  const { db } = await import("@/server/db");
  return db;
}

export interface StorageObjectRecord {
  fileId: string;
  provider: string;
  objectKey: string | null;
  projectId: string | null;
  uploadedById: string | null;
  fileName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  status: string;
  verifiedAt: Date | null;
}

/**
 * Memeriksa apakah sebuah nilai URL atau ID berkas merujuk secara eksak ke `targetFileId`.
 */
export function matchesExactStorageFileId(
  value: string | null | undefined,
  targetFileId: string
): boolean {
  if (!value || !targetFileId) return false;
  const cleanTarget = extractStorageFileId(targetFileId);
  if (!cleanTarget) return false;
  return extractStorageFileId(value) === cleanTarget;
}

/**
 * Membentuk daftar kondisi Prisma berbasis kecocokan eksak atau batas delimiter (`/`, `?`, `&`)
 * sehingga tidak pernah memakai `contains` yang rentan terhadap substring IDOR.
 */
export function buildExactStorageUrlFilters(
  fieldName: string,
  cleanId: string
): Array<Record<string, unknown>> {
  const filters: Array<Record<string, unknown>> = [
    { [fieldName]: cleanId },
    { [fieldName]: `/api/files/${cleanId}` },
    { [fieldName]: { startsWith: `/api/files/${cleanId}/` } },
    { [fieldName]: { startsWith: `/api/files/${cleanId}?` } },
  ];

  if (!isR2FileId(cleanId)) {
    filters.push(
      { [fieldName]: `https://drive.google.com/file/d/${cleanId}` },
      { [fieldName]: { startsWith: `https://drive.google.com/file/d/${cleanId}/` } },
      { [fieldName]: { startsWith: `https://drive.google.com/file/d/${cleanId}?` } },
      { [fieldName]: `https://drive.google.com/open?id=${cleanId}` },
      { [fieldName]: { startsWith: `https://drive.google.com/open?id=${cleanId}&` } },
      { [fieldName]: `https://drive.google.com/uc?id=${cleanId}` },
      { [fieldName]: { startsWith: `https://drive.google.com/uc?id=${cleanId}&` } },
      { [fieldName]: `https://drive.google.com/uc?export=download&id=${cleanId}` },
      {
        [fieldName]: {
          startsWith: `https://drive.google.com/uc?export=download&id=${cleanId}&`,
        },
      },
      { [fieldName]: `https://drive.google.com/uc?export=view&id=${cleanId}` },
      {
        [fieldName]: {
          startsWith: `https://drive.google.com/uc?export=view&id=${cleanId}&`,
        },
      },
      { [fieldName]: `https://drive.google.com/drive/folders/${cleanId}` },
      { [fieldName]: { startsWith: `https://drive.google.com/drive/folders/${cleanId}/` } },
      { [fieldName]: { startsWith: `https://drive.google.com/drive/folders/${cleanId}?` } }
    );
  }

  return filters;
}

export type StorageObjectAccessPolicyResult =
  | { mode: "check_projects"; projectIds: string[]; fileName?: string }
  | {
      mode: "direct";
      allowed: boolean;
      fileName?: string;
      reason?: "PENDING_VERIFICATION" | "RATE_LIMITED";
    }
  | { mode: "fallback_legacy" };

/**
 * Menentukan kebijakan otorisasi berdasarkan registri `StorageObject` sebagai sumber otoritas utama.
 * Berkas R2 berstatus `PENDING` selalu diblokir sampai lolos verifikasi magic bytes.
 * Berkas tanpa `projectId` (`projectId === null`) hanya boleh diakses oleh `ADMIN`.
 */
export function evaluateStorageObjectAccessPolicy(params: {
  user: Pick<SessionUser, "id" | "role">;
  storageObject:
    | (Pick<StorageObjectRecord, "projectId" | "uploadedById" | "fileName"> & {
        status?: string | null;
        provider?: string | null;
      })
    | null;
}): StorageObjectAccessPolicyResult {
  const { user, storageObject } = params;
  if (!storageObject) {
    return { mode: "fallback_legacy" };
  }

  if (storageObject.status === "PENDING") {
    return {
      mode: "direct",
      allowed: false,
      fileName: undefined,
      reason: "PENDING_VERIFICATION",
    };
  }

  if (storageObject.projectId) {
    if (user.role === "ADMIN") {
      return { mode: "direct", allowed: true, fileName: storageObject.fileName };
    }
    return {
      mode: "check_projects",
      projectIds: [storageObject.projectId],
      fileName: storageObject.fileName,
    };
  }

  // Non-Admin tidak pernah boleh membuat atau mengakses objek tanpa proyek (mis. orphan pasca hard delete).
  const allowed = user.role === "ADMIN";
  return {
    mode: "direct",
    allowed,
    fileName: allowed ? storageObject.fileName : undefined,
  };
}

/**
 * Memvalidasi apakah sebuah lampiran boleh ditautkan ke `targetProjectId` tanpa melanggar kepemilikan proyek/PT.
 */
export function evaluateAttachmentOwnershipPolicy(params: {
  targetProjectId: string;
  user: Pick<SessionUser, "id" | "role">;
  source: "UPLOAD" | "GOOGLE_DRIVE_LINK";
  fileUrl: string;
  googleDriveFileId?: string | null;
  storageObject: Pick<StorageObjectRecord, "projectId" | "uploadedById"> | null;
  legacyProjectIds: string[];
}): { ok: true; resolvedFileId: string | null } | { ok: false; error: string } {
  const trimmedUrl = params.fileUrl.trim();
  const urlFileId = extractStorageFileId(trimmedUrl);
  const rawExplicitId = params.googleDriveFileId?.trim() || "";
  const explicitFileId = rawExplicitId ? extractStorageFileId(rawExplicitId) : null;

  if (rawExplicitId && !explicitFileId) {
    return {
      ok: false,
      error: "ID berkas penyimpanan tidak valid. Unggah ulang berkas melalui proyek aktif.",
    };
  }

  if (urlFileId && explicitFileId && urlFileId !== explicitFileId) {
    return {
      ok: false,
      error: "ID berkas tidak cocok dengan URL berkas yang dikirim. Unggah ulang berkas melalui proyek aktif.",
    };
  }

  const resolvedFileId = explicitFileId || urlFileId;
  const isInternalStorage =
    params.source === "UPLOAD" ||
    trimmedUrl.startsWith("/api/files/") ||
    isR2FileId(resolvedFileId);

  if (isInternalStorage && !resolvedFileId) {
    return {
      ok: false,
      error: "Berkas unggahan tidak memiliki ID penyimpanan yang valid. Unggah ulang berkas melalui formulir proyek.",
    };
  }

  if (resolvedFileId) {
    if (params.storageObject) {
      if (
        params.storageObject.projectId &&
        params.storageObject.projectId !== params.targetProjectId
      ) {
        return {
          ok: false,
          error:
            "Berkas ini terdaftar pada proyek lain sehingga tidak dapat ditautkan ke proyek ini. Unggah berkas langsung pada proyek aktif.",
        };
      }
      if (
        !params.storageObject.projectId &&
        params.user.role !== "ADMIN"
      ) {
        return {
          ok: false,
          error:
            "Berkas tanpa proyek hanya dapat ditautkan oleh Admin. Unggah berkas baru melalui proyek aktif.",
        };
      }
    }

    const usedByOtherProject = params.legacyProjectIds.some(
      (pid) => pid !== params.targetProjectId
    );
    if (usedByOtherProject) {
      return {
        ok: false,
        error:
          "Berkas ini sudah terdaftar pada proyek lain sehingga tidak dapat ditautkan ke proyek ini.",
      };
    }

    if (
      isInternalStorage &&
      !params.storageObject &&
      !params.legacyProjectIds.includes(params.targetProjectId)
    ) {
      return {
        ok: false,
        error:
          "Berkas penyimpanan belum terdaftar pada proyek ini. Unggah berkas melalui tombol unggah proyek sebelum menautkannya.",
      };
    }
  }

  return { ok: true, resolvedFileId };
}

/**
 * Menentukan apakah penghapusan lampiran proyek boleh menghapus objek fisik di R2 atau Google Drive.
 */
export function evaluatePhysicalDeletionPolicy(params: {
  targetProjectId: string;
  user: Pick<SessionUser, "id" | "role">;
  source: string;
  fileUrl: string;
  googleDriveFileId?: string | null;
  storageObject: Pick<StorageObjectRecord, "projectId" | "uploadedById"> | null;
  legacyProjectIdsBefore: string[];
}): { eligible: boolean; cleanId: string | null; hasRegistryRecord: boolean } {
  if (params.source !== "UPLOAD") {
    return { eligible: false, cleanId: null, hasRegistryRecord: false };
  }

  const cleanId =
    extractStorageFileId(params.googleDriveFileId) || extractStorageFileId(params.fileUrl);
  if (!cleanId) {
    return { eligible: false, cleanId: null, hasRegistryRecord: false };
  }

  const urlFileId = extractStorageFileId(params.fileUrl);
  if (urlFileId && urlFileId !== cleanId) {
    return {
      eligible: false,
      cleanId,
      hasRegistryRecord: Boolean(params.storageObject),
    };
  }

  if (params.storageObject) {
    const ownedByThisProject =
      params.storageObject.projectId === params.targetProjectId ||
      (params.storageObject.projectId === null && params.user.role === "ADMIN");

    return {
      eligible: ownedByThisProject,
      cleanId,
      hasRegistryRecord: true,
    };
  }

  const urlMatchesCleanId = matchesExactStorageFileId(params.fileUrl, cleanId);
  const ownedOnlyByThisProject =
    params.legacyProjectIdsBefore.length > 0 &&
    params.legacyProjectIdsBefore.every((pid) => pid === params.targetProjectId);

  return {
    eligible: urlMatchesCleanId && ownedOnlyByThisProject,
    cleanId,
    hasRegistryRecord: false,
  };
}

/**
 * Memvalidasi kepemilikan nilai `attachmentValue` (termasuk ID mentah maupun URL internal/eksternal)
 * sebelum disinkronkan atau disimpan pada transaksi dokumen proyek.
 */
export function evaluateSyncDocumentAttachmentPolicy(params: {
  targetProjectId: string;
  attachmentValue: string;
  uploadedById?: string | null;
  uploadedByRole?: string | null;
  storageObject: Pick<StorageObjectRecord, "projectId" | "uploadedById"> | null;
  legacyProjectIds: string[];
}): {
  ok: true;
  driveId: string | null;
  shouldBindUnassigned: boolean;
} | {
  ok: false;
  error: string;
} {
  const raw = params.attachmentValue.trim();
  if (!raw) {
    return { ok: true, driveId: null, shouldBindUnassigned: false };
  }

  const driveId = extractStorageFileId(raw);
  const isInternalStorage =
    raw.startsWith("/api/files/") || isR2FileId(raw) || isR2FileId(driveId);

  if (isInternalStorage && !driveId) {
    return {
      ok: false,
      error: "Tautan berkas penyimpanan tidak valid. Unggah ulang berkas melalui formulir proyek.",
    };
  }

  if (!driveId) {
    return { ok: true, driveId: null, shouldBindUnassigned: false };
  }

  let shouldBindUnassigned = false;

  if (params.storageObject) {
    if (
      params.storageObject.projectId &&
      params.storageObject.projectId !== params.targetProjectId
    ) {
      return {
        ok: false,
        error:
          "Berkas yang dilampirkan terdaftar pada proyek lain sehingga tidak dapat digunakan pada proyek ini.",
      };
    }

    if (!params.storageObject.projectId) {
      if (params.uploadedByRole && params.uploadedByRole !== "ADMIN") {
        return {
          ok: false,
          error:
            "Berkas tanpa proyek tidak dapat ditautkan ulang oleh pengguna non-Admin. Unggah berkas baru melalui proyek aktif.",
        };
      }
      const isUploader =
        Boolean(params.uploadedById) &&
        params.storageObject.uploadedById === params.uploadedById;
      if (!isUploader) {
        return {
          ok: false,
          error:
            "Anda tidak memiliki kepemilikan atas berkas ini. Unggah berkas baru melalui proyek aktif.",
        };
      }
      shouldBindUnassigned = true;
    }
  }

  if (params.legacyProjectIds.some((pid) => pid !== params.targetProjectId)) {
    return {
      ok: false,
      error:
        "Berkas yang dilampirkan sudah terdaftar pada proyek lain sehingga tidak dapat digunakan pada proyek ini.",
    };
  }

  if (
    isInternalStorage &&
    !params.storageObject &&
    !params.legacyProjectIds.includes(params.targetProjectId)
  ) {
    return {
      ok: false,
      error:
        "Berkas penyimpanan belum terdaftar pada proyek ini. Unggah berkas melalui tombol unggah proyek sebelum menyimpannya.",
    };
  }

  return { ok: true, driveId, shouldBindUnassigned };
}

function extractFileNameFromAttachment(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("/api/files/")) {
    try {
      const url = new URL(trimmed, "http://localhost");
      const qName = url.searchParams.get("filename") || url.searchParams.get("name");
      if (qName) return qName;
    } catch {
      // Abaikan jika URL internal tidak memiliki parameter nama
    }
    return fallback;
  }
  if (trimmed.startsWith("https://")) {
    try {
      const url = new URL(trimmed);
      const qName = url.searchParams.get("filename") || url.searchParams.get("name");
      if (qName) return qName;
    } catch {
      // Abaikan jika URL tidak memiliki parameter nama
    }
    return fallback;
  }
  return trimmed;
}

/**
 * Mencatat objek penyimpanan cloud baru ke tabel `StorageObject` saat unggah atau presign dibuat.
 */
export async function registerStorageObject(params: {
  fileId: string;
  provider: string;
  objectKey?: string | null;
  projectId?: string | null;
  uploadedById?: string | null;
  fileName: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  status?: StorageObjectStatus;
  verifiedAt?: Date | null;
}): Promise<void> {
  const db = await getDb();
  const effectiveStatus: StorageObjectStatus = params.status ?? "VERIFIED";
  const effectiveVerifiedAt =
    effectiveStatus === "VERIFIED" ? (params.verifiedAt ?? new Date()) : null;

  await db.storageObject.upsert({
    where: { fileId: params.fileId },
    create: {
      fileId: params.fileId,
      provider: params.provider,
      objectKey: params.objectKey ?? null,
      projectId: params.projectId ?? null,
      uploadedById: params.uploadedById ?? null,
      fileName: params.fileName,
      mimeType: params.mimeType ?? null,
      sizeBytes: typeof params.sizeBytes === "number" ? params.sizeBytes : null,
      status: effectiveStatus,
      verifiedAt: effectiveVerifiedAt,
    },
    update: {
      fileName: params.fileName,
      mimeType: params.mimeType ?? null,
      sizeBytes: typeof params.sizeBytes === "number" ? params.sizeBytes : null,
      ...(params.status
        ? { status: effectiveStatus, verifiedAt: effectiveVerifiedAt }
        : {}),
    },
  });
}

/**
 * Mengikat `StorageObject` tanpa `projectId` (mis. unggahan khusus Admin) ke proyek saat ditautkan.
 */
export async function bindUnassignedStorageObjectToProject(
  fileId: string,
  projectId: string
): Promise<void> {
  const db = await getDb();
  await db.storageObject.updateMany({
    where: { fileId, projectId: null },
    data: { projectId },
  });
}

/**
 * Memverifikasi magic bytes objek R2 baru menggunakan 512 byte pertama sebelum penautan diterima.
 * Jika isi berkas tidak sesuai ekstensi (spoofing) atau kosong, objek di R2 dan catatan StorageObject dihapus.
 * Aman dilewati bila R2 belum terkonfigurasi (mis. environment pengujian/pengembangan lokal).
 */
export async function verifyR2UploadMagicBytesWithDeps(
  params: {
    fileId: string;
    fileNames: Array<string | null | undefined>;
    provider?: string | null;
  },
  deps: {
    isR2Configured: () => boolean;
    headR2Object?: (
      fileId: string
    ) => Promise<{ size?: number; contentLength?: number } | null>;
    readHeadBytes: (fileId: string, maxBytes?: number) => Promise<Buffer | Uint8Array | null>;
    deleteR2Object: (fileId: string) => Promise<void>;
    deleteStorageRecord: (fileId: string) => Promise<void>;
  }
): Promise<{ ok: true; skipped: boolean } | { ok: false; error: string }> {
  if (!isR2FileId(params.fileId)) {
    return { ok: true, skipped: true };
  }
  if (params.provider && params.provider !== "r2") {
    return { ok: true, skipped: true };
  }
  if (!deps.isR2Configured()) {
    return { ok: true, skipped: true };
  }

  if (deps.headR2Object) {
    let headInfo: { size?: number; contentLength?: number } | null;
    try {
      headInfo = await deps.headR2Object(params.fileId);
    } catch (err: unknown) {
      console.warn(
        `Gagal memeriksa metadata R2 sebelum validasi magic bytes [${params.fileId}]:`,
        err
      );
      return {
        ok: false,
        error:
          "Gagal memverifikasi ukuran berkas di penyimpanan. Coba unggah ulang beberapa saat lagi.",
      };
    }

    if (headInfo === null) {
      await Promise.allSettled([deps.deleteStorageRecord(params.fileId)]);
      return {
        ok: false,
        error: "Berkas belum selesai diunggah ke penyimpanan. Unggah ulang berkas lalu coba lagi.",
      };
    }

    const actualSize =
      typeof headInfo.contentLength === "number"
        ? headInfo.contentLength
        : typeof headInfo.size === "number"
          ? headInfo.size
          : undefined;

    if (typeof actualSize === "number" && actualSize <= 0) {
      await Promise.allSettled([
        deps.deleteR2Object(params.fileId),
        deps.deleteStorageRecord(params.fileId),
      ]);
      return {
        ok: false,
        error: "Berkas kosong tidak dapat diunggah. Unggah ulang berkas dengan konten yang valid.",
      };
    }

    if (typeof actualSize === "number" && actualSize > MAX_UPLOAD_BYTES) {
      await Promise.allSettled([
        deps.deleteR2Object(params.fileId),
        deps.deleteStorageRecord(params.fileId),
      ]);
      return {
        ok: false,
        error:
          "Ukuran berkas di penyimpanan melebihi batas maksimum 15 MB. Berkas dibatalkan dan dihapus demi keamanan.",
      };
    }
  }

  const candidateNames: string[] = [];
  const seenExts = new Set<string>();
  const addCandidate = (rawName: string | null | undefined) => {
    const trimmed = rawName?.trim();
    if (!trimmed) return;
    const ext = extractFileExtension(trimmed);
    if (!ext || seenExts.has(ext)) return;
    seenExts.add(ext);
    candidateNames.push(trimmed);
  };

  for (const name of params.fileNames) {
    addCandidate(name);
  }
  const decodedKey = decodeR2FileId(params.fileId);
  if (decodedKey) {
    const keyTail = decodedKey.split("/").pop();
    addCandidate(keyTail);
  }

  let headBytes: Buffer | Uint8Array | null;
  try {
    headBytes = await deps.readHeadBytes(params.fileId, 512);
  } catch (err: unknown) {
    console.warn(`Gagal membaca header R2 untuk validasi magic bytes [${params.fileId}]:`, err);
    return {
      ok: false,
      error: "Gagal memverifikasi isi berkas di penyimpanan. Coba unggah ulang beberapa saat lagi.",
    };
  }

  if (headBytes === null) {
    await Promise.allSettled([deps.deleteStorageRecord(params.fileId)]);
    return {
      ok: false,
      error: "Berkas belum selesai diunggah ke penyimpanan. Unggah ulang berkas lalu coba lagi.",
    };
  }

  const namesToValidate = candidateNames.length > 0 ? candidateNames : ["dokumen.bin"];
  for (const candidateName of namesToValidate) {
    const magicCheck = validateUploadMagicBytes(candidateName, headBytes);
    if (!magicCheck.valid) {
      await Promise.allSettled([
        deps.deleteR2Object(params.fileId),
        deps.deleteStorageRecord(params.fileId),
      ]);
      return {
        ok: false,
        error: `${magicCheck.error} Berkas dibatalkan dan dihapus demi keamanan. Unggah berkas asli dengan format yang sesuai.`,
      };
    }
  }

  return { ok: true, skipped: false };
}

export async function verifyR2UploadedFileMagicBytes(params: {
  fileId: string;
  fileNames: Array<string | null | undefined>;
  provider?: string | null;
  skipDbDeleteOnFailure?: boolean;
}): Promise<void> {
  const result = await verifyR2UploadMagicBytesWithDeps(params, {
    isR2Configured,
    headR2Object,
    readHeadBytes: readR2ObjectHeadBytes,
    deleteR2Object: deleteFileFromR2,
    deleteStorageRecord: async (fileId: string) => {
      // Hindari membuka koneksi pool global baru saat dipanggil dari dalam $transaction aktif.
      if (params.skipDbDeleteOnFailure) return;
      const db = await getDb();
      await db.storageObject.deleteMany({ where: { fileId } });
    },
  });

  if (!result.ok) {
    throw new UserFacingError(result.error);
  }
}

/**
 * Menyinkronkan lampiran dokumen transaksi ke tabel ProjectAttachment agar terkumpul di Repositori Dokumen proyek.
 */
export async function syncDocumentAttachmentTx(
  tx: TxClient,
  params: {
    projectId: string;
    attachmentValue?: string | null;
    category: string;
    docNumber?: string;
    fileNameFallback?: string;
    uploadedById?: string;
    uploadedByRole?: string;
    uploadedBy: string;
  }
): Promise<void> {
  const raw = params.attachmentValue?.trim();
  if (!raw) return;

  const driveId = extractStorageFileId(raw);
  let storageObject: Pick<
    StorageObjectRecord,
    "projectId" | "uploadedById" | "fileName" | "provider" | "status"
  > | null = null;
  let legacyProjectIds: string[] = [];

  if (driveId) {
    // Cek registri StorageObject lebih dulu pada koneksi tx; hanya lakukan fallback legacy bila belum terdaftar.
    storageObject = await tx.storageObject.findUnique({
      where: { fileId: driveId },
      select: {
        projectId: true,
        uploadedById: true,
        fileName: true,
        provider: true,
        status: true,
      },
    });
    if (!storageObject) {
      const legacy = await findLegacyStorageFileReferences(driveId, tx);
      legacyProjectIds = legacy.projectIds;
    }
  }

  let resolvedUploaderRole = params.uploadedByRole;
  if (storageObject && !storageObject.projectId && !resolvedUploaderRole && params.uploadedById) {
    const uploader = await tx.user.findUnique({
      where: { id: params.uploadedById },
      select: { role: true },
    });
    resolvedUploaderRole = uploader?.role;
  }

  const policy = evaluateSyncDocumentAttachmentPolicy({
    targetProjectId: params.projectId,
    attachmentValue: raw,
    uploadedById: params.uploadedById,
    uploadedByRole: resolvedUploaderRole,
    storageObject,
    legacyProjectIds,
  });

  if (!policy.ok) {
    throw new UserFacingError(policy.error);
  }

  const existing = await tx.projectAttachment.findFirst({
    where: {
      projectId: params.projectId,
      OR: [
        { fileUrl: raw },
        ...(policy.driveId ? [{ googleDriveFileId: policy.driveId }] : []),
      ],
    },
    select: { id: true },
  });

  const needsR2MagicVerification =
    Boolean(policy.driveId && isR2FileId(policy.driveId)) &&
    (storageObject?.status === "PENDING" || (!existing && storageObject?.status !== "VERIFIED"));

  if (needsR2MagicVerification && policy.driveId) {
    await verifyR2UploadedFileMagicBytes({
      fileId: policy.driveId,
      provider: storageObject?.provider,
      fileNames: [storageObject?.fileName, extractFileNameFromAttachment(raw, "")],
      skipDbDeleteOnFailure: true,
    });
  }

  if (policy.driveId && storageObject) {
    const needsVerifyUpdate = storageObject.status !== "VERIFIED";
    if (needsVerifyUpdate || policy.shouldBindUnassigned) {
      await tx.storageObject.updateMany({
        where: {
          fileId: policy.driveId,
          ...(policy.shouldBindUnassigned && !needsVerifyUpdate ? { projectId: null } : {}),
        },
        data: {
          ...(needsVerifyUpdate ? { status: "VERIFIED", verifiedAt: new Date() } : {}),
          ...(policy.shouldBindUnassigned ? { projectId: params.projectId } : {}),
        },
      });
    }
  }

  const isUrl = raw.startsWith("https://") || raw.startsWith("/api/files/");
  if (!isUrl || !isSafeHttpOrInternalUrl(raw)) {
    return;
  }

  if (existing) return;

  const source =
    isGoogleDriveUrl(raw) && !raw.startsWith("/api/files/")
      ? "GOOGLE_DRIVE_LINK"
      : "UPLOAD";
  const fallbackName =
    params.fileNameFallback ||
    (params.docNumber ? `${params.category} - ${params.docNumber}` : params.category);

  await tx.projectAttachment.create({
    data: {
      projectId: params.projectId,
      source,
      fileName: extractFileNameFromAttachment(raw, fallbackName),
      fileUrl: raw,
      fileSize: "",
      category: params.category,
      docNumber: params.docNumber || undefined,
      googleDriveFileId: policy.driveId || undefined,
      uploadedById: params.uploadedById,
      uploadedBy: params.uploadedBy,
    },
  });
}

/**
 * Menemukan referensi proyek untuk berkas lama (sebelum tabel `StorageObject` terisi)
 * menggunakan pencocokan `fileId` eksak tanpa query `contains`.
 * Teruskan `client` (`tx`) saat dipanggil dari dalam `$transaction` agar tidak membuka koneksi pool baru.
 */
export async function findLegacyStorageFileReferences(
  fileId: string,
  client?: PrismaQueryClient
): Promise<{
  projectIds: string[];
  fileName?: string;
}> {
  const cleanId = extractStorageFileId(fileId);
  if (!cleanId) return { projectIds: [] };

  const db = client ?? (await getDb());

  const [
    attachments,
    afceMatches,
    prMatches,
    vendorEvalMatches,
    poMatches,
    grMatches,
    ghMatches,
    uspkMatches,
    techEvalMatches,
    spkMatches,
    shMatches,
    revMatches,
    progMatches,
  ] = await Promise.all([
    db.projectAttachment.findMany({
      where: {
        OR: [
          { googleDriveFileId: cleanId },
          ...buildExactStorageUrlFilters("fileUrl", cleanId),
        ],
      },
      select: { projectId: true, fileName: true, fileUrl: true, googleDriveFileId: true },
    }),
    db.afce.findMany({
      where: {
        OR: [
          ...buildExactStorageUrlFilters("sapScreenshotUrl", cleanId),
          {
            approvalRecords: {
              some: { OR: buildExactStorageUrlFilters("sapEvidenceUrl", cleanId) },
            },
          },
        ],
      },
      select: {
        projectId: true,
        sapScreenshotUrl: true,
        approvalRecords: { select: { sapEvidenceUrl: true } },
      },
    }),
    db.purchaseRequisition.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.vendorEvaluation.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true, pr: { select: { projectId: true } } },
    }),
    db.purchaseOrder.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.goodsReceipt.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { attachmentName: true, po: { select: { projectId: true } } },
    }),
    db.goodsHandover.findMany({
      where: {
        OR: [
          ...buildExactStorageUrlFilters("attachmentName", cleanId),
          ...buildExactStorageUrlFilters("beritaAcaraUrl", cleanId),
        ],
      },
      select: { projectId: true, attachmentName: true, beritaAcaraUrl: true },
    }),
    db.uspk.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.technicalEvaluation.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true, uspk: { select: { projectId: true } } },
    }),
    db.spk.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.serviceHandover.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.scheduleRevision.findMany({
      where: { OR: buildExactStorageUrlFilters("attachmentName", cleanId) },
      select: { projectId: true, attachmentName: true },
    }),
    db.progressLog.findMany({
      where: { OR: buildExactStorageUrlFilters("photoUrl", cleanId) },
      select: { projectId: true, photoUrl: true },
    }),
  ]);

  const projectIdSet = new Set<string>();
  let fileName: string | undefined;

  for (const row of attachments) {
    if (
      row.googleDriveFileId === cleanId ||
      matchesExactStorageFileId(row.fileUrl, cleanId)
    ) {
      projectIdSet.add(row.projectId);
      if (!fileName && row.fileName) fileName = row.fileName;
    }
  }
  for (const row of afceMatches) {
    const directMatch = matchesExactStorageFileId(row.sapScreenshotUrl, cleanId);
    const recordMatch = row.approvalRecords.some((rec) =>
      matchesExactStorageFileId(rec.sapEvidenceUrl, cleanId)
    );
    if (directMatch || recordMatch) projectIdSet.add(row.projectId);
  }
  for (const row of prMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of vendorEvalMatches) {
    const pid = row.pr?.projectId || row.projectId;
    if (pid && matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(pid);
    }
  }
  for (const row of poMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of grMatches) {
    if (row.po?.projectId && matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.po.projectId);
    }
  }
  for (const row of ghMatches) {
    if (
      matchesExactStorageFileId(row.attachmentName, cleanId) ||
      matchesExactStorageFileId(row.beritaAcaraUrl, cleanId)
    ) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of uspkMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of techEvalMatches) {
    const pid = row.uspk?.projectId || row.projectId;
    if (pid && matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(pid);
    }
  }
  for (const row of spkMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of shMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of revMatches) {
    if (matchesExactStorageFileId(row.attachmentName, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }
  for (const row of progMatches) {
    if (matchesExactStorageFileId(row.photoUrl, cleanId)) {
      projectIdSet.add(row.projectId);
    }
  }

  return {
    projectIds: Array.from(projectIdSet),
    fileName,
  };
}

/**
 * Menemukan daftar ID proyek yang memiliki referensi berkas ini di basis data WM-Toolkit.
 * Memprioritaskan tabel `StorageObject`, dengan fallback eksak ke tabel dokumen lama.
 */
export async function findStorageFileReferences(fileId: string): Promise<{
  projectIds: string[];
  fileName?: string;
}> {
  const cleanId = extractStorageFileId(fileId);
  if (!cleanId) return { projectIds: [] };

  const db = await getDb();
  const storageObj = await db.storageObject.findUnique({
    where: { fileId: cleanId },
    select: { projectId: true, fileName: true },
  });

  if (storageObj) {
    return {
      projectIds: storageObj.projectId ? [storageObj.projectId] : [],
      fileName: storageObj.fileName,
    };
  }

  return findLegacyStorageFileReferences(cleanId, db);
}

/**
 * Memverifikasi apakah ID berkas terdaftar di basis data proyek WM-Toolkit.
 */
export async function isRegisteredDriveFile(fileId: string): Promise<boolean> {
  const refs = await findStorageFileReferences(fileId);
  return refs.projectIds.length > 0;
}

/**
 * Memastikan lampiran yang akan ditautkan ke `projectId` tidak dimiliki proyek atau PT lain.
 */
export async function assertStorageAttachmentOwnershipForProject(params: {
  projectId: string;
  user: SessionUser;
  source: "UPLOAD" | "GOOGLE_DRIVE_LINK";
  fileUrl: string;
  fileName?: string | null;
  googleDriveFileId?: string | null;
}): Promise<{ resolvedFileId: string | null }> {
  const urlFileId = extractStorageFileId(params.fileUrl);
  const rawExplicitId = params.googleDriveFileId?.trim() || "";
  const explicitFileId = rawExplicitId ? extractStorageFileId(rawExplicitId) : null;
  const lookupFileId = explicitFileId || urlFileId;

  let storageObject: Pick<
    StorageObjectRecord,
    "projectId" | "uploadedById" | "fileName" | "provider" | "status"
  > | null = null;
  let legacyProjectIds: string[] = [];

  if (lookupFileId) {
    const db = await getDb();
    storageObject = await db.storageObject.findUnique({
      where: { fileId: lookupFileId },
      select: {
        projectId: true,
        uploadedById: true,
        fileName: true,
        provider: true,
        status: true,
      },
    });
    if (!storageObject) {
      const legacy = await findLegacyStorageFileReferences(lookupFileId, db);
      legacyProjectIds = legacy.projectIds;
    }
  }

  const decision = evaluateAttachmentOwnershipPolicy({
    targetProjectId: params.projectId,
    user: params.user,
    source: params.source,
    fileUrl: params.fileUrl,
    googleDriveFileId: params.googleDriveFileId,
    storageObject,
    legacyProjectIds,
  });

  if (!decision.ok) {
    throw new UserFacingError(decision.error);
  }

  if (
    decision.resolvedFileId &&
    isR2FileId(decision.resolvedFileId) &&
    storageObject?.status !== "VERIFIED"
  ) {
    await verifyR2UploadedFileMagicBytes({
      fileId: decision.resolvedFileId,
      provider: storageObject?.provider,
      fileNames: [storageObject?.fileName, params.fileName],
    });

    if (storageObject) {
      const db = await getDb();
      await db.storageObject.updateMany({
        where: { fileId: decision.resolvedFileId },
        data: { status: "VERIFIED", verifiedAt: new Date() },
      });
    }
  }

  return { resolvedFileId: decision.resolvedFileId };
}

/**
 * Memeriksa kelayakan penghapusan objek fisik di R2 atau Google Drive untuk lampiran proyek tertentu.
 */
export async function checkPhysicalStorageDeletionEligibility(params: {
  projectId: string;
  user: SessionUser;
  source: string;
  fileUrl: string;
  googleDriveFileId?: string | null;
}): Promise<{ eligible: boolean; cleanId: string | null; hasRegistryRecord: boolean }> {
  const candidateId =
    extractStorageFileId(params.googleDriveFileId) || extractStorageFileId(params.fileUrl);
  if (!candidateId || params.source !== "UPLOAD") {
    return { eligible: false, cleanId: null, hasRegistryRecord: false };
  }

  const db = await getDb();
  const storageObject = await db.storageObject.findUnique({
    where: { fileId: candidateId },
    select: { projectId: true, uploadedById: true },
  });
  const legacyBefore = storageObject
    ? { projectIds: [] as string[] }
    : await findLegacyStorageFileReferences(candidateId, db);

  return evaluatePhysicalDeletionPolicy({
    targetProjectId: params.projectId,
    user: params.user,
    source: params.source,
    fileUrl: params.fileUrl,
    googleDriveFileId: params.googleDriveFileId,
    storageObject,
    legacyProjectIdsBefore: legacyBefore.projectIds,
  });
}

async function canUserViewAnyProjectId(
  user: SessionUser,
  projectIds: string[]
): Promise<boolean> {
  if (projectIds.length === 0) return false;
  if (user.role === "ADMIN") return true;

  const db = await getDb();
  const projects = await db.project.findMany({
    where: { id: { in: projectIds } },
    select: {
      id: true,
      companyId: true,
      locationId: true,
      locationIds: true,
      picId: true,
      createdById: true,
      deletedAt: true,
    },
  });
  if (projects.length === 0) return false;

  const locationIds: string[] = [];
  for (const p of projects) {
    if (!p.companyId) {
      if (p.locationId) locationIds.push(p.locationId);
      if (Array.isArray(p.locationIds)) {
        for (const lid of p.locationIds) {
          if (typeof lid === "string" && lid) locationIds.push(lid);
        }
      }
    }
  }

  const locationCompanyById = new Map<string, string>();
  if (locationIds.length > 0) {
    const locs = await db.estateLocation.findMany({
      where: { id: { in: locationIds } },
      select: { id: true, companyId: true },
    });
    for (const loc of locs) {
      locationCompanyById.set(loc.id, loc.companyId);
    }
  }

  return projects.some((p) => {
    if (!canViewProject(user, p, locationCompanyById)) {
      return false;
    }
    if (p.deletedAt) {
      return user.role === "PIC" && isProjectOwner(user.id, p);
    }
    return true;
  });
}

/**
 * Memverifikasi apakah `user` berhak mengakses berkas berdasarkan registri `StorageObject`
 * (otoritas utama) atau fallback pencocokan referensi eksak untuk berkas lama.
 */
export async function authorizeStorageFileAccess(
  user: SessionUser,
  fileId: string
): Promise<{
  allowed: boolean;
  fileName?: string;
  reason?: "PENDING_VERIFICATION" | "RATE_LIMITED";
}> {
  const cleanId = extractStorageFileId(fileId);
  if (!cleanId) {
    return { allowed: false };
  }

  // Tolak cepat ID R2 dengan kunci objek tidak valid sebelum menyentuh database atau fallback scan.
  if (isR2FileId(cleanId) && !decodeR2FileId(cleanId)) {
    return { allowed: false };
  }

  const db = await getDb();
  const storageObj = await db.storageObject.findUnique({
    where: { fileId: cleanId },
    select: {
      projectId: true,
      uploadedById: true,
      fileName: true,
      status: true,
      provider: true,
    },
  });

  const policy = evaluateStorageObjectAccessPolicy({
    user,
    storageObject: storageObj,
  });

  if (policy.mode === "direct") {
    return {
      allowed: policy.allowed,
      fileName: policy.fileName,
      ...(policy.reason ? { reason: policy.reason } : {}),
    };
  }

  if (policy.mode === "check_projects") {
    const allowed = await canUserViewAnyProjectId(user, policy.projectIds);
    return {
      allowed,
      fileName: allowed ? policy.fileName : undefined,
    };
  }

  // Batasi frekuensi fallback legacy scan untuk mencegah abuse probe ID tak dikenal.
  const legacyScanLimit = await checkRateLimit(`file-legacy-scan:user:${user.id}`, {
    limit: 20,
    windowMs: 60 * 1000,
  });
  if (!legacyScanLimit.allowed) {
    return { allowed: false, reason: "RATE_LIMITED" };
  }

  const legacyRefs = await findLegacyStorageFileReferences(cleanId, db);
  if (legacyRefs.projectIds.length === 0) {
    return { allowed: false };
  }
  if (user.role === "ADMIN") {
    return { allowed: true, fileName: legacyRefs.fileName };
  }

  const allowed = await canUserViewAnyProjectId(user, legacyRefs.projectIds);
  return {
    allowed,
    fileName: allowed ? legacyRefs.fileName : undefined,
  };
}

export interface StorageCleanupHandle {
  fileIds: string[];
  deletePhysicalFiles: () => Promise<{ deletedCount: number; failedFileIds: string[] }>;
}

/**
 * Menghapus daftar objek fisik pada penyimpanan cloud (R2/Google Drive) secara best-effort
 * setelah transaksi database selesai commit.
 */
export async function deletePhysicalStorageFilesBestEffort(
  fileIds: string[]
): Promise<{ deletedCount: number; failedFileIds: string[] }> {
  const uniqueIds = Array.from(
    new Set(fileIds.map((id) => extractStorageFileId(id)).filter((id): id is string => Boolean(id)))
  );
  if (uniqueIds.length === 0) {
    return { deletedCount: 0, failedFileIds: [] };
  }

  let deletedCount = 0;
  const failedFileIds: string[] = [];

  await Promise.allSettled(
    uniqueIds.map(async (fileId) => {
      try {
        await deleteFileFromStorage(fileId);
        deletedCount += 1;
      } catch (error: unknown) {
        console.warn(`Gagal menghapus objek penyimpanan fisik [${fileId}] secara best-effort:`, error);
        failedFileIds.push(fileId);
      }
    })
  );

  return { deletedCount, failedFileIds };
}

/**
 * Menghapus seluruh baris `StorageObject` milik satu atau beberapa proyek di dalam transaksi,
 * lalu mengembalikan daftar `fileId` beserta callback penghapusan objek fisik untuk dijalankan
 * setelah transaksi database commit (dipakai pada hard delete proyek dan pengosongan Recycle Bin).
 */
export async function cleanupProjectStorageObjectsTx(
  tx: TxClient,
  projectIds: string | string[]
): Promise<StorageCleanupHandle> {
  const normalizedIds = Array.from(
    new Set(
      (Array.isArray(projectIds) ? projectIds : [projectIds])
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
  if (normalizedIds.length === 0) {
    return {
      fileIds: [],
      deletePhysicalFiles: async () => ({ deletedCount: 0, failedFileIds: [] }),
    };
  }

  const rows = await tx.storageObject.findMany({
    where: { projectId: { in: normalizedIds } },
    select: { fileId: true },
  });
  const fileIds = rows.map((row) => row.fileId);

  if (fileIds.length > 0) {
    await tx.storageObject.deleteMany({
      where: { fileId: { in: fileIds } },
    });
  }

  return {
    fileIds,
    deletePhysicalFiles: () => deletePhysicalStorageFilesBestEffort(fileIds),
  };
}

/**
 * Menghapus seluruh baris `StorageObject` di dalam transaksi (untuk reset transaksi penuh /
 * clear demo data) dan mengembalikan handle penghapusan objek fisik pasca-commit.
 */
export async function cleanupAllStorageObjectsTx(
  tx: TxClient
): Promise<StorageCleanupHandle> {
  const rows = await tx.storageObject.findMany({
    select: { fileId: true },
  });
  const fileIds = rows.map((row) => row.fileId);

  if (fileIds.length > 0) {
    await tx.storageObject.deleteMany({});
  }

  return {
    fileIds,
    deletePhysicalFiles: () => deletePhysicalStorageFilesBestEffort(fileIds),
  };
}

/**
 * Menghapus baris `StorageObject` milik proyek berdasarkan daftar URL/fileId lampiran yang
 * baru dihapus (misalnya saat komentar berlampiran dihapus), hanya bila berkas tersebut tidak
 * lagi direferensikan oleh entitas lain pada database. Jalankan di dalam `tx` setelah baris
 * komentar/lampiran dihapus, lalu panggil `deletePhysicalFiles()` setelah transaksi commit.
 */
export async function cleanupStorageObjectsByUrlsTx(
  tx: TxClient,
  params: {
    projectId: string;
    urlsOrFileIds: Array<string | null | undefined>;
  }
): Promise<StorageCleanupHandle> {
  const candidateIds = Array.from(
    new Set(
      params.urlsOrFileIds
        .map((value) => extractStorageFileId(value))
        .filter((id): id is string => Boolean(id))
    )
  );

  if (candidateIds.length === 0) {
    return {
      fileIds: [],
      deletePhysicalFiles: async () => ({ deletedCount: 0, failedFileIds: [] }),
    };
  }

  const ownedRows = await tx.storageObject.findMany({
    where: {
      fileId: { in: candidateIds },
      projectId: params.projectId,
    },
    select: { fileId: true },
  });

  if (ownedRows.length === 0) {
    return {
      fileIds: [],
      deletePhysicalFiles: async () => ({ deletedCount: 0, failedFileIds: [] }),
    };
  }

  const removableIds: string[] = [];
  for (const row of ownedRows) {
    const remainingRefs = await findLegacyStorageFileReferences(row.fileId, tx);
    if (remainingRefs.projectIds.length === 0) {
      removableIds.push(row.fileId);
    }
  }

  if (removableIds.length > 0) {
    await tx.storageObject.deleteMany({
      where: {
        fileId: { in: removableIds },
        projectId: params.projectId,
      },
    });
  }

  return {
    fileIds: removableIds,
    deletePhysicalFiles: () => deletePhysicalStorageFilesBestEffort(removableIds),
  };
}
