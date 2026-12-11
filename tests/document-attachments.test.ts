import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeR2FileId } from "@/server/cloudflare-r2";
import {
  buildExactStorageUrlFilters,
  evaluateAttachmentOwnershipPolicy,
  evaluatePhysicalDeletionPolicy,
  evaluateStorageObjectAccessPolicy,
  evaluateSyncDocumentAttachmentPolicy,
  matchesExactStorageFileId,
} from "@/server/document-attachments";

describe("document-attachments: exact matching & StorageObject ownership", () => {
  const r2FileA = encodeR2FileId("projects/PRJ-A/1700000000-aaaa1111-rahasia.pdf");
  const r2FileB = encodeR2FileId("projects/PRJ-B/1700000000-bbbb2222-laporan.pdf");
  const driveIdA = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";

  it("mencocokkan fileId secara eksak dan menolak kecocokan substring atau prefix parsial", () => {
    assert.equal(
      matchesExactStorageFileId(`/api/files/${r2FileA}/preview?name=rahasia.pdf`, r2FileA),
      true
    );
    assert.equal(
      matchesExactStorageFileId(`/api/files/${r2FileA}/download?name=rahasia.pdf`, r2FileA),
      true
    );
    assert.equal(
      matchesExactStorageFileId(`https://drive.google.com/file/d/${driveIdA}/view?usp=sharing`, driveIdA),
      true
    );
    assert.equal(
      matchesExactStorageFileId(`/api/files/${r2FileA}EXTRA/preview`, r2FileA),
      false
    );
    assert.equal(
      matchesExactStorageFileId(`/api/files/${r2FileA}/preview`, r2FileA.slice(0, 16)),
      false
    );
    assert.equal(
      matchesExactStorageFileId(`/api/files/${r2FileB}/preview`, r2FileA),
      false
    );
  });

  it("membentuk filter Prisma tanpa operator contains yang rentan", () => {
    const r2Filters = buildExactStorageUrlFilters("fileUrl", r2FileA);
    assert.ok(r2Filters.length > 0);
    for (const cond of r2Filters) {
      const val = cond.fileUrl;
      if (typeof val === "object" && val !== null) {
        assert.equal("contains" in val, false);
      }
    }

    const driveFilters = buildExactStorageUrlFilters("fileUrl", driveIdA);
    assert.ok(driveFilters.length > r2Filters.length);
    for (const cond of driveFilters) {
      const val = cond.fileUrl;
      if (typeof val === "object" && val !== null) {
        assert.equal("contains" in val, false);
      }
    }
  });

  it("menjadikan StorageObject sebagai sumber otoritas utama saat otorisasi baca berkas", () => {
    const picUser = { id: "user-pic", role: "PIC" as const };
    const adminUser = { id: "user-admin", role: "ADMIN" as const };

    const boundPolicy = evaluateStorageObjectAccessPolicy({
      user: picUser,
      storageObject: {
        projectId: "prj-pt-a",
        uploadedById: "user-other",
        fileName: "rahasia.pdf",
      },
    });
    assert.deepEqual(boundPolicy, {
      mode: "check_projects",
      projectIds: ["prj-pt-a"],
      fileName: "rahasia.pdf",
    });

    const unboundForOtherUser = evaluateStorageObjectAccessPolicy({
      user: picUser,
      storageObject: {
        projectId: null,
        uploadedById: "user-admin",
        fileName: "admin-only.pdf",
      },
    });
    assert.deepEqual(unboundForOtherUser, {
      mode: "direct",
      allowed: false,
      fileName: undefined,
    });

    const unboundForAdmin = evaluateStorageObjectAccessPolicy({
      user: adminUser,
      storageObject: {
        projectId: null,
        uploadedById: "user-admin",
        fileName: "admin-only.pdf",
      },
    });
    assert.deepEqual(unboundForAdmin, {
      mode: "direct",
      allowed: true,
      fileName: "admin-only.pdf",
    });

    // Non-Admin tetap ditolak mengakses StorageObject projectId: null (orphan pasca hard delete) meski dulu ia pengunggahnya
    const orphanForFormerUploaderPic = evaluateStorageObjectAccessPolicy({
      user: picUser,
      storageObject: {
        projectId: null,
        uploadedById: "user-pic",
        fileName: "bekas-proyek.pdf",
      },
    });
    assert.deepEqual(orphanForFormerUploaderPic, {
      mode: "direct",
      allowed: false,
      fileName: undefined,
    });

    // Berkas R2 berstatus PENDING selalu diblokir sebelum lolos verifikasi magic bytes (termasuk untuk Admin)
    const pendingForAdmin = evaluateStorageObjectAccessPolicy({
      user: adminUser,
      storageObject: {
        projectId: "prj-pt-a",
        uploadedById: "user-admin",
        fileName: "belum-verifikasi.pdf",
        status: "PENDING",
        provider: "r2",
      },
    });
    assert.deepEqual(pendingForAdmin, {
      mode: "direct",
      allowed: false,
      fileName: undefined,
      reason: "PENDING_VERIFICATION",
    });

    const legacyFallback = evaluateStorageObjectAccessPolicy({
      user: picUser,
      storageObject: null,
    });
    assert.deepEqual(legacyFallback, { mode: "fallback_legacy" });
  });

  it("menolak penautan berkas milik proyek lain, ID tidak cocok, dan berkas internal tak terdaftar", () => {
    const picUser = { id: "user-pic-b", role: "PIC" as const };

    // Cross-project via StorageObject
    const crossStorage = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileA}/preview`,
      googleDriveFileId: r2FileA,
      storageObject: { projectId: "prj-a", uploadedById: "user-pic-a" },
      legacyProjectIds: [],
    });
    assert.equal(crossStorage.ok, false);

    // Cross-project via legacy reference
    const crossLegacy = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "GOOGLE_DRIVE_LINK",
      fileUrl: `https://drive.google.com/file/d/${driveIdA}/view`,
      googleDriveFileId: driveIdA,
      storageObject: null,
      legacyProjectIds: ["prj-a"],
    });
    assert.equal(crossLegacy.ok, false);

    // Mismatch fileUrl vs googleDriveFileId
    const mismatchIds = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileB}/preview`,
      googleDriveFileId: r2FileA,
      storageObject: { projectId: "prj-b", uploadedById: "user-pic-b" },
      legacyProjectIds: [],
    });
    assert.equal(mismatchIds.ok, false);

    // Forged / unregistered internal R2 fileId
    const forgedR2 = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileA}/preview`,
      googleDriveFileId: r2FileA,
      storageObject: null,
      legacyProjectIds: [],
    });
    assert.equal(forgedR2.ok, false);

    // Valid same-project upload registered in StorageObject
    const validUpload = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileB}/preview?name=laporan.pdf`,
      googleDriveFileId: r2FileB,
      storageObject: { projectId: "prj-b", uploadedById: "user-pic-b" },
      legacyProjectIds: [],
    });
    assert.deepEqual(validUpload, { ok: true, resolvedFileId: r2FileB });

    // Valid external Google Drive link unowned by other projects
    const validExternalLink = evaluateAttachmentOwnershipPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "GOOGLE_DRIVE_LINK",
      fileUrl: `https://drive.google.com/file/d/${driveIdA}/view`,
      googleDriveFileId: undefined,
      storageObject: null,
      legacyProjectIds: [],
    });
    assert.deepEqual(validExternalLink, { ok: true, resolvedFileId: driveIdA });
  });

  it("mencegah penghapusan fisik objek milik proyek lain atau tautan eksternal", () => {
    const picUser = { id: "user-pic-b", role: "PIC" as const };

    // Foreign StorageObject must never be deleted physically
    const foreignDelete = evaluatePhysicalDeletionPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileA}/preview`,
      googleDriveFileId: r2FileA,
      storageObject: { projectId: "prj-a", uploadedById: "user-pic-a" },
      legacyProjectIdsBefore: ["prj-b"],
    });
    assert.equal(foreignDelete.eligible, false);

    // Owned StorageObject may be deleted physically (if no other references remain)
    const ownedDelete = evaluatePhysicalDeletionPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileB}/preview`,
      googleDriveFileId: r2FileB,
      storageObject: { projectId: "prj-b", uploadedById: "user-pic-b" },
      legacyProjectIdsBefore: ["prj-b"],
    });
    assert.equal(ownedDelete.eligible, true);
    assert.equal(ownedDelete.cleanId, r2FileB);
    assert.equal(ownedDelete.hasRegistryRecord, true);

    // Legacy file shared across two projects must not be deleted physically
    const sharedLegacyDelete = evaluatePhysicalDeletionPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "UPLOAD",
      fileUrl: `/api/files/${r2FileB}/preview`,
      googleDriveFileId: r2FileB,
      storageObject: null,
      legacyProjectIdsBefore: ["prj-a", "prj-b"],
    });
    assert.equal(sharedLegacyDelete.eligible, false);

    // External link must never trigger physical deletion
    const externalLinkDelete = evaluatePhysicalDeletionPolicy({
      targetProjectId: "prj-b",
      user: picUser,
      source: "GOOGLE_DRIVE_LINK",
      fileUrl: `https://drive.google.com/file/d/${driveIdA}/view`,
      googleDriveFileId: driveIdA,
      storageObject: null,
      legacyProjectIdsBefore: ["prj-b"],
    });
    assert.equal(externalLinkDelete.eligible, false);
  });

  it("menolak bypass ID mentah, berkas legacy lintas-proyek, internal tak terdaftar, dan StorageObject tanpa projectId milik user lain pada syncDocumentAttachmentTx", () => {
    // 1. Raw legacy Google Drive ID milik proyek lain ditolak meskipun bukan URL
    const rawCrossLegacy = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: driveIdA,
      uploadedById: "user-pic-a",
      storageObject: null,
      legacyProjectIds: ["prj-b"],
    });
    assert.equal(rawCrossLegacy.ok, false);

    // 2. Raw r2_ ID tak terdaftar ditolak meskipun bukan URL
    const rawForgedR2 = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: r2FileB,
      uploadedById: "user-pic-a",
      storageObject: null,
      legacyProjectIds: [],
    });
    assert.equal(rawForgedR2.ok, false);

    // 3. URL internal /api/files/... tak terdaftar ditolak
    const unregisteredInternalUrl = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: `/api/files/${r2FileB}/preview`,
      uploadedById: "user-pic-a",
      storageObject: null,
      legacyProjectIds: [],
    });
    assert.equal(unregisteredInternalUrl.ok, false);

    // 4. StorageObject projectId: null milik uploader lain ditolak
    const foreignUnassigned = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: `/api/files/${r2FileA}/preview`,
      uploadedById: "user-pic-a",
      storageObject: { projectId: null, uploadedById: "user-admin-1" },
      legacyProjectIds: [],
    });
    assert.equal(foreignUnassigned.ok, false);

    // 5. StorageObject projectId: null milik uploader Admin diizinkan dan ditandai untuk diikat
    const ownUnassigned = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: `/api/files/${r2FileA}/preview`,
      uploadedById: "user-admin-1",
      uploadedByRole: "ADMIN",
      storageObject: { projectId: null, uploadedById: "user-admin-1" },
      legacyProjectIds: [],
    });
    assert.deepEqual(ownUnassigned, {
      ok: true,
      driveId: r2FileA,
      shouldBindUnassigned: true,
    });

    // 5b. Non-Admin ditolak mengikat ulang StorageObject projectId: null meski uploadedById cocok
    const picOrphanRebind = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: `/api/files/${r2FileA}/preview`,
      uploadedById: "user-pic-a",
      uploadedByRole: "PIC",
      storageObject: { projectId: null, uploadedById: "user-pic-a" },
      legacyProjectIds: [],
    });
    assert.equal(picOrphanRebind.ok, false);

    // 6. Berkas legacy pada proyek yang sama tetap diizinkan (backward-compatible)
    const sameProjectLegacy = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: `/api/files/${r2FileA}/preview`,
      uploadedById: "user-pic-a",
      storageObject: null,
      legacyProjectIds: ["prj-a"],
    });
    assert.deepEqual(sameProjectLegacy, {
      ok: true,
      driveId: r2FileA,
      shouldBindUnassigned: false,
    });

    // 7. Nama berkas deskriptif biasa (bukan ID penyimpanan) tetap diizinkan
    const plainName = evaluateSyncDocumentAttachmentPolicy({
      targetProjectId: "prj-a",
      attachmentValue: "BAST-2026-001.pdf",
      uploadedById: "user-pic-a",
      storageObject: null,
      legacyProjectIds: [],
    });
    assert.deepEqual(plainName, {
      ok: true,
      driveId: null,
      shouldBindUnassigned: false,
    });
  });
});
