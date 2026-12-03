import { db } from "@/server/db";
import { extractStorageFileId, isGoogleDriveUrl } from "@/lib/storage-utils";
import { isSafeHttpOrInternalUrl } from "@/server/schemas";

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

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
    uploadedBy: string;
  }
): Promise<void> {
  const raw = params.attachmentValue?.trim();
  if (!raw) return;

  const isUrl = raw.startsWith("https://") || raw.startsWith("/api/files/");
  if (!isUrl || !isSafeHttpOrInternalUrl(raw)) {
    return;
  }

  const driveId = extractStorageFileId(raw);
  const existing = await tx.projectAttachment.findFirst({
    where: {
      projectId: params.projectId,
      OR: [
        { fileUrl: raw },
        ...(driveId ? [{ googleDriveFileId: driveId }] : []),
      ],
    },
    select: { id: true },
  });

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
      googleDriveFileId: driveId || undefined,
      uploadedById: params.uploadedById,
      uploadedBy: params.uploadedBy,
    },
  });
}

/**
 * Memverifikasi apakah ID berkas Google Drive terdaftar di basis data proyek WM-Toolkit
 * untuk mencegah akses lintas berkas (IDOR) ke file di luar sistem.
 */
export async function isRegisteredDriveFile(fileId: string): Promise<boolean> {
  const cleanId = extractStorageFileId(fileId) || fileId.trim();
  if (!cleanId) return false;

  const att = await db.projectAttachment.findFirst({
    where: {
      OR: [
        { googleDriveFileId: cleanId },
        { fileUrl: { contains: cleanId } },
      ],
    },
    select: { id: true },
  });
  if (att) return true;

  const [
    afceMatch,
    prMatch,
    poMatch,
    grMatch,
    ghMatch,
    uspkMatch,
    spkMatch,
    shMatch,
    revMatch,
    progMatch,
    userAvatarMatch,
  ] = await Promise.all([
    db.afce.findFirst({
      where: {
        OR: [
          { sapScreenshotUrl: { contains: cleanId } },
          { approvalRecords: { some: { sapEvidenceUrl: { contains: cleanId } } } },
        ],
      },
      select: { id: true },
    }),
    db.purchaseRequisition.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.purchaseOrder.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.goodsReceipt.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.goodsHandover.findFirst({
      where: {
        OR: [
          { attachmentName: { contains: cleanId } },
          { beritaAcaraUrl: { contains: cleanId } },
        ],
      },
      select: { id: true },
    }),
    db.uspk.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.spk.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.serviceHandover.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.scheduleRevision.findFirst({
      where: { attachmentName: { contains: cleanId } },
      select: { id: true },
    }),
    db.progressLog.findFirst({
      where: { photoUrl: { contains: cleanId } },
      select: { id: true },
    }),
    db.user.findFirst({
      where: { avatarUrl: { contains: cleanId } },
      select: { id: true },
    }),
  ]);

  return Boolean(
    afceMatch ||
      prMatch ||
      poMatch ||
      grMatch ||
      ghMatch ||
      uspkMatch ||
      spkMatch ||
      shMatch ||
      revMatch ||
      progMatch ||
      userAvatarMatch
  );
}
