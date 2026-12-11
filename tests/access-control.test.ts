import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessCompany,
  canApproveProject,
  canManageProject,
  canViewProject,
  isProjectOwner,
  normalizeAssignedCompanyIds,
  resolveProjectCompanyId,
} from "@/lib/access-control";
import {
  resolveCanonicalUploadMimeType,
  validateUploadFileMeta,
  validateUploadMagicBytes,
} from "@/lib/upload-validation";
import {
  buildAttachmentContentDisposition,
  decodeR2FileId,
  encodeR2FileId,
} from "@/server/cloudflare-r2";
import { isGoogleDriveUrl } from "@/lib/storage-utils";

describe("access-control: pembatasan PT/Company dan kepemilikan PIC", () => {
  const locMap = new Map<string, string>([
    ["loc-a", "comp-a"],
    ["loc-b", "comp-b"],
  ]);

  const adminUser = { id: "u-admin", role: "ADMIN", assignedCompanyIds: [] };
  const picA1 = { id: "u-pic-a1", role: "PIC", assignedCompanyIds: ["comp-a"] };
  const picA2 = { id: "u-pic-a2", role: "PIC", assignedCompanyIds: ["comp-a"] };
  const picUnassigned = { id: "u-pic-0", role: "PIC", assignedCompanyIds: [] };
  const approverA = { id: "u-app-a", role: "APPROVER", assignedCompanyIds: ["comp-a"] };
  const viewerA = { id: "u-view-a", role: "VIEWER", assignedCompanyIds: ["comp-a"] };

  const projectA1 = {
    picId: "u-pic-a1",
    createdById: "u-pic-a1",
    companyId: "comp-a",
  };
  const projectB = {
    picId: "u-pic-b1",
    createdById: "u-pic-b1",
    locationId: "loc-b",
  };

  it("menormalkan assignedCompanyIds secara unik dan aman", () => {
    assert.deepEqual(normalizeAssignedCompanyIds(null), []);
    assert.deepEqual(normalizeAssignedCompanyIds(undefined), []);
    assert.deepEqual(normalizeAssignedCompanyIds("comp-a"), []);
    assert.deepEqual(normalizeAssignedCompanyIds([" comp-a ", "", "comp-a", "comp-b"]), [
      "comp-a",
      "comp-b",
    ]);
  });

  it("menerapkan fail-closed pada akses PT untuk non-Admin dan akses penuh untuk Admin", () => {
    assert.equal(canAccessCompany(adminUser, "comp-a"), true);
    assert.equal(canAccessCompany(adminUser, null), true);

    assert.equal(canAccessCompany(picUnassigned, "comp-a"), false);
    assert.equal(canAccessCompany(picA1, "comp-a"), true);
    assert.equal(canAccessCompany(picA1, "comp-b"), false);
    assert.equal(canAccessCompany(picA1, ""), false);
  });

  it("menyelesaikan companyId proyek langsung maupun fallback melalui locationId/locationIds", () => {
    assert.equal(resolveProjectCompanyId(projectA1, locMap), "comp-a");
    assert.equal(resolveProjectCompanyId(projectB, locMap), "comp-b");
    assert.equal(
      resolveProjectCompanyId({ locationIds: ["loc-a"] }, locMap),
      "comp-a"
    );
    assert.equal(resolveProjectCompanyId({}, locMap), null);
  });

  it("membatasi visibilitas proyek per PT yang ditugaskan", () => {
    assert.equal(canViewProject(adminUser, projectB, locMap), true);
    assert.equal(canViewProject(picA1, projectA1, locMap), true);
    assert.equal(canViewProject(picA1, projectB, locMap), false);
    assert.equal(canViewProject(viewerA, projectA1, locMap), true);
    assert.equal(canViewProject(viewerA, projectB, locMap), false);
    assert.equal(canViewProject(picUnassigned, projectA1, locMap), false);
  });

  it("membatasi aksi kelola proyek (edit, hapus, tutup) khusus Admin dan PIC pemilik proyek", () => {
    assert.equal(isProjectOwner("u-pic-a1", projectA1), true);
    assert.equal(isProjectOwner("u-pic-a2", projectA1), false);
    assert.equal(isProjectOwner("u-creator", { createdById: "u-creator" }), true);

    assert.equal(canManageProject(adminUser, projectA1, locMap), true);
    assert.equal(canManageProject(adminUser, projectB, locMap), true);

    assert.equal(canManageProject(picA1, projectA1, locMap), true);
    assert.equal(canManageProject(picA2, projectA1, locMap), false);
    assert.equal(canManageProject(picA1, { picId: "u-pic-a1", companyId: "comp-b" }, locMap), false);

    assert.equal(canManageProject(approverA, projectA1, locMap), false);
    assert.equal(canManageProject(viewerA, projectA1, locMap), false);
  });

  it("mengizinkan approval untuk Admin, Approver dalam PT, dan PIC pemilik proyek", () => {
    assert.equal(canApproveProject(adminUser, projectB, locMap), true);
    assert.equal(canApproveProject(approverA, projectA1, locMap), true);
    assert.equal(canApproveProject(approverA, projectB, locMap), false);
    assert.equal(canApproveProject(picA1, projectA1, locMap), true);
    assert.equal(canApproveProject(picA2, projectA1, locMap), false);
    assert.equal(canApproveProject(viewerA, projectA1, locMap), false);
  });
});

describe("storage security: validasi ekstensi-MIME, magic bytes, dan R2 object key", () => {
  it("menolak mismatch tipe MIME terhadap ekstensi berkas berbahaya", () => {
    const htmlAsPdf = validateUploadFileMeta({
      fileName: "laporan.pdf",
      mimeType: "text/html",
      size: 1024,
    });
    assert.equal(htmlAsPdf.valid, false);

    const svgAsPng = validateUploadFileMeta({
      fileName: "foto.png",
      mimeType: "image/svg+xml",
      size: 1024,
    });
    assert.equal(svgAsPng.valid, false);

    const pdfAsOctet = validateUploadFileMeta({
      fileName: "dokumen.pdf",
      mimeType: "application/octet-stream",
      size: 1024,
    });
    assert.equal(pdfAsOctet.valid, false);

    assert.equal(resolveCanonicalUploadMimeType("dokumen.pdf", "application/x-pdf"), "application/pdf");
    assert.equal(resolveCanonicalUploadMimeType("foto.jpg", "image/pjpeg"), "image/jpeg");
    assert.equal(resolveCanonicalUploadMimeType("denah.dwg", ""), "application/acad");
  });

  it("memverifikasi magic bytes pada unggahan server", () => {
    const validPdf = Buffer.from("%PDF-1.7\n...", "latin1");
    assert.deepEqual(validateUploadMagicBytes("bast.pdf", validPdf), { valid: true });

    const fakePdfHtml = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
    assert.equal(validateUploadMagicBytes("bast.pdf", fakePdfHtml).valid, false);

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.deepEqual(validateUploadMagicBytes("foto.png", validPng), { valid: true });
    assert.equal(validateUploadMagicBytes("foto.png", fakePdfHtml).valid, false);

    const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.deepEqual(validateUploadMagicBytes("foto.jpg", validJpg), { valid: true });
    assert.equal(validateUploadMagicBytes("foto.jpg", fakePdfHtml).valid, false);

    const validDwg = Buffer.from("AC1032\x00\x00\x00\x00", "latin1");
    assert.deepEqual(validateUploadMagicBytes("denah-parit.dwg", validDwg), { valid: true });
    assert.equal(validateUploadMagicBytes("denah-parit.dwg", fakePdfHtml).valid, false);
    assert.equal(
      validateUploadMagicBytes("denah-parit.dwg", Buffer.from("AC10", "latin1")).valid,
      false
    );
  });

  it("menolak decodeR2FileId untuk key di luar direktori projects/", () => {
    const validId = encodeR2FileId("projects/PRJ-01/1700000000-abc-doc.pdf");
    assert.equal(decodeR2FileId(validId), "projects/PRJ-01/1700000000-abc-doc.pdf");

    const outsidePrefixId = encodeR2FileId("avatars/secret.png");
    assert.equal(decodeR2FileId(outsidePrefixId), null);
  });

  it("memvalidasi hostname eksak Google Drive dan menyaring Content-Disposition R2 dengan ketat", () => {
    assert.equal(isGoogleDriveUrl("https://drive.google.com/file/d/abc123/view"), true);
    assert.equal(isGoogleDriveUrl("https://docs.google.com/spreadsheets/d/abc123/edit"), true);
    assert.equal(isGoogleDriveUrl("http://drive.google.com/file/d/abc123/view"), false);
    assert.equal(isGoogleDriveUrl("https://evil.example/drive.google.com/file/d/123"), false);
    assert.equal(isGoogleDriveUrl("https://drive.google.com.evil.example/file"), false);

    const header = buildAttachmentContentDisposition('laporan;\r\n"uji"\\é\x07.pdf');
    assert.equal(header.includes("\r"), false);
    assert.equal(header.includes("\n"), false);
    assert.equal(header.includes("\x07"), false);
    assert.match(header, /^attachment; filename="laporan__uji___\.pdf"; filename\*=UTF-8''/);
  });
});

describe("auth-guard: sessionVersion dan isolasi proyek soft-deleted", () => {
  const globalForPrisma = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globalForPrisma.prisma;
  let mockProject: Record<string, unknown> | null = null;
  let isSessionVersionValidFn: typeof import("@/server/auth-guard").isSessionVersionValid;
  let requireProjectReadAccessFn: typeof import("@/server/auth-guard").requireProjectReadAccess;

  before(async () => {
    globalForPrisma.prisma = {
      project: {
        findUnique: async () => mockProject,
      },
      estateLocation: {
        findMany: async () => [],
      },
    };
    const mod = await import("@/server/auth-guard");
    isSessionVersionValidFn = mod.isSessionVersionValid;
    requireProjectReadAccessFn = mod.requireProjectReadAccess;
  });

  after(() => {
    globalForPrisma.prisma = previousPrisma;
  });

  it("mencabut sesi JWT lama ketika sessionVersion berubah sambil menjaga kompatibilitas sesi versi 1", () => {
    assert.equal(isSessionVersionValidFn(undefined, 1), true);
    assert.equal(isSessionVersionValidFn(undefined, 2), false);
    assert.equal(isSessionVersionValidFn(1, 1), true);
    assert.equal(isSessionVersionValidFn(1, 2), false);
    assert.equal(isSessionVersionValidFn(2, 2), true);
    assert.equal(isSessionVersionValidFn("1", 1), false);
  });

  it("membatasi akses baca proyek soft-deleted hanya untuk Admin dan PIC pemilik", async () => {
    mockProject = {
      id: "prj-deleted",
      name: "Proyek Arsip",
      projectCode: "PRJ-DEL",
      picId: "u-pic-owner",
      createdById: "u-pic-owner",
      companyId: "comp-a",
      locationId: "loc-a",
      locationIds: ["loc-a"],
      deletedAt: new Date("2026-05-01T00:00:00.000Z"),
    };

    const admin = await requireProjectReadAccessFn(
      { id: "u-admin", name: "Admin", email: "a@x.id", role: "ADMIN", assignedCompanyIds: [] },
      "prj-deleted"
    );
    assert.equal(admin?.id, "prj-deleted");

    const ownerPic = await requireProjectReadAccessFn(
      { id: "u-pic-owner", name: "PIC", email: "p@x.id", role: "PIC", assignedCompanyIds: ["comp-a"] },
      "prj-deleted"
    );
    assert.equal(ownerPic?.id, "prj-deleted");

    await assert.rejects(
      () =>
        requireProjectReadAccessFn(
          { id: "u-pic-other", name: "PIC 2", email: "p2@x.id", role: "PIC", assignedCompanyIds: ["comp-a"] },
          "prj-deleted"
        ),
      /FORBIDDEN/
    );

    await assert.rejects(
      () =>
        requireProjectReadAccessFn(
          { id: "u-approver", name: "Approver", email: "ap@x.id", role: "APPROVER", assignedCompanyIds: ["comp-a"] },
          "prj-deleted"
        ),
      /FORBIDDEN/
    );

    await assert.rejects(
      () =>
        requireProjectReadAccessFn(
          { id: "u-viewer", name: "Viewer", email: "v@x.id", role: "VIEWER", assignedCompanyIds: ["comp-a"] },
          "prj-deleted"
        ),
      /FORBIDDEN/
    );
  });
});
