import { db } from "@/server/db";
import { extractStorageFileId, isGoogleDriveUrl } from "@/lib/storage-utils";
import { isSafeHttpOrInternalUrl } from "@/server/schemas";
import { canViewProject } from "@/lib/access-control";
import type { SessionUser } from "@/server/auth-guard";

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
 * Menemukan daftar ID proyek yang memiliki referensi berkas ini di basis data WM-Toolkit.
 * Pencarian `user.avatarUrl` dihapus untuk mencegah celah IDOR lintas berkas.
 */
export async function findStorageFileReferences(fileId: string): Promise<{
  projectIds: string[];
  fileName?: string;
}> {
  const cleanId = extractStorageFileId(fileId) || fileId.trim();
  if (!cleanId) return { projectIds: [] };

  const [
    attachments,
    afceMatches,
    prMatches,
    poMatches,
    grMatches,
    ghMatches,
    uspkMatches,
    spkMatches,
    shMatches,
    revMatches,
    progMatches,
  ] = await Promise.all([
    db.projectAttachment.findMany({
      where: {
        OR: [
          { googleDriveFileId: cleanId },
          { fileUrl: { contains: cleanId } },
        ],
      },
      select: { projectId: true, fileName: true },
    }),
    db.afce.findMany({
      where: {
        OR: [
          { sapScreenshotUrl: { contains: cleanId } },
          { approvalRecords: { some: { sapEvidenceUrl: { contains: cleanId } } } },
        ],
      },
      select: { projectId: true },
    }),
    db.purchaseRequisition.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.purchaseOrder.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.goodsReceipt.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { po: { select: { projectId: true } } },
    }),
    db.goodsHandover.findMany({
      where: {
        OR: [
          { attachmentName: { contains: cleanId } },
          { beritaAcaraUrl: { contains: cleanId } },
        ],
      },
      select: { projectId: true },
    }),
    db.uspk.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.spk.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.serviceHandover.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.scheduleRevision.findMany({
      where: { attachmentName: { contains: cleanId } },
      select: { projectId: true },
    }),
    db.progressLog.findMany({
      where: { photoUrl: { contains: cleanId } },
      select: { projectId: true },
    }),
  ]);

  const projectIdSet = new Set<string>();
  let fileName: string | undefined;
  for (const row of attachments) {
    projectIdSet.add(row.projectId);
    if (!fileName && row.fileName) fileName = row.fileName;
  }
  for (const row of afceMatches) projectIdSet.add(row.projectId);
  for (const row of prMatches) projectIdSet.add(row.projectId);
  for (const row of poMatches) projectIdSet.add(row.projectId);
  for (const row of grMatches) {
    if (row.po?.projectId) projectIdSet.add(row.po.projectId);
  }
  for (const row of ghMatches) projectIdSet.add(row.projectId);
  for (const row of uspkMatches) projectIdSet.add(row.projectId);
  for (const row of spkMatches) projectIdSet.add(row.projectId);
  for (const row of shMatches) projectIdSet.add(row.projectId);
  for (const row of revMatches) projectIdSet.add(row.projectId);
  for (const row of progMatches) projectIdSet.add(row.projectId);

  return {
    projectIds: Array.from(projectIdSet),
    fileName,
  };
}

/**
 * Memverifikasi apakah ID berkas terdaftar di basis data proyek WM-Toolkit
 * untuk mencegah akses lintas berkas (IDOR) ke file di luar sistem.
 */
export async function isRegisteredDriveFile(fileId: string): Promise<boolean> {
  const refs = await findStorageFileReferences(fileId);
  return refs.projectIds.length > 0;
}

/**
 * Memverifikasi apakah `user` berhak mengakses berkas berdasarkan pendaftaran di DB dan cakupan PT.
 */
export async function authorizeStorageFileAccess(
  user: SessionUser,
  fileId: string
): Promise<{ allowed: boolean; fileName?: string }> {
  const refs = await findStorageFileReferences(fileId);
  if (refs.projectIds.length === 0) {
    return { allowed: false };
  }
  if (user.role === "ADMIN") {
    return { allowed: true, fileName: refs.fileName };
  }

  const projects = await db.project.findMany({
    where: { id: { in: refs.projectIds } },
    select: {
      id: true,
      companyId: true,
      locationId: true,
      locationIds: true,
    },
  });
  if (projects.length === 0) {
    return { allowed: false };
  }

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

  const allowed = projects.some((p) => canViewProject(user, p, locationCompanyById));
  return {
    allowed,
    fileName: allowed ? refs.fileName : undefined,
  };
}
