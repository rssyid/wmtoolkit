import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";
import { encodeR2FileId } from "@/server/cloudflare-r2";
import { verifyR2UploadMagicBytesWithDeps } from "@/server/document-attachments";
import { handleUploadPost } from "@/server/api-handlers/upload";
import { mapMasterDataPayload } from "@/server/state/mappers";
import type { SessionUser } from "@/server/auth-guard";
import { toNullableDate } from "@/server/actions/projects/shared";
import {
  resolveProjectApproverUserIdsTx,
  safeSendTargetedNotificationTx,
} from "@/server/actions/shared-notifications";
import { defaultGetCurrentUser } from "@/server/api-handlers/shared";

type MockDbModel = Record<string, (...args: unknown[]) => Promise<unknown>>;
interface MockDbShape {
  $queryRaw: (...args: unknown[]) => Promise<unknown>;
  $transaction: (fn: (tx: MockDbShape) => Promise<unknown>) => Promise<unknown>;
  [model: string]: unknown;
}

let activeMockDb: MockDbShape;

const dbProxy: MockDbShape = new Proxy({} as MockDbShape, {
  get(_target, prop) {
    if (prop === "$transaction") {
      return (fn: (tx: MockDbShape) => Promise<unknown>) =>
        activeMockDb.$transaction ? activeMockDb.$transaction(fn) : fn(dbProxy);
    }
    if (prop === "$queryRaw") {
      return (...args: unknown[]) => activeMockDb.$queryRaw(...args);
    }
    const model = activeMockDb[String(prop)] as MockDbModel | undefined;
    return model ?? {};
  },
});

const globalForPrisma = globalThis as unknown as { prisma?: unknown };
const previousGlobalPrisma = globalForPrisma.prisma;
const previousTestAuthUserId = process.env.TEST_AUTH_USER_ID;

let addMasterDataLocationAction: typeof import("@/server/actions/master-data").addMasterDataLocationAction;
let updateMasterDataLocationAction: typeof import("@/server/actions/master-data").updateMasterDataLocationAction;
let addMasterDataBlockAction: typeof import("@/server/actions/master-data").addMasterDataBlockAction;
let updateMasterDataBlockAction: typeof import("@/server/actions/master-data").updateMasterDataBlockAction;
let loadAuditLogsPage: typeof import("@/server/state/slices").loadAuditLogsPage;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({
    addMasterDataLocationAction,
    updateMasterDataLocationAction,
    addMasterDataBlockAction,
    updateMasterDataBlockAction,
  } = await import("@/server/actions/master-data"));
  ({ loadAuditLogsPage } = await import("@/server/state/slices"));
});

after(() => {
  globalForPrisma.prisma = previousGlobalPrisma;
  if (previousTestAuthUserId === undefined) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = previousTestAuthUserId;
  }
});

const ADMIN_USER = {
  id: "u-admin",
  name: "Admin Utama",
  email: "admin@wm.local",
  role: "ADMIN" as const,
  jabatan: "Administrator",
  estateName: null,
  assignedCompanyIds: [],
  isActive: true,
  sessionVersion: 1,
};

const PIC_SESSION: SessionUser = {
  id: "u-pic-a",
  name: "PIC Kebun A",
  email: "pic-a@wm.local",
  role: "PIC",
  assignedCompanyIds: ["cmp-a"],
};

function createBaseMockDb(
  overrides: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {},
  queryRawOverride?: (...args: unknown[]) => Promise<unknown>
): MockDbShape {
  const base: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {
    user: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id === ADMIN_USER.id ? ADMIN_USER : null;
      },
    },
    region: {
      findUnique: async () => null,
    },
    company: {
      findUnique: async () => null,
    },
    estateLocation: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async (args: unknown) => ({
        id: "loc-created-1",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: "loc-1",
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    estateBlock: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async (args: unknown) => ({
        id: "blk-created-1",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: "blk-1",
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    auditLog: {
      count: async () => 0,
      findMany: async () => [],
      create: async () => ({ id: "audit-1" }),
    },
  };

  for (const [modelName, methods] of Object.entries(overrides)) {
    base[modelName] = { ...(base[modelName] || {}), ...methods };
  }

  return {
    $queryRaw: queryRawOverride ?? (async () => [{ cnt: 0 }]),
    $transaction: async (fn: (tx: MockDbShape) => Promise<unknown>) => fn(dbProxy),
    ...base,
  };
}

beforeEach(() => {
  process.env.TEST_AUTH_USER_ID = "u-admin";
  activeMockDb = createBaseMockDb();
});

describe("w2-be-perf-sec [BE-10]: validasi ukuran HeadObject R2 & content-length upload", () => {
  const sampleR2PdfId = encodeR2FileId("projects/PRJ-01/1700000000-abcd1234-dokumen.pdf");

  it("menolak objek R2 yang melebihi MAX_UPLOAD_BYTES dan menghapusnya best-effort", async () => {
    const deletedR2: string[] = [];
    const deletedDb: string[] = [];
    let readHeadCalled = false;

    const oversizedRes = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        headR2Object: async () => ({ contentLength: MAX_UPLOAD_BYTES + 1, size: MAX_UPLOAD_BYTES + 1 }),
        readHeadBytes: async () => {
          readHeadCalled = true;
          return Buffer.from("%PDF-1.7");
        },
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );

    assert.equal(oversizedRes.ok, false);
    assert.equal(readHeadCalled, false);
    assert.deepEqual(deletedR2, [sampleR2PdfId]);
    assert.deepEqual(deletedDb, [sampleR2PdfId]);
  });

  it("menangani headR2Object null, 0 byte, error sementara, serta objek valid", async () => {
    const deletedR2: string[] = [];
    const deletedDb: string[] = [];

    const missingRes = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        headR2Object: async () => null,
        readHeadBytes: async () => Buffer.from("%PDF-1.7"),
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );
    assert.equal(missingRes.ok, false);
    assert.equal(deletedR2.length, 0);
    assert.deepEqual(deletedDb, [sampleR2PdfId]);

    const emptySizeRes = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        headR2Object: async () => ({ contentLength: 0, size: 0 }),
        readHeadBytes: async () => Buffer.from("%PDF-1.7"),
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );
    assert.equal(emptySizeRes.ok, false);
    assert.deepEqual(deletedR2, [sampleR2PdfId]);
    assert.deepEqual(deletedDb, [sampleR2PdfId, sampleR2PdfId]);

    const transientErrRes = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        headR2Object: async () => {
          throw new Error("R2 timeout");
        },
        readHeadBytes: async () => Buffer.from("%PDF-1.7"),
        deleteR2Object: async (id) => {
          deletedR2.push(id);
        },
        deleteStorageRecord: async (id) => {
          deletedDb.push(id);
        },
      }
    );
    assert.equal(transientErrRes.ok, false);
    assert.equal(deletedR2.length, 1);
    assert.equal(deletedDb.length, 2);

    const validRes = await verifyR2UploadMagicBytesWithDeps(
      { fileId: sampleR2PdfId, fileNames: ["dokumen.pdf"], provider: "r2" },
      {
        isR2Configured: () => true,
        headR2Object: async () => ({ contentLength: 2048, size: 2048 }),
        readHeadBytes: async () => Buffer.from("%PDF-1.7\n"),
        deleteR2Object: async () => {
          assert.fail("Tidak boleh menghapus objek valid");
        },
        deleteStorageRecord: async () => {
          assert.fail("Tidak boleh menghapus record valid");
        },
      }
    );
    assert.deepEqual(validRes, { ok: true, skipped: false });
  });

  it("menolak lebih awal dengan HTTP 413 di /api/upload sebelum req.formData() saat content-length melebihi batas", async () => {
    let formDataCalled = false;
    const req = new NextRequest("http://localhost:3000/api/upload", {
      method: "POST",
      headers: {
        "content-length": String(MAX_UPLOAD_BYTES + 256 * 1024),
        "content-type": "multipart/form-data; boundary=----test",
      },
      body: "placeholder",
    });
    Object.defineProperty(req, "formData", {
      value: async () => {
        formDataCalled = true;
        return new FormData();
      },
    });

    const res = await handleUploadPost(req, {
      getCurrentUser: async () => PIC_SESSION,
      checkRateLimit: async () => ({
        allowed: true,
        remaining: 29,
        retryAfterSeconds: 1,
        resetAt: Date.now() + 1000,
      }),
      isStorageConfigured: () => true,
    });

    assert.equal(res.status, 413);
    assert.equal(formDataCalled, false);
  });
});

describe("w2-be-perf-sec [BE-11]: optimasi payload avatarUrl hidrasi awal", () => {
  it("menghapus data URI avatarUrl base64 > 8192 milik pengguna lain sambil menjaga avatar profil sendiri dan preset pendek", () => {
    const largeDataUri = `data:image/png;base64,${"A".repeat(9000)}`;
    const smallDataUri = `data:image/png;base64,${"B".repeat(200)}`;
    const presetUrl = "https://api.dicebear.com/9.x/initials/svg?seed=User";

    const mapped = mapMasterDataPayload({
      regions: [],
      companies: [],
      locations: [],
      blocks: [],
      materials: [],
      suppliers: [],
      users: [
        {
          id: "u-self",
          name: "Diri Sendiri",
          email: "self@wm.local",
          role: "PIC",
          assignedCompanyIds: ["pt-1"],
          avatarUrl: largeDataUri,
          isActive: true,
          updatedAt: "2026-06-01",
        },
        {
          id: "u-other-large",
          name: "Pengguna Lain Besar",
          email: "other1@wm.local",
          role: "PIC",
          assignedCompanyIds: ["pt-1"],
          avatarUrl: largeDataUri,
          isActive: true,
          updatedAt: "2026-06-01",
        },
        {
          id: "u-other-small",
          name: "Pengguna Lain Kecil",
          email: "other2@wm.local",
          role: "PIC",
          assignedCompanyIds: ["pt-1"],
          avatarUrl: smallDataUri,
          isActive: true,
          updatedAt: "2026-06-01",
        },
        {
          id: "u-other-preset",
          name: "Pengguna Lain Preset",
          email: "other3@wm.local",
          role: "PIC",
          assignedCompanyIds: ["pt-1"],
          avatarUrl: presetUrl,
          isActive: true,
          updatedAt: "2026-06-01",
        },
      ],
      matrixRules: [],
      categories: [],
      projectTypes: [],
      procurementTypes: [],
      isAdminUser: true,
      activeUserId: "u-self",
      assignedCompanySet: new Set(["pt-1"]),
    });

    const byId = new Map(mapped.users.map((u) => [u.id, u]));
    assert.equal(byId.get("u-self")?.avatarUrl, largeDataUri);
    assert.equal(byId.get("u-other-large")?.avatarUrl, undefined);
    assert.equal(byId.get("u-other-small")?.avatarUrl, smallDataUri);
    assert.equal(byId.get("u-other-preset")?.avatarUrl, presetUrl);
  });
});

describe("w2-be-perf-sec [BE-12]: audit log filter-scoped & validasi parent master-data", () => {
  it("meneruskan filter where aktif ke query agregasi uniqueEntities di loadAuditLogsPage", async () => {
    let capturedSqlText = "";
    let capturedValues: unknown[] = [];

    activeMockDb = createBaseMockDb(
      {
        auditLog: {
          count: async () => 3,
          findMany: async () => [],
        },
      },
      async (queryObj: unknown) => {
        const sqlArg = queryObj as { strings?: readonly string[]; values?: unknown[] };
        capturedSqlText = Array.isArray(sqlArg?.strings) ? sqlArg.strings.join("?") : "";
        capturedValues = Array.isArray(sqlArg?.values) ? sqlArg.values : [];
        return [{ cnt: 7 }];
      }
    );

    const res = await loadAuditLogsPage({
      category: "BARANG",
      action: "APPROVE",
      search: "PO-2026",
      page: 1,
      pageSize: 20,
    });

    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.summary.uniqueEntities, 7);
    }
    assert.match(capturedSqlText, /WHERE/i);
    assert.match(capturedSqlText, /"entityType"::text IN/i);
    assert.match(capturedSqlText, /"action"::text =/i);
    assert.match(capturedSqlText, /ILIKE/i);
    assert.ok(capturedValues.includes("APPROVE"));
    assert.ok(capturedValues.includes("%PO-2026%"));
  });

  it("memvalidasi eksistensi regionId dan companyId sebelum create/update lokasi kebun", async () => {
    activeMockDb = createBaseMockDb({
      region: { findUnique: async () => null },
      company: { findUnique: async () => ({ id: "cmp-1" }) },
    });
    const missingRegion = await addMasterDataLocationAction({
      code: "KBN-01",
      name: "Kebun Satu",
      regionId: "reg-missing",
      companyId: "cmp-1",
      district: "Ketapang",
      hectares: 120,
    });
    assert.equal(missingRegion.success, false);
    assert.match(missingRegion.error || "", /Wilayah induk/i);

    activeMockDb = createBaseMockDb({
      region: { findUnique: async () => ({ id: "reg-1" }) },
      company: { findUnique: async () => null },
    });
    const missingCompany = await addMasterDataLocationAction({
      code: "KBN-01",
      name: "Kebun Satu",
      regionId: "reg-1",
      companyId: "cmp-missing",
      district: "Ketapang",
      hectares: 120,
    });
    assert.equal(missingCompany.success, false);
    assert.match(missingCompany.error || "", /Perusahaan \(PT\) induk/i);

    activeMockDb = createBaseMockDb({
      region: { findUnique: async () => ({ id: "reg-1" }) },
      company: { findUnique: async () => ({ id: "cmp-1" }) },
    });
    const created = await addMasterDataLocationAction({
      code: "KBN-01",
      name: "Kebun Satu",
      regionId: "reg-1",
      companyId: "cmp-1",
      district: "Ketapang",
      hectares: 120,
    });
    assert.equal(created.success, true);

    activeMockDb = createBaseMockDb({
      estateLocation: {
        findUnique: async () => ({ id: "loc-1" }),
        findFirst: async () => null,
      },
      region: { findUnique: async () => null },
      company: { findUnique: async () => ({ id: "cmp-1" }) },
    });
    const updateMissingRegion = await updateMasterDataLocationAction("loc-1", {
      regionId: "reg-missing",
    });
    assert.equal(updateMissingRegion.success, false);
    assert.match(updateMissingRegion.error || "", /Wilayah induk/i);
  });

  it("memvalidasi eksistensi estateId dan duplikat code per estateId sebelum create/update blok", async () => {
    activeMockDb = createBaseMockDb({
      estateLocation: { findUnique: async () => null },
    });
    const missingEstate = await addMasterDataBlockAction({
      estateId: "loc-missing",
      code: "A-01",
      name: "Blok A-01",
      afdeling: "Afd I",
      cropType: "Kelapa Sawit",
      plantingYear: 2020,
      hectares: 25,
    });
    assert.equal(missingEstate.success, false);
    assert.match(missingEstate.error || "", /Kebun induk/i);

    activeMockDb = createBaseMockDb({
      estateLocation: { findUnique: async () => ({ id: "loc-2" }) },
      estateBlock: {
        findUnique: async () => ({ id: "blk-1", estateId: "loc-1", code: "A-01" }),
        findFirst: async () => ({ id: "blk-other", estateId: "loc-2", code: "A-01" }),
      },
    });
    const moveDuplicate = await updateMasterDataBlockAction("blk-1", {
      estateId: "loc-2",
    });
    assert.equal(moveDuplicate.success, false);
    assert.match(moveDuplicate.error || "", /sudah dipakai pada kebun ini/i);

    activeMockDb = createBaseMockDb({
      estateLocation: { findUnique: async () => ({ id: "loc-2" }) },
      estateBlock: {
        findUnique: async () => ({ id: "blk-1", estateId: "loc-1", code: "A-01" }),
        findFirst: async () => null,
        update: async (args: unknown) => ({
          id: "blk-1",
          code: "A-01",
          name: "Blok A-01",
          ...(args as { data: Record<string, unknown> }).data,
        }),
      },
    });
    const moveValid = await updateMasterDataBlockAction("blk-1", {
      estateId: "loc-2",
    });
    assert.equal(moveValid.success, true);
  });
});

describe("w2-be-perf-sec [QA-02]: helper konsolidasi backend", () => {
  it("mengekspor toNullableDate, resolveProjectApproverUserIdsTx, safeSendTargetedNotificationTx, dan defaultGetCurrentUser", async () => {
    assert.equal(toNullableDate(null), null);
    assert.equal(toNullableDate("   "), null);
    assert.equal(toNullableDate("not-a-date"), null);
    assert.ok(toNullableDate("2026-12-01") instanceof Date);

    assert.equal(typeof defaultGetCurrentUser, "function");

    const mockTx = {
      user: {
        findMany: async () => [
          { id: "app-1", role: "APPROVER", assignedCompanyIds: ["cmp-a"] },
          { id: "app-2", role: "APPROVER", assignedCompanyIds: ["cmp-b"] },
          { id: "app-self", role: "APPROVER", assignedCompanyIds: ["cmp-a"] },
        ],
      },
    } as unknown as Parameters<typeof resolveProjectApproverUserIdsTx>[0];

    const ids = await resolveProjectApproverUserIdsTx(
      mockTx,
      { companyId: "cmp-a" },
      "app-self"
    );
    assert.deepEqual(ids, ["app-1"]);

    // Aman no-op jika model notifikasi tidak lengkap pada mock tx
    await safeSendTargetedNotificationTx(mockTx, {
      userIds: ["app-1"],
      type: "PENDING_APPROVAL",
      title: "Test",
      message: "Pesan test",
      priority: "info",
    });
  });
});
