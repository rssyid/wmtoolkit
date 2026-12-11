import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeR2FileId } from "@/server/cloudflare-r2";
import { verifyR2UploadMagicBytesWithDeps } from "@/server/document-attachments";
import {
  computeWeightedProjectProgress,
  recalculateProjectProgressTx,
} from "@/server/work-item-progress";
import {
  CLEAR_DEMO_CONFIRMATION_PHRASE,
  evaluateClearDemoDataGuard,
  resolveProvisionedUserPassword,
} from "@/server/admin-maintenance";
import {
  AddCommentSchema,
  CreateAfceSchema,
  UpdateAfceSchema,
} from "@/server/schemas";

describe("w2-backend-guardrails: #18 progres bobot WBS = 0", () => {
  it("menghitung rata-rata bobot setara ketika seluruh bobot WBS bernilai 0 atau null", () => {
    assert.equal(computeWeightedProjectProgress([]), 0);

    assert.equal(
      computeWeightedProjectProgress([
        { progress: 40, weight: 0 },
        { progress: 80, weight: 0 },
      ]),
      60
    );

    assert.equal(
      computeWeightedProjectProgress([
        { progress: 100, weight: null },
        { progress: 50, weight: 0 },
        { progress: 0, weight: 0 },
      ]),
      50
    );
  });

  it("tetap memakai bobot eksplisit ketika total bobot > 0 dan menyinkronkan status proyek pada recalculateProjectProgressTx", async () => {
    assert.equal(
      computeWeightedProjectProgress([
        { progress: 50, weight: 60 },
        { progress: 100, weight: 40 },
      ]),
      70
    );

    let updatedData: Record<string, unknown> | null = null;
    const mockTx = {
      project: {
        findUnique: async () => ({ status: "PLANNED", actualStartDate: null }),
        update: async (args: { data: Record<string, unknown> }) => {
          updatedData = args.data;
          return args.data;
        },
      },
      workItem: {
        findMany: async () => [
          { progress: 25, weight: 0, status: "IN_PROGRESS" },
          { progress: 75, weight: 0, status: "IN_PROGRESS" },
        ],
      },
    } as unknown as Parameters<typeof recalculateProjectProgressTx>[0];

    const overall = await recalculateProjectProgressTx(mockTx, "prj-wbs-zero");
    assert.equal(overall, 50);
    assert.ok(updatedData);
    assert.equal((updatedData as Record<string, unknown>).progressPercent, 50);
    assert.equal((updatedData as Record<string, unknown>).status, "IN_PROGRESS");
  });
});

describe("w2-backend-guardrails: #13 validasi magic bytes pasca-upload R2", () => {
  const sampleR2PdfId = encodeR2FileId("projects/PRJ-01/1700000000-abcd1234-dokumen.pdf");
  const sampleR2PngId = encodeR2FileId("projects/PRJ-01/1700000000-efgh5678-foto.png");
  const driveId = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";

  it("melewati validasi dengan aman bila R2 belum terkonfigurasi atau berkas bukan R2", async () => {
    let readCalled = false;
    const skippedUnconfigured = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => false,
        readHeadBytes: async () => {
          readCalled = true;
          return Buffer.from("%PDF-1.7");
        },
        deleteR2Object: async () => {},
        deleteStorageRecord: async () => {},
      }
    );
    assert.deepEqual(skippedUnconfigured, { ok: true, skipped: true });
    assert.equal(readCalled, false);

    const skippedDrive = await verifyR2UploadMagicBytesWithDeps(
      { fileId: driveId, fileNames: ["dokumen.pdf"], provider: "google_drive" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () => {
          readCalled = true;
          return null;
        },
        deleteR2Object: async () => {},
        deleteStorageRecord: async () => {},
      }
    );
    assert.deepEqual(skippedDrive, { ok: true, skipped: true });
    assert.equal(readCalled, false);
  });

  it("meloloskan objek R2 dengan header PDF dan PNG yang valid", async () => {
    const validPdf = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () => Buffer.from("%PDF-1.7\n1 0 obj\n"),
        deleteR2Object: async () => {
          assert.fail("Tidak boleh menghapus objek valid");
        },
        deleteStorageRecord: async () => {
          assert.fail("Tidak boleh menghapus StorageObject valid");
        },
      }
    );
    assert.deepEqual(validPdf, { ok: true, skipped: false });

    const validPng = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PngId, fileNames: ["foto.png"], provider: "r2" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () =>
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
        deleteR2Object: async () => {
          assert.fail("Tidak boleh menghapus PNG valid");
        },
        deleteStorageRecord: async () => {
          assert.fail("Tidak boleh menghapus StorageObject PNG valid");
        },
      }
    );
    assert.deepEqual(validPng, { ok: true, skipped: false });
  });

  it("menolak berkas spoofed atau kosong, lalu menghapus objek R2 dan catatan StorageObject", async () => {
    const deletedR2: string[] = [];
    const deletedDb: string[] = [];

    // HTML menyamar sebagai PDF (dan juga mencoba ganti nama menjadi .txt saat attach)
    const spoofed = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf", "catatan.txt"], provider: "r2" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () => Buffer.from("<html><body><script>alert(1)</script></body></html>"),
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );
    assert.equal(spoofed.ok, false);
    assert.deepEqual(deletedR2, [sampleR2PdfId]);
    assert.deepEqual(deletedDb, [sampleR2PdfId]);

    // Objek kosong 0 byte
    const emptyFile = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PngId, fileNames: ["foto.png"], provider: "r2" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () => Buffer.alloc(0),
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );
    assert.equal(emptyFile.ok, false);
    assert.deepEqual(deletedR2, [sampleR2PdfId, sampleR2PngId]);
    assert.deepEqual(deletedDb, [sampleR2PdfId, sampleR2PngId]);

    // Objek belum diunggah ke R2 (404 -> null)
    const missingDeletedDb: string[] = [];
    const missingObj = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        readHeadBytes: async () => null,
        deleteR2Object: async () => {},
        deleteStorageRecord: async (id) => {
          missingDeletedDb.push(id);
        },
      }
    );
    assert.equal(missingObj.ok, false);
    assert.deepEqual(missingDeletedDb, [sampleR2PdfId]);
  });
});

describe("w2-backend-guardrails: #14 schema URL AFCE & batas lampiran komentar", () => {
  it("menolak protokol berbahaya pada sapScreenshotPlaceholder di CreateAfceSchema dan UpdateAfceSchema", () => {
    const badCreate = CreateAfceSchema.safeParse({
      projectId: "prj-1",
      afceNumber: "AFCE-2026-01",
      value: 150_000_000,
      sapScreenshotPlaceholder: "javascript:alert(1)",
    });
    assert.equal(badCreate.success, false);

    const badHttpUpdate = UpdateAfceSchema.safeParse({
      sapScreenshotPlaceholder: "http://tidak-aman.example.com/bukti.pdf",
    });
    assert.equal(badHttpUpdate.success, false);

    const goodCreate = CreateAfceSchema.safeParse({
      projectId: "prj-1",
      afceNumber: "AFCE-2026-01",
      value: 150_000_000,
      sapScreenshotPlaceholder: "/api/files/r2_abc123/preview?name=afce.pdf",
    });
    assert.equal(goodCreate.success, true);

    const goodHttpsUpdate = UpdateAfceSchema.safeParse({
      sapScreenshotPlaceholder: "https://drive.google.com/file/d/abc/view",
    });
    assert.equal(goodHttpsUpdate.success, true);
  });

  it("membatasi lampiran komentar maksimal 10 berkas", () => {
    const makeAttachment = (idx: number) => ({
      source: "UPLOAD" as const,
      fileName: `lampiran-${idx}.pdf`,
      fileUrl: `/api/files/r2_file_${idx}/preview`,
    });

    const tenAttachments = AddCommentSchema.safeParse({
      projectId: "prj-1",
      content: "Berikut 10 lampiran progres",
      attachments: Array.from({ length: 10 }, (_, idx) => makeAttachment(idx)),
    });
    assert.equal(tenAttachments.success, true);

    const elevenAttachments = AddCommentSchema.safeParse({
      projectId: "prj-1",
      content: "Terlalu banyak lampiran",
      attachments: Array.from({ length: 11 }, (_, idx) => makeAttachment(idx)),
    });
    assert.equal(elevenAttachments.success, false);
  });
});

describe("w2-backend-guardrails: #15 hardening kata sandi default & clearDemoDataAction", () => {
  it("tidak pernah memakai kata sandi statis dan menghasilkan sandi acak kuat saat env kosong", () => {
    const explicit = resolveProvisionedUserPassword("SandiKuat#2026", "EnvPassword#2026");
    assert.deepEqual(explicit, { password: "SandiKuat#2026", isGenerated: false });

    const fromEnv = resolveProvisionedUserPassword("", "EnvPassword#2026");
    assert.deepEqual(fromEnv, { password: "EnvPassword#2026", isGenerated: false });

    const generatedA = resolveProvisionedUserPassword(undefined, undefined);
    const generatedB = resolveProvisionedUserPassword("   ", "   ");
    assert.equal(generatedA.isGenerated, true);
    assert.equal(generatedB.isGenerated, true);
    assert.ok(generatedA.password.length >= 20);
    assert.notEqual(generatedA.password, "wmtoolkit2026");
    assert.notEqual(generatedA.password, generatedB.password);
  });

  it("memblokir pembersihan data demo di produksi tanpa izin khusus dan tanpa frasa konfirmasi", () => {
    const blockedProd = evaluateClearDemoDataGuard({
      nodeEnv: "production",
      allowProdDemoReset: undefined,
      confirmationPhrase: CLEAR_DEMO_CONFIRMATION_PHRASE,
    });
    assert.equal(blockedProd.allowed, false);

    const blockedWrongPhrase = evaluateClearDemoDataGuard({
      nodeEnv: "development",
      allowProdDemoReset: undefined,
      confirmationPhrase: "hapus data demo",
    });
    assert.equal(blockedWrongPhrase.allowed, false);

    const blockedEmptyPhrase = evaluateClearDemoDataGuard({
      nodeEnv: "development",
      allowProdDemoReset: undefined,
      confirmationPhrase: undefined,
    });
    assert.equal(blockedEmptyPhrase.allowed, false);

    const allowedDev = evaluateClearDemoDataGuard({
      nodeEnv: "development",
      allowProdDemoReset: undefined,
      confirmationPhrase: CLEAR_DEMO_CONFIRMATION_PHRASE,
    });
    assert.deepEqual(allowedDev, { allowed: true });

    const allowedProdExplicit = evaluateClearDemoDataGuard({
      nodeEnv: "production",
      allowProdDemoReset: "true",
      confirmationPhrase: CLEAR_DEMO_CONFIRMATION_PHRASE,
    });
    assert.deepEqual(allowedProdExplicit, { allowed: true });
  });
});
