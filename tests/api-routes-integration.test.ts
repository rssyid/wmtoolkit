import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { NextRequest } from "next/server";
import type { SessionUser } from "@/server/auth-guard";
import { encodeR2FileId } from "@/server/cloudflare-r2";
import { handleHealthGet } from "@/server/api-handlers/health";
import {
  handleCronCheckDeadlinesGet,
  handleCronCheckDeadlinesPost,
} from "@/server/api-handlers/cron-check-deadlines";
import { handleUploadPost } from "@/server/api-handlers/upload";
import { handleUploadPresignPost } from "@/server/api-handlers/upload-presign";
import { handleFilePreviewGet } from "@/server/api-handlers/file-preview";
import { handleFileDownloadGet } from "@/server/api-handlers/file-download";
import { handleAuthPost } from "@/server/api-handlers/auth-route";

const ADMIN_USER: SessionUser = {
  id: "u-admin",
  name: "Admin Utama",
  email: "admin@wm.local",
  role: "ADMIN",
  assignedCompanyIds: [],
};

const PIC_USER: SessionUser = {
  id: "u-pic-a",
  name: "PIC Kebun A",
  email: "pic-a@wm.local",
  role: "PIC",
  assignedCompanyIds: ["cmp-a"],
};

const VIEWER_USER: SessionUser = {
  id: "u-viewer-a",
  name: "Viewer Kebun A",
  email: "viewer-a@wm.local",
  role: "VIEWER",
  assignedCompanyIds: ["cmp-a"],
};

const PROJECT_A_ACCESS = {
  id: "prj-a",
  name: "Normalisasi Parit Blok A",
  projectCode: "PRJ-A-001",
  picId: "u-pic-a",
  createdById: "u-pic-a",
  companyId: "cmp-a",
  locationId: "loc-a",
  locationIds: ["loc-a"],
  deletedAt: null,
  resolvedCompanyId: "cmp-a",
};

const VALID_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "utf8");
const SPOOFED_PDF_BYTES = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
const SAMPLE_R2_FILE_ID = encodeR2FileId("projects/PRJ-A-001/1700000000-aaaa1111-dokumen.pdf");
const SAMPLE_DRIVE_FILE_ID = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";

function createUploadRequest(file: File | null, projectId?: string): NextRequest {
  const form = new FormData();
  if (file) {
    form.append("file", file);
  }
  if (projectId !== undefined) {
    form.append("projectId", projectId);
  }
  return new NextRequest("http://localhost:3000/api/upload", {
    method: "POST",
    body: form,
  });
}

describe("API Route Integration: /api/health", () => {
  it("mengembalikan 200 sehat beserta header Server-Timing ketika database merespons", async () => {
    let pinged = false;
    const res = await handleHealthGet({
      pingDb: async () => {
        pinged = true;
        return [{ "?column?": 1 }];
      },
    });
    assert.equal(pinged, true);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("server-timing") || "", /^db_ping;dur=/);
    const body = (await res.json()) as { status: string };
    assert.deepEqual(body, { status: "sehat" });
  });

  it("mengembalikan 503 terganggu ketika koneksi database gagal", async () => {
    const res = await handleHealthGet({
      pingDb: async () => {
        throw new Error("ECONNREFUSED");
      },
    });
    assert.equal(res.status, 503);
    const body = (await res.json()) as { status: string };
    assert.deepEqual(body, { status: "terganggu" });
  });
});

describe("API Route Integration: /api/cron/check-deadlines", () => {
  function createMockCronDb() {
    const ewsUpdates: Array<{ ids: string[]; ewsStatus: string }> = [];
    const createdNotifications: Array<Record<string, unknown>> = [];
    const deletedPendingIds: string[] = [];

    const mockDb = {
      user: {
        findMany: async (args?: { where?: { role?: string } }) => {
          if (args?.where?.role === "ADMIN") {
            return [{ id: "u-admin" }];
          }
          if (args?.where?.role === "APPROVER") {
            return [
              { id: "u-approver-a", role: "APPROVER", assignedCompanyIds: ["cmp-a"] },
              { id: "u-approver-b", role: "APPROVER", assignedCompanyIds: ["cmp-b"] },
            ];
          }
          return [
            { id: "u-admin" },
            { id: "u-pic-a" },
            { id: "u-approver-a" },
            { id: "u-approver-b" },
          ];
        },
      },
      estateLocation: {
        findMany: async () => [],
      },
      storageObject: {
        findMany: async () => [
          { id: "so-stale-1", fileId: SAMPLE_R2_FILE_ID },
        ],
        deleteMany: async (args: { where: { id: { in: string[] } } }) => {
          deletedPendingIds.push(...args.where.id.in);
          return { count: args.where.id.in.length };
        },
      },
      project: {
        findMany: async () => [
          {
            id: "prj-overdue",
            projectCode: "PRJ-OVD",
            name: "Tanggul Terlambat",
            targetEndDate: new Date("2026-05-01T00:00:00.000Z"),
            scheduleVarianceDays: 10,
            ewsStatus: "Normal",
            picId: "u-pic-a",
          },
          {
            id: "prj-soon",
            projectCode: "PRJ-H3",
            name: "Pintu Air H-2",
            targetEndDate: new Date("2026-05-12T00:00:00.000Z"),
            scheduleVarianceDays: 0,
            ewsStatus: "Normal",
            picId: "u-pic-a",
          },
        ],
        updateMany: async (args: { where: { id: { in: string[] } }; data: { ewsStatus: string } }) => {
          ewsUpdates.push({ ids: args.where.id.in, ewsStatus: args.data.ewsStatus });
          return { count: args.where.id.in.length };
        },
      },
      afce: {
        findMany: async () => [
          {
            id: "afce-1",
            afceNumber: "AFCE-2026-001",
            projectId: "prj-soon",
            currentLevel: 2,
            currentApproverRole: "Regional Head",
            project: {
              id: "prj-soon",
              projectCode: "PRJ-H3",
              name: "Pintu Air H-2",
              picId: "u-pic-a",
              status: "IN_PROGRESS",
              companyId: "cmp-a",
              locationId: "loc-a",
              locationIds: ["loc-a"],
              deletedAt: null,
            },
          },
          {
            id: "afce-completed-ignored",
            afceNumber: "AFCE-2026-002",
            projectId: "prj-done",
            currentLevel: 1,
            currentApproverRole: "Water Management",
            project: {
              id: "prj-done",
              projectCode: "PRJ-DONE",
              name: "Proyek Selesai",
              picId: "u-pic-a",
              status: "COMPLETED",
              companyId: "cmp-a",
              locationId: "loc-a",
              locationIds: ["loc-a"],
              deletedAt: null,
            },
          },
        ],
      },
      purchaseRequisition: {
        findMany: async () => [
          {
            id: "pr-1",
            prNumber: "PR-2026-01",
            projectId: "prj-soon",
            poDeadlineDate: new Date("2026-05-09T00:00:00.000Z"),
            project: {
              id: "prj-soon",
              projectCode: "PRJ-H3",
              name: "Pintu Air H-2",
              picId: "u-pic-a",
              status: "IN_PROGRESS",
              deletedAt: null,
            },
            purchaseOrders: [],
          },
        ],
      },
      purchaseOrder: {
        findMany: async () => [
          {
            id: "po-1",
            poNumber: "PO-2026-01",
            projectId: "prj-soon",
            receiptProgressPercent: 50,
            materialDeadlineDate: new Date("2026-05-11T00:00:00.000Z"),
            project: {
              id: "prj-soon",
              projectCode: "PRJ-H3",
              name: "Pintu Air H-2",
              picId: "u-pic-a",
              status: "IN_PROGRESS",
              deletedAt: null,
            },
          },
          {
            id: "po-complete-ignored",
            poNumber: "PO-2026-02",
            projectId: "prj-soon",
            receiptProgressPercent: 100,
            materialDeadlineDate: new Date("2026-05-11T00:00:00.000Z"),
            project: {
              id: "prj-soon",
              projectCode: "PRJ-H3",
              name: "Pintu Air H-2",
              picId: "u-pic-a",
              status: "IN_PROGRESS",
              deletedAt: null,
            },
          },
        ],
      },
      notificationSetting: {
        findMany: async () => [],
      },
      notification: {
        findMany: async () => [],
        createMany: async (args: { data: Array<Record<string, unknown>> }) => {
          createdNotifications.push(...args.data);
          return { count: args.data.length };
        },
      },
    };

    return { mockDb, ewsUpdates, createdNotifications, deletedPendingIds };
  }

  it("menolak GET tanpa Bearer CRON_SECRET atau token salah dengan 401", async () => {
    const reqNoAuth = new NextRequest("http://localhost:3000/api/cron/check-deadlines", {
      method: "GET",
    });
    const res1 = await handleCronCheckDeadlinesGet(reqNoAuth, {
      cronSecret: "secret-rahasia-123",
      getCurrentUser: async () => ADMIN_USER,
    });
    assert.equal(res1.status, 401);

    const reqWrong = new NextRequest("http://localhost:3000/api/cron/check-deadlines", {
      method: "GET",
      headers: { authorization: "Bearer token-keliru" },
    });
    const res2 = await handleCronCheckDeadlinesGet(reqWrong, {
      cronSecret: "secret-rahasia-123",
      getCurrentUser: async () => ADMIN_USER,
    });
    assert.equal(res2.status, 401);
  });

  it("menjalankan pemeriksaan tenggat pada GET 200 dengan Bearer CRON_SECRET valid", async () => {
    const { mockDb, ewsUpdates, createdNotifications, deletedPendingIds } = createMockCronDb();
    const physicallyDeletedFiles: string[] = [];
    const req = new NextRequest("http://localhost:3000/api/cron/check-deadlines", {
      method: "GET",
      headers: { authorization: "Bearer cron-token-valid" },
    });

    const res = await handleCronCheckDeadlinesGet(req, {
      cronSecret: "cron-token-valid",
      now: () => new Date("2026-05-10T03:00:00.000Z"),
      getDb: async () => mockDb as unknown as typeof import("@/server/db").db,
      isStorageConfigured: () => true,
      deleteFileFromStorage: async (fileId) => {
        physicallyDeletedFiles.push(fileId);
      },
    });

    assert.equal(res.status, 200);
    assert.match(res.headers.get("server-timing") || "", /^cron_check_deadlines;dur=/);
    const body = (await res.json()) as {
      success: boolean;
      summary: {
        checkedProjects: number;
        syncedEwsProjects: number;
        checkedPendingAfces: number;
        checkedUpcomingDeadlines: number;
        checkedPrDeadlines: number;
        checkedPoDeadlines: number;
        cleanedPendingStorageObjects: number;
        newNotificationsCreated: number;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.summary.checkedProjects, 2);
    assert.equal(body.summary.syncedEwsProjects, 2);
    assert.equal(body.summary.checkedPendingAfces, 1);
    assert.equal(body.summary.checkedUpcomingDeadlines, 1);
    assert.equal(body.summary.checkedPrDeadlines, 1);
    assert.equal(body.summary.checkedPoDeadlines, 1);
    assert.equal(body.summary.cleanedPendingStorageObjects, 1);
    assert.deepEqual(deletedPendingIds, ["so-stale-1"]);
    assert.deepEqual(physicallyDeletedFiles, [SAMPLE_R2_FILE_ID]);
    assert.ok(body.summary.newNotificationsCreated >= 5);
    assert.equal(ewsUpdates.some((u) => u.ewsStatus === "Critical" && u.ids.includes("prj-overdue")), true);
    assert.equal(ewsUpdates.some((u) => u.ewsStatus === "Warning" && u.ids.includes("prj-soon")), true);
    assert.equal(createdNotifications.length, body.summary.newNotificationsCreated);

    // Proyek H-3 dengan variance 0 tidak boleh mendapat notifikasi palsu LATE_PROJECT "+0 hari"
    const falseLateForSoon = createdNotifications.some(
      (n) =>
        n.projectId === "prj-soon" &&
        n.type === "LATE_PROJECT" &&
        String(n.title || "").startsWith("Peringatan keterlambatan:")
    );
    assert.equal(falseLateForSoon, false);

    // Notifikasi AFCE PENDING_APPROVAL dikirim ke PIC dan Approver PT terkait, bukan Approver PT lain
    const afceNotifs = createdNotifications.filter((n) => n.type === "PENDING_APPROVAL");
    const afceRecipients = afceNotifs.map((n) => n.userId);
    assert.equal(afceRecipients.includes("u-pic-a"), true);
    assert.equal(afceRecipients.includes("u-approver-a"), true);
    assert.equal(afceRecipients.includes("u-approver-b"), false);
  });

  it("menolak POST untuk non-Admin tanpa secret (401) dan mengizinkan sesi Admin (200)", async () => {
    const { mockDb } = createMockCronDb();
    const req = new NextRequest("http://localhost:3000/api/cron/check-deadlines", {
      method: "POST",
    });

    const denied = await handleCronCheckDeadlinesPost(req, {
      cronSecret: "cron-token-valid",
      getCurrentUser: async () => PIC_USER,
      getDb: async () => mockDb as unknown as typeof import("@/server/db").db,
    });
    assert.equal(denied.status, 401);

    const allowed = await handleCronCheckDeadlinesPost(req, {
      cronSecret: "cron-token-valid",
      now: () => new Date("2026-05-10T03:00:00.000Z"),
      getCurrentUser: async () => ADMIN_USER,
      getDb: async () => mockDb as unknown as typeof import("@/server/db").db,
    });
    assert.equal(allowed.status, 200);
  });
});

describe("API Route Integration: /api/upload", () => {
  it("menolak 401 tanpa sesi, 403 untuk VIEWER, 429 saat rate limit, dan 503 saat storage belum dikonfigurasi", async () => {
    const file = new File([VALID_PDF_BYTES], "ba-survey.pdf", { type: "application/pdf" });

    const r401 = await handleUploadPost(createUploadRequest(file, "prj-a"), {
      getCurrentUser: async () => null,
    });
    assert.equal(r401.status, 401);

    const r403 = await handleUploadPost(createUploadRequest(file, "prj-a"), {
      getCurrentUser: async () => VIEWER_USER,
    });
    assert.equal(r403.status, 403);

    const r429 = await handleUploadPost(createUploadRequest(file, "prj-a"), {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 45,
        resetAt: Date.now() + 45000,
      }),
    });
    assert.equal(r429.status, 429);
    assert.equal(r429.headers.get("retry-after"), "45");

    const r503 = await handleUploadPost(createUploadRequest(file, "prj-a"), {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => false,
    });
    assert.equal(r503.status, 503);
  });

  it("memvalidasi berkas kosong, non-Admin tanpa projectId, proyek lintas-PT, dan magic bytes palsu", async () => {
    const baseDeps = {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
      requireProjectApproveAccess: async () => PROJECT_A_ACCESS,
    };

    const rMissing = await handleUploadPost(createUploadRequest(null, "prj-a"), baseDeps);
    assert.equal(rMissing.status, 400);

    const validFile = new File([VALID_PDF_BYTES], "laporan.pdf", { type: "application/pdf" });
    const rNoProject = await handleUploadPost(createUploadRequest(validFile), baseDeps);
    assert.equal(rNoProject.status, 400);

    const rCrossPt = await handleUploadPost(createUploadRequest(validFile, "prj-b"), {
      ...baseDeps,
      requireProjectApproveAccess: async () => {
        throw new Error("FORBIDDEN: Akun Anda belum memiliki akses ke perusahaan (PT) proyek ini.");
      },
    });
    assert.equal(rCrossPt.status, 403);

    const spoofedFile = new File([SPOOFED_PDF_BYTES], "palsu.pdf", { type: "application/pdf" });
    const rSpoofed = await handleUploadPost(createUploadRequest(spoofedFile, "prj-a"), baseDeps);
    assert.equal(rSpoofed.status, 400);
  });

  it("mengunggah berkas PDF valid ke R2 (200) dan melakukan rollback saat pencatatan StorageObject gagal", async () => {
    const registered: Array<Record<string, unknown>> = [];
    const deletedIds: string[] = [];
    const validFile = new File([VALID_PDF_BYTES], "afce-sap.pdf", { type: "application/pdf" });

    const okRes = await handleUploadPost(createUploadRequest(validFile, "prj-a"), {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
      getActiveStorageProvider: () => "r2",
      requireProjectApproveAccess: async () => PROJECT_A_ACCESS,
      uploadBufferToR2: async () => ({
        fileId: SAMPLE_R2_FILE_ID,
        objectKey: "projects/PRJ-A-001/1700000000-aaaa1111-dokumen.pdf",
        fileName: "afce-sap.pdf",
        mimeType: "application/pdf",
        sizeBytes: VALID_PDF_BYTES.length,
        fileSize: "40 B",
        folderName: "PRJ-A-001",
        provider: "r2",
        webViewLink: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
        webContentLink: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        downloadUrl: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        previewUrl: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
      }),
      registerStorageObject: async (input) => {
        registered.push(input as unknown as Record<string, unknown>);
      },
      deleteFileFromStorage: async (fileId) => {
        deletedIds.push(fileId);
      },
    });

    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as { success: boolean; data: { fileId: string; uploaderName: string } };
    assert.equal(okBody.success, true);
    assert.equal(okBody.data.fileId, SAMPLE_R2_FILE_ID);
    assert.equal(okBody.data.uploaderName, PIC_USER.name);
    assert.equal(registered.length, 1);
    assert.equal(registered[0].status, "VERIFIED");
    assert.ok(registered[0].verifiedAt instanceof Date);
    assert.equal(deletedIds.length, 0);

    const validFile2 = new File([VALID_PDF_BYTES], "afce-sap.pdf", { type: "application/pdf" });
    const failRes = await handleUploadPost(createUploadRequest(validFile2, "prj-a"), {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
      getActiveStorageProvider: () => "r2",
      requireProjectApproveAccess: async () => PROJECT_A_ACCESS,
      uploadBufferToR2: async () => ({
        fileId: SAMPLE_R2_FILE_ID,
        objectKey: "projects/PRJ-A-001/1700000000-aaaa1111-dokumen.pdf",
        fileName: "afce-sap.pdf",
        mimeType: "application/pdf",
        sizeBytes: VALID_PDF_BYTES.length,
        fileSize: "40 B",
        folderName: "PRJ-A-001",
        provider: "r2",
        webViewLink: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
        webContentLink: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        downloadUrl: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        previewUrl: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
      }),
      registerStorageObject: async () => {
        throw new Error("DB write failed");
      },
      deleteFileFromStorage: async (fileId) => {
        deletedIds.push(fileId);
      },
    });

    assert.equal(failRes.status, 500);
    assert.deepEqual(deletedIds, [SAMPLE_R2_FILE_ID]);
  });
});

describe("API Route Integration: /api/upload/presign", () => {
  function createPresignReq(payload: unknown): NextRequest {
    return new NextRequest("http://localhost:3000/api/upload/presign", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  it("menolak 401/403/400 untuk sesi tidak valid, Viewer, payload buruk, dan non-Admin tanpa projectId", async () => {
    const r401 = await handleUploadPresignPost(
      createPresignReq({ fileName: "dok.pdf", mimeType: "application/pdf", size: 1200, projectId: "prj-a" }),
      { getCurrentUser: async () => null }
    );
    assert.equal(r401.status, 401);

    const r403 = await handleUploadPresignPost(
      createPresignReq({ fileName: "dok.pdf", mimeType: "application/pdf", size: 1200, projectId: "prj-a" }),
      { getCurrentUser: async () => VIEWER_USER }
    );
    assert.equal(r403.status, 403);

    const r400BadBody = await handleUploadPresignPost(createPresignReq({ fileName: 123 }), {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
    });
    assert.equal(r400BadBody.status, 400);

    const r400NoProject = await handleUploadPresignPost(
      createPresignReq({ fileName: "dok.pdf", mimeType: "application/pdf", size: 1200 }),
      {
        getCurrentUser: async () => PIC_USER,
        checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
        isStorageConfigured: () => true,
      }
    );
    assert.equal(r400NoProject.status, 400);
  });

  it("mengembalikan mode server_proxy untuk Google Drive dan mode r2_presigned + registrasi StorageObject untuk R2", async () => {
    const req = createPresignReq({
      fileName: "gambar-kerja.pdf",
      mimeType: "application/pdf",
      size: 2048,
      projectId: "prj-a",
    });

    const driveRes = await handleUploadPresignPost(req, {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
      getActiveStorageProvider: () => "google_drive",
      requireProjectApproveAccess: async () => PROJECT_A_ACCESS,
    });
    assert.equal(driveRes.status, 200);
    const driveBody = (await driveRes.json()) as { success: boolean; mode: string };
    assert.deepEqual(driveBody, { success: true, mode: "server_proxy" });

    const registered: Array<Record<string, unknown>> = [];
    const r2Req = createPresignReq({
      fileName: "gambar-kerja.pdf",
      mimeType: "application/pdf",
      size: 2048,
      projectId: "prj-a",
    });
    const r2Res = await handleUploadPresignPost(r2Req, {
      getCurrentUser: async () => PIC_USER,
      checkRateLimit: async () => ({ allowed: true, remaining: 29, retryAfterSeconds: 1, resetAt: Date.now() + 1000 }),
      isStorageConfigured: () => true,
      getActiveStorageProvider: () => "r2",
      requireProjectApproveAccess: async () => PROJECT_A_ACCESS,
      createR2PresignedUpload: async () => ({
        uploadUrl: "https://r2.example.invalid/put-signed",
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        expiresInSeconds: 300,
        fileId: SAMPLE_R2_FILE_ID,
        objectKey: "projects/PRJ-A-001/1700000000-aaaa1111-dokumen.pdf",
        fileName: "gambar-kerja.pdf",
        mimeType: "application/pdf",
        sizeBytes: 2048,
        fileSize: "2.0 KB",
        folderName: "PRJ-A-001",
        provider: "r2",
        webViewLink: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
        webContentLink: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        downloadUrl: `/api/files/${SAMPLE_R2_FILE_ID}/download`,
        previewUrl: `/api/files/${SAMPLE_R2_FILE_ID}/preview`,
      }),
      registerStorageObject: async (input) => {
        registered.push(input as unknown as Record<string, unknown>);
      },
    });

    assert.equal(r2Res.status, 200);
    const r2Body = (await r2Res.json()) as {
      success: boolean;
      mode: string;
      data: { uploadUrl: string; fileId: string; uploaderName: string };
    };
    assert.equal(r2Body.success, true);
    assert.equal(r2Body.mode, "r2_presigned");
    assert.equal(r2Body.data.fileId, SAMPLE_R2_FILE_ID);
    assert.equal(r2Body.data.uploaderName, PIC_USER.name);
    assert.equal(registered.length, 1);
    assert.equal(registered[0].projectId, "prj-a");
    assert.equal(registered[0].status, "PENDING");
    assert.equal(registered[0].verifiedAt, null);
  });
});

describe("API Route Integration: /api/files/[fileId]/preview", () => {
  it("menangani 401 tanpa sesi, 400 fileId tidak valid, dan 403 akses berkas ditolak", async () => {
    const req = new NextRequest(`http://localhost:3000/api/files/${SAMPLE_R2_FILE_ID}/preview`);

    const r401 = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      { getCurrentUser: async () => null }
    );
    assert.equal(r401.status, 401);

    const r400 = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: "bad" }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
      }
    );
    assert.equal(r400.status, 400);

    const r403 = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: false }),
      }
    );
    assert.equal(r403.status, 403);

    const r403Pending = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({
          allowed: false,
          reason: "PENDING_VERIFICATION",
        }),
      }
    );
    assert.equal(r403Pending.status, 403);
    const pendingBody = (await r403Pending.json()) as { error: string };
    assert.match(pendingBody.error, /belum selesai diverifikasi/i);
  });

  it("mengembalikan 304 Not Modified ketika If-None-Match cocok dengan ETag objek R2", async () => {
    const req = new NextRequest(`http://localhost:3000/api/files/${SAMPLE_R2_FILE_ID}/preview`, {
      headers: { "if-none-match": '"etag-abc-123"' },
    });

    const r304 = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true, fileName: "dokumen.pdf" }),
        isR2Configured: () => true,
        getR2ObjectHead: async () => ({
          name: "dokumen.pdf",
          mimeType: "application/pdf",
          size: 40,
          etag: '"etag-abc-123"',
        }),
      }
    );

    assert.equal(r304.status, 304);
    assert.equal(r304.headers.get("etag"), '"etag-abc-123"');
    assert.equal(r304.headers.get("vary"), "Cookie");
    assert.match(r304.headers.get("server-timing") || "", /^r2_head_etag;dur=/);
  });

  it("mengembalikan 200 inline dengan header CSP sandbox untuk PDF dan memaksa attachment untuk MIME berbahaya", async () => {
    const req = new NextRequest(`http://localhost:3000/api/files/${SAMPLE_R2_FILE_ID}/preview`);

    const pdfRes = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true, fileName: "dokumen.pdf" }),
        isR2Configured: () => true,
        downloadFileFromStorage: async () => ({
          name: "dokumen.pdf",
          mimeType: "application/pdf",
          size: VALID_PDF_BYTES.length,
          etag: '"etag-pdf-1"',
          stream: Readable.from([VALID_PDF_BYTES]),
        }),
      }
    );

    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    assert.match(pdfRes.headers.get("content-disposition") || "", /^inline;/);
    assert.equal(pdfRes.headers.get("x-content-type-options"), "nosniff");
    assert.match(pdfRes.headers.get("content-security-policy") || "", /sandbox/);
    const bodyText = await pdfRes.text();
    assert.match(bodyText, /%PDF-1\.4/);

    const htmlRes = await handleFilePreviewGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true, fileName: "berbahaya.html" }),
        isR2Configured: () => true,
        downloadFileFromStorage: async () => ({
          name: "berbahaya.html",
          mimeType: "text/html",
          size: 10,
          stream: Readable.from([Buffer.from("<b>xss</b>")]),
        }),
      }
    );
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get("content-type"), "application/octet-stream");
    assert.match(htmlRes.headers.get("content-disposition") || "", /^attachment;/);
  });
});

describe("API Route Integration: /api/files/[fileId]/download", () => {
  it("menangani 401, 400, 403, redirect 307 ke presigned URL R2, dan fallback stream 200", async () => {
    const req = new NextRequest(`http://localhost:3000/api/files/${SAMPLE_R2_FILE_ID}/download`);

    const r401 = await handleFileDownloadGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      { getCurrentUser: async () => null }
    );
    assert.equal(r401.status, 401);

    const r400 = await handleFileDownloadGet(
      req,
      { params: Promise.resolve({ fileId: "!!!" }) },
      { getCurrentUser: async () => PIC_USER, isStorageConfigured: () => true }
    );
    assert.equal(r400.status, 400);

    const r403 = await handleFileDownloadGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: false }),
      }
    );
    assert.equal(r403.status, 403);

    const r403Pending = await handleFileDownloadGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({
          allowed: false,
          reason: "PENDING_VERIFICATION",
        }),
      }
    );
    assert.equal(r403Pending.status, 403);
    const pendingDownloadBody = (await r403Pending.json()) as { error: string };
    assert.match(pendingDownloadBody.error, /belum selesai diverifikasi/i);

    // Query ?name= tidak boleh dipakai untuk menipu nama berkas saat access.fileName kosong
    let presignedTargetName = "";
    const reqSpoofedName = new NextRequest(
      `http://localhost:3000/api/files/${SAMPLE_R2_FILE_ID}/download?name=palsu.exe`
    );
    const r307FallbackName = await handleFileDownloadGet(
      reqSpoofedName,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true }),
        isR2Configured: () => true,
        createR2PresignedDownloadUrl: async (args) => {
          presignedTargetName = args.fileName;
          return "https://r2.example.invalid/get-signed?sig=fallback";
        },
      }
    );
    assert.equal(r307FallbackName.status, 307);
    assert.equal(presignedTargetName, "dokumen.pdf");

    const r307 = await handleFileDownloadGet(
      req,
      { params: Promise.resolve({ fileId: SAMPLE_R2_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true, fileName: "bast-jasa.pdf" }),
        isR2Configured: () => true,
        createR2PresignedDownloadUrl: async () => "https://r2.example.invalid/get-signed?sig=ok",
      }
    );
    assert.equal(r307.status, 307);
    assert.equal(r307.headers.get("location"), "https://r2.example.invalid/get-signed?sig=ok");
    assert.equal(r307.headers.get("cache-control"), "private, no-store");
    assert.equal(r307.headers.get("vary"), "Cookie");

    const driveReq = new NextRequest(`http://localhost:3000/api/files/${SAMPLE_DRIVE_FILE_ID}/download`);
    const r200 = await handleFileDownloadGet(
      driveReq,
      { params: Promise.resolve({ fileId: SAMPLE_DRIVE_FILE_ID }) },
      {
        getCurrentUser: async () => PIC_USER,
        isStorageConfigured: () => true,
        authorizeStorageFileAccess: async () => ({ allowed: true, fileName: "drive-doc.pdf" }),
        isR2Configured: () => false,
        downloadFileFromStorage: async () => ({
          name: "drive-doc.pdf",
          mimeType: "application/pdf",
          size: VALID_PDF_BYTES.length,
          stream: Readable.from([VALID_PDF_BYTES]),
        }),
      }
    );
    assert.equal(r200.status, 200);
    assert.match(r200.headers.get("content-disposition") || "", /^attachment; filename="drive-doc\.pdf"/);
  });
});

describe("API Route Integration: /api/auth/[...nextauth]", () => {
  it("meneruskan POST /callback/credentials ke NextAuth bila masih di bawah batas rate limit", async () => {
    let forwarded = false;
    let checkedKey = "";
    const req = new NextRequest("http://localhost:3000/api/auth/callback/credentials", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });

    const res = await handleAuthPost(req, {
      extractClientIp: () => "203.0.113.10",
      checkRateLimit: async (key) => {
        checkedKey = key;
        return { allowed: true, remaining: 29, retryAfterSeconds: 60, resetAt: Date.now() + 60000 };
      },
      nextAuthPost: async () => {
        forwarded = true;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    assert.equal(checkedKey, "login:ip:203.0.113.10");
    assert.equal(forwarded, true);
    assert.equal(res.status, 200);
  });

  it("memblokir POST /callback/credentials dengan 429 + Retry-After saat rate limit tercapai", async () => {
    let forwarded = false;
    const req = new NextRequest("http://localhost:3000/api/auth/callback/credentials", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.99" },
    });

    const res = await handleAuthPost(req, {
      extractClientIp: () => "203.0.113.99",
      checkRateLimit: async () => ({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 120,
        resetAt: Date.now() + 120000,
      }),
      nextAuthPost: async () => {
        forwarded = true;
        return new Response(null, { status: 200 });
      },
    });

    assert.equal(forwarded, false);
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("retry-after"), "120");
  });

  it("tidak memicu rate limiter credentials pada rute auth lain seperti /signout", async () => {
    let rateLimitCalled = false;
    let forwarded = false;
    const req = new NextRequest("http://localhost:3000/api/auth/signout", {
      method: "POST",
    });

    const res = await handleAuthPost(req, {
      checkRateLimit: async () => {
        rateLimitCalled = true;
        return { allowed: false, remaining: 0, retryAfterSeconds: 60, resetAt: Date.now() + 60000 };
      },
      nextAuthPost: async () => {
        forwarded = true;
        return new Response(null, { status: 200 });
      },
    });

    assert.equal(rateLimitCalled, false);
    assert.equal(forwarded, true);
    assert.equal(res.status, 200);
  });
});
