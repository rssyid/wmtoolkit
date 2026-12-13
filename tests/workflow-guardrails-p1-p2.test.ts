import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { encodeR2FileId } from "@/server/cloudflare-r2";
import {
  RESET_PRODUCTION_CONFIRMATION_PHRASE,
  SEED_DEMO_CONFIRMATION_PHRASE,
  evaluateResetToEmptyProductionGuard,
  evaluateSeedDemoProjectsGuard,
} from "@/server/admin-maintenance";
import { computeAggregatedWorkItemProgress } from "@/lib/work-item-progress-utils";
import {
  GR_VOLUME_EPSILON,
  computeRemainingVolume,
  isVolumeWithinRemaining,
  roundVolume4,
  validatePoCreateStatus,
  validatePoStatusTransition,
  validatePrCreateStatus,
  validatePrStatusTransition,
  validateServiceHandoverMutation,
  validateSpkCreateStatus,
  validateSpkStatusTransition,
  validateUspkCreateStatus,
  validateUspkStatusTransition,
} from "@/server/workflow-state-guards";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import { resetRateLimit } from "@/server/rate-limit";

type MockDbModel = Record<string, (...args: unknown[]) => Promise<unknown>>;
interface MockDbShape {
  $queryRaw: (...args: unknown[]) => Promise<unknown>;
  $executeRaw?: (...args: unknown[]) => Promise<unknown>;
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
    if (prop === "$executeRaw") {
      return activeMockDb.$executeRaw
        ? (...args: unknown[]) => activeMockDb.$executeRaw!(...args)
        : undefined;
    }
    const model = activeMockDb[String(prop)] as MockDbModel | undefined;
    return model ?? {};
  },
});

const globalForPrisma = globalThis as unknown as { prisma?: unknown };
const previousGlobalPrisma = globalForPrisma.prisma;
const previousTestAuthUserId = process.env.TEST_AUTH_USER_ID;
const previousNodeEnv = process.env.NODE_ENV;
const previousAllowProdDemoReset = process.env.ALLOW_PROD_DEMO_RESET;

let saveWmSummaryRowAction: typeof import("@/server/actions/projects/wm-summary").saveWmSummaryRowAction;
let closeProjectAction: typeof import("@/server/actions/projects/crud").closeProjectAction;
let seedDemoProjectsAction: typeof import("@/server/actions/admin").seedDemoProjectsAction;
let resetToEmptyProductionAction: typeof import("@/server/actions/admin").resetToEmptyProductionAction;
let createAfceAction: typeof import("@/server/actions/afce").createAfceAction;
let updateAfceAction: typeof import("@/server/actions/afce").updateAfceAction;
let syncAfceWithMatrixAction: typeof import("@/server/actions/afce").syncAfceWithMatrixAction;
let addDailyProgressAction: typeof import("@/server/actions/progress").addDailyProgressAction;
let addWeeklyProgressAction: typeof import("@/server/actions/progress").addWeeklyProgressAction;
let updateProgressLogAction: typeof import("@/server/actions/progress").updateProgressLogAction;
let deleteProgressLogAction: typeof import("@/server/actions/progress").deleteProgressLogAction;
let createPrAction: typeof import("@/server/actions/procurement").createPrAction;
let recordVendorEvaluationAction: typeof import("@/server/actions/procurement").recordVendorEvaluationAction;
let createPoAction: typeof import("@/server/actions/procurement").createPoAction;
let updatePrAction: typeof import("@/server/actions/procurement").updatePrAction;
let updatePoAction: typeof import("@/server/actions/procurement").updatePoAction;
let recordGoodsReceiptAction: typeof import("@/server/actions/procurement").recordGoodsReceiptAction;
let deleteGoodsReceiptAction: typeof import("@/server/actions/procurement").deleteGoodsReceiptAction;
let recordGoodsHandoverAction: typeof import("@/server/actions/procurement").recordGoodsHandoverAction;
let updateGoodsHandoverAction: typeof import("@/server/actions/procurement").updateGoodsHandoverAction;
let createUspkAction: typeof import("@/server/actions/services").createUspkAction;
let recordTechnicalEvaluationAction: typeof import("@/server/actions/services").recordTechnicalEvaluationAction;
let createSpkAction: typeof import("@/server/actions/services").createSpkAction;
let updateSpkStatusAction: typeof import("@/server/actions/services").updateSpkStatusAction;
let recordServiceHandoverAction: typeof import("@/server/actions/services").recordServiceHandoverAction;
let updateServiceHandoverAction: typeof import("@/server/actions/services").updateServiceHandoverAction;
let addCommentAction: typeof import("@/server/actions/comments").addCommentAction;
let deleteCommentAction: typeof import("@/server/actions/comments").deleteCommentAction;
let changeCurrentUserPasswordAction: typeof import("@/server/actions/users").changeCurrentUserPasswordAction;
let updateMasterDataUserAction: typeof import("@/server/actions/master-data").updateMasterDataUserAction;
let deleteMasterDataUserAction: typeof import("@/server/actions/master-data").deleteMasterDataUserAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({ saveWmSummaryRowAction } = await import("@/server/actions/projects/wm-summary"));
  ({ closeProjectAction } = await import("@/server/actions/projects/crud"));
  ({ seedDemoProjectsAction, resetToEmptyProductionAction } = await import(
    "@/server/actions/admin"
  ));
  ({
    createAfceAction,
    updateAfceAction,
    syncAfceWithMatrixAction,
  } = await import("@/server/actions/afce"));
  ({
    addDailyProgressAction,
    addWeeklyProgressAction,
    updateProgressLogAction,
    deleteProgressLogAction,
  } = await import("@/server/actions/progress"));
  ({
    createPrAction,
    recordVendorEvaluationAction,
    createPoAction,
    updatePrAction,
    updatePoAction,
    recordGoodsReceiptAction,
    deleteGoodsReceiptAction,
    recordGoodsHandoverAction,
    updateGoodsHandoverAction,
  } = await import("@/server/actions/procurement"));
  ({
    createUspkAction,
    recordTechnicalEvaluationAction,
    createSpkAction,
    updateSpkStatusAction,
    recordServiceHandoverAction,
    updateServiceHandoverAction,
  } = await import("@/server/actions/services"));
  ({ addCommentAction, deleteCommentAction } = await import("@/server/actions/comments"));
  ({ changeCurrentUserPasswordAction } = await import("@/server/actions/users"));
  ({ updateMasterDataUserAction, deleteMasterDataUserAction } = await import(
    "@/server/actions/master-data"
  ));
});

after(() => {
  globalForPrisma.prisma = previousGlobalPrisma;
  if (previousTestAuthUserId === undefined) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = previousTestAuthUserId;
  }
  const envMutable = process.env as Record<string, string | undefined>;
  if (previousNodeEnv === undefined) {
    delete envMutable.NODE_ENV;
  } else {
    envMutable.NODE_ENV = previousNodeEnv;
  }
  if (previousAllowProdDemoReset === undefined) {
    delete envMutable.ALLOW_PROD_DEMO_RESET;
  } else {
    envMutable.ALLOW_PROD_DEMO_RESET = previousAllowProdDemoReset;
  }
});

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "PIC" | "APPROVER" | "VIEWER";
  jabatan: string | null;
  estateName: string | null;
  assignedCompanyIds: string[];
  isActive: boolean;
  sessionVersion: number;
  passwordHash?: string;
}

const USERS: Record<string, UserRow> = {
  "u-admin": {
    id: "u-admin",
    name: "Admin Utama",
    email: "admin@wm.local",
    role: "ADMIN",
    jabatan: "Administrator",
    estateName: null,
    assignedCompanyIds: [],
    isActive: true,
    sessionVersion: 1,
  },
  "u-pic-a": {
    id: "u-pic-a",
    name: "PIC Kebun A",
    email: "pic-a@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun A1",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-pic-b": {
    id: "u-pic-b",
    name: "PIC Kebun B",
    email: "pic-b@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun B1",
    assignedCompanyIds: ["cmp-b"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-approver-a": {
    id: "u-approver-a",
    name: "Approver PT A",
    email: "app-a@wm.local",
    role: "APPROVER",
    jabatan: "Regional Head",
    estateName: null,
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-approver-b": {
    id: "u-approver-b",
    name: "Approver PT B",
    email: "app-b@wm.local",
    role: "APPROVER",
    jabatan: "Regional Head",
    estateName: null,
    assignedCompanyIds: ["cmp-b"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-viewer-a": {
    id: "u-viewer-a",
    name: "Viewer PT A",
    email: "viewer-a@wm.local",
    role: "VIEWER",
    jabatan: "Audit",
    estateName: null,
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
};

interface ProjectAccessRow {
  id: string;
  projectCode: string;
  name: string;
  companyId: string | null;
  locationId: string | null;
  picId: string | null;
  status: string;
  deletedAt: Date | null;
  location: { companyId: string | null } | null;
}

const PROJECT_A: ProjectAccessRow = {
  id: "prj-a",
  projectCode: "PRJ-A-001",
  name: "Pintu Air Kebun A",
  companyId: "cmp-a",
  locationId: "loc-a",
  picId: "u-pic-a",
  status: "IN_PROGRESS",
  deletedAt: null,
  location: { companyId: "cmp-a" },
};

const PROJECT_A_COMPLETED: ProjectAccessRow = {
  ...PROJECT_A,
  id: "prj-a-done",
  projectCode: "PRJ-A-DONE",
  name: "Pintu Air Selesai",
  status: "COMPLETED",
};

const PROJECT_A_CANCELLED: ProjectAccessRow = {
  ...PROJECT_A,
  id: "prj-a-cancel",
  projectCode: "PRJ-A-CANCEL",
  name: "Pintu Air Dibatalkan",
  status: "CANCELLED",
};

const PROJECT_A_DELETED: ProjectAccessRow = {
  ...PROJECT_A,
  id: "prj-a-del",
  projectCode: "PRJ-A-DEL",
  name: "Proyek Di Tempat Sampah",
  deletedAt: new Date("2026-04-01T00:00:00Z"),
};

function createBaseMockDb(
  overrides: Partial<MockDbShape> = {},
  projectsMap: Record<string, ProjectAccessRow> = {
    [PROJECT_A.id]: PROJECT_A,
    [PROJECT_A_COMPLETED.id]: PROJECT_A_COMPLETED,
    [PROJECT_A_CANCELLED.id]: PROJECT_A_CANCELLED,
    [PROJECT_A_DELETED.id]: PROJECT_A_DELETED,
  }
): MockDbShape {
  const emptyFindMany = async () => [];
  const zeroCount = async () => 0;
  const defaultMock: MockDbShape = {
    $queryRaw: async () => [],
    $transaction: async (fn) => fn(dbProxy),
    user: {
      findUnique: async (args: unknown) => {
        const { where } = args as { where: { id?: string; email?: string } };
        if (where.id) return USERS[where.id] ?? null;
        if (where.email) {
          return Object.values(USERS).find((u) => u.email === where.email) ?? null;
        }
        return null;
      },
      findFirst: async () => null,
      findMany: emptyFindMany,
      update: async () => ({}),
    },
    project: {
      findUnique: async (args: unknown) => {
        const { where } = args as { where: { id: string } };
        return projectsMap[where.id] ?? null;
      },
      findFirst: async (args: unknown) => {
        const { where } = args as { where: { id?: string; deletedAt?: null } };
        const p = where.id ? projectsMap[where.id] ?? null : null;
        if (!p) return null;
        if (where.deletedAt === null && p.deletedAt !== null) return null;
        return p;
      },
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return { ...(projectsMap[where.id] ?? PROJECT_A), ...data };
      },
      count: zeroCount,
      deleteMany: async () => ({ count: 0 }),
    },
    auditLog: {
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "aud-1", ...data };
      },
      count: zeroCount,
    },
    notification: {
      createMany: async () => ({ count: 0 }),
      deleteMany: async () => ({ count: 0 }),
    },
    notificationSetting: {
      findMany: emptyFindMany,
    },
    storageObject: {
      findUnique: async () => null,
      findMany: emptyFindMany,
      updateMany: async () => ({ count: 0 }),
      deleteMany: async () => ({ count: 0 }),
    },
    projectAttachment: {
      findFirst: async () => null,
      findMany: emptyFindMany,
      count: zeroCount,
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "att-1", ...data };
      },
      deleteMany: async () => ({ count: 0 }),
    },
    afce: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    afceApprovalLevel: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) },
    afceApprovalRecord: { create: async () => ({ id: "rec-1" }), count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    approvalMatrixRule: { findMany: emptyFindMany },
    purchaseRequisition: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    vendorEvaluation: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    purchaseOrder: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    poItem: { findMany: emptyFindMany, deleteMany: async () => ({ count: 0 }) },
    goodsReceipt: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    goodsHandover: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    uspk: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    technicalEvaluation: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    spk: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    serviceHandover: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    scheduleRevision: { findMany: emptyFindMany, deleteMany: async () => ({ count: 0 }) },
    progressLog: { findMany: emptyFindMany, count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    workItem: { findMany: emptyFindMany, deleteMany: async () => ({ count: 0 }) },
    boqItem: { deleteMany: async () => ({ count: 0 }) },
    scheduleMatrixGroup: { deleteMany: async () => ({ count: 0 }) },
    projectComment: { count: zeroCount, deleteMany: async () => ({ count: 0 }) },
    company: { findMany: emptyFindMany },
  };

  return { ...defaultMock, ...overrides };
}

function setActiveUser(userId: keyof typeof USERS) {
  process.env.TEST_AUTH_USER_ID = userId;
}

beforeEach(() => {
  setActiveUser("u-pic-a");
  activeMockDb = createBaseMockDb();
});

// ============================================================================
// 1. P1 #1: saveWmSummaryRowAction (IDOR lampiran, PO CANCELLED, WBS terikat)
// ============================================================================
describe("P1 #1: saveWmSummaryRowAction", () => {
  it("memblokir tautan berkas lintas proyek/PT pada prUpdates dan poUpdates melalui syncDocumentAttachmentTx", async () => {
    const filePTB = encodeR2FileId("projects/PRJ-B/1700000000-bbbb1111-rahasia-ptb.pdf");
    let prUpdated = false;
    let poUpdated = false;

    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-mat-1",
          projectId: "prj-a",
          name: "Flap Gate 600mm",
          unitCount: 1,
          monthlyRiskStatus: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", status: "IN_PROGRESS", deletedAt: null },
        }),
        update: async () => ({ id: "wi-mat-1" }),
      },
      purchaseRequisition: {
        findFirst: async () => ({
          id: "pr-1",
          prNumber: "PR-A-001",
          status: "RELEASED",
          purchaseOrders: [],
        }),
        update: async () => {
          prUpdated = true;
          return {};
        },
        findMany: async () => [],
      },
      purchaseOrder: {
        findFirst: async () => ({
          id: "po-1",
          poNumber: "PO-A-001",
          poValue: 50_000_000,
          status: "RELEASED",
          workItemId: "wi-mat-1",
          _count: { items: 0, goodsReceipts: 0 },
          goodsHandovers: [],
        }),
        update: async () => {
          poUpdated = true;
          return {};
        },
        count: async () => 0,
        findMany: async () => [],
      },
      storageObject: {
        findUnique: async () => ({
          projectId: "prj-b",
          uploadedById: "u-pic-b",
          fileName: "rahasia-ptb.pdf",
          provider: "r2",
          status: "VERIFIED",
        }),
      },
    });

    const prRes = await saveWmSummaryRowAction({
      projectId: "prj-a",
      workItemId: "wi-mat-1",
      prId: "pr-1",
      prUpdates: {
        attachmentName: `/api/files/${filePTB}/download`,
      },
    });
    assert.equal(prRes.success, false);
    assert.match(prRes.error || "", /proyek lain|tidak dapat ditautkan/i);
    assert.equal(prUpdated, false);

    const poRes = await saveWmSummaryRowAction({
      projectId: "prj-a",
      workItemId: "wi-mat-1",
      poId: "po-1",
      poUpdates: {
        attachmentName: `/api/files/${filePTB}/preview`,
      },
    });
    assert.equal(poRes.success, false);
    assert.match(poRes.error || "", /proyek lain|tidak dapat ditautkan/i);
    assert.equal(poUpdated, false);
  });

  it("mengecualikan PO CANCELLED saat memeriksa status PR dan mengabaikan overwrite manual progress/status pada WBS terikat", async () => {
    let prQueryWhere: unknown = null;
    let workItemUpdatePayload: Record<string, unknown> | null = null;
    let prUpdatedStatus: string | null = null;

    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-bound",
          projectId: "prj-a",
          name: "Siphon HDPE",
          progress: 40,
          status: "IN_PROGRESS",
          unitCount: 2,
          monthlyRiskStatus: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", status: "IN_PROGRESS", deletedAt: null },
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          workItemUpdatePayload = data;
          return {
            id: "wi-bound",
            name: "Siphon HDPE",
            progress: 40,
            status: "IN_PROGRESS",
            unitCount: 2,
            monthlyRiskStatus: null,
            ...data,
          };
        },
      },
      purchaseRequisition: {
        findFirst: async (args: unknown) => {
          prQueryWhere = args;
          return {
            id: "pr-1",
            prNumber: "PR-A-001",
            status: "RELEASED",
            // PO CANCELLED sudah disaring oleh query where { status: { not: "CANCELLED" } }
            purchaseOrders: [],
          };
        },
        update: async (args: unknown) => {
          const { data } = args as { data: { status?: string } };
          prUpdatedStatus = data.status ?? null;
          return { id: "pr-1", ...data };
        },
        findMany: async () => [],
      },
      purchaseOrder: {
        // WBS memiliki 1 PO aktif sehingga terikat transaksi eksekusi
        count: async () => 1,
        findMany: async () => [],
      },
    });

    const res = await saveWmSummaryRowAction({
      projectId: "prj-a",
      workItemId: "wi-bound",
      prId: "pr-1",
      prUpdates: { status: "Cancelled" },
      workItemUpdates: {
        progress: 99,
        status: "Completed",
        reportNotes: "Catatan resmi WM",
      },
    });

    assert.equal(res.success, true);
    assert.equal(prUpdatedStatus, "CANCELLED");

    const prSelect = (prQueryWhere as {
      select?: { purchaseOrders?: { where?: { status?: { not?: string } } } };
    })?.select;
    assert.equal(prSelect?.purchaseOrders?.where?.status?.not, "CANCELLED");

    assert.ok(workItemUpdatePayload);
    assert.equal((workItemUpdatePayload as Record<string, unknown>).progress, undefined);
    assert.equal((workItemUpdatePayload as Record<string, unknown>).status, undefined);
    assert.equal((workItemUpdatePayload as Record<string, unknown>).reportNotes, "Catatan resmi WM");
  });
});

// ============================================================================
// 2. P1 #2: seedDemoProjectsAction & resetToEmptyProductionAction
// ============================================================================
describe("P1 #2: Guard produksi dan frasa konfirmasi Admin maintenance", () => {
  it("evaluateSeedDemoProjectsGuard & evaluateResetToEmptyProductionGuard memblokir produksi tanpa opt-in dan frasa salah", () => {
    const prodBlockedSeed = evaluateSeedDemoProjectsGuard({
      nodeEnv: "production",
      allowProdDemoReset: undefined,
      confirmationPhrase: SEED_DEMO_CONFIRMATION_PHRASE,
    });
    assert.equal(prodBlockedSeed.allowed, false);

    const wrongPhraseSeed = evaluateSeedDemoProjectsGuard({
      nodeEnv: "development",
      confirmationPhrase: "MUAT DEMO",
    });
    assert.equal(wrongPhraseSeed.allowed, false);

    const allowedSeed = evaluateSeedDemoProjectsGuard({
      nodeEnv: "production",
      allowProdDemoReset: "true",
      confirmationPhrase: SEED_DEMO_CONFIRMATION_PHRASE,
    });
    assert.equal(allowedSeed.allowed, true);

    const prodBlockedReset = evaluateResetToEmptyProductionGuard({
      nodeEnv: "production",
      allowProdDemoReset: "false",
      confirmationText: RESET_PRODUCTION_CONFIRMATION_PHRASE,
    });
    assert.equal(prodBlockedReset.allowed, false);

    const wrongPhraseReset = evaluateResetToEmptyProductionGuard({
      nodeEnv: "development",
      confirmationText: "RESET",
    });
    assert.equal(wrongPhraseReset.allowed, false);

    const allowedReset = evaluateResetToEmptyProductionGuard({
      nodeEnv: "production",
      allowProdDemoReset: "true",
      confirmationText: RESET_PRODUCTION_CONFIRMATION_PHRASE,
    });
    assert.equal(allowedReset.allowed, true);
  });

  it("seedDemoProjectsAction & resetToEmptyProductionAction menolak di production tanpa ALLOW_PROD_DEMO_RESET=true serta menolak frasa tidak cocok", async () => {
    setActiveUser("u-admin");
    const envMutable = process.env as Record<string, string | undefined>;
    const savedEnv = envMutable.NODE_ENV;
    const savedFlag = envMutable.ALLOW_PROD_DEMO_RESET;

    let txCalled = false;
    activeMockDb = createBaseMockDb({
      $transaction: async (fn) => {
        txCalled = true;
        return fn(dbProxy);
      },
    });

    try {
      // Pada NODE_ENV=production tanpa opt-in, aksi tetap gagal aman dan tidak menyentuh transaksi DB
      envMutable.NODE_ENV = "production";
      delete envMutable.ALLOW_PROD_DEMO_RESET;

      const seedProdRes = await seedDemoProjectsAction("MUAT DATA DEMO");
      assert.equal(seedProdRes.success, false);
      assert.equal(txCalled, false);

      const resetProdRes = await resetToEmptyProductionAction("PRODUKSI");
      assert.equal(resetProdRes.success, false);
      assert.equal(txCalled, false);

      // Pada non-production, frasa konfirmasi wajib cocok persis
      envMutable.NODE_ENV = "test";
      const seedWrongRes = await seedDemoProjectsAction("SALAH");
      assert.equal(seedWrongRes.success, false);
      assert.match(seedWrongRes.message || "", /MUAT DATA DEMO/);

      const resetWrongRes = await resetToEmptyProductionAction("SALAH");
      assert.equal(resetWrongRes.success, false);
      assert.match(resetWrongRes.message || "", /PRODUKSI/);
      assert.equal(txCalled, false);

      let storageDeleteCalled = false;
      activeMockDb = createBaseMockDb({
        storageObject: {
          findMany: async () => [{ fileId: "drive-file-1" }],
          deleteMany: async () => {
            storageDeleteCalled = true;
            return { count: 1 };
          },
        },
        $transaction: async (fn) => {
          txCalled = true;
          return fn(dbProxy);
        },
      });
      const resetOkRes = await resetToEmptyProductionAction("PRODUKSI");
      assert.equal(resetOkRes.success, true);
      assert.equal(txCalled, true);
      assert.equal(storageDeleteCalled, true);
    } finally {
      envMutable.NODE_ENV = savedEnv;
      envMutable.ALLOW_PROD_DEMO_RESET = savedFlag;
    }
  });
});

// ============================================================================
// 3. P1 #3: document-attachments.ts fast-path StorageObject & teruskan tx
// ============================================================================
describe("P1 #3: document-attachments fast-path StorageObject dan isolasi koneksi tx", () => {
  it("tidak memicu 13 legacy scan ketika StorageObject sudah terdaftar pada tx", async () => {
    const fileId = encodeR2FileId("projects/PRJ-A/1700000000-cccc1111-bukti.pdf");
    let legacyScanCount = 0;
    let attachmentCreated = false;
    let storageUpdated = false;

    const failOnLegacyScan = async () => {
      legacyScanCount += 1;
      return [];
    };

    const mockTx = {
      storageObject: {
        findUnique: async () => ({
          projectId: "prj-a",
          uploadedById: "u-pic-a",
          fileName: "bukti.pdf",
          provider: "r2",
          status: "VERIFIED",
        }),
        updateMany: async () => {
          storageUpdated = true;
          return { count: 1 };
        },
      },
      projectAttachment: {
        findFirst: async () => null,
        findMany: failOnLegacyScan,
        create: async () => {
          attachmentCreated = true;
          return { id: "att-new" };
        },
      },
      afce: { findMany: failOnLegacyScan },
      purchaseRequisition: { findMany: failOnLegacyScan },
      vendorEvaluation: { findMany: failOnLegacyScan },
      purchaseOrder: { findMany: failOnLegacyScan },
      goodsReceipt: { findMany: failOnLegacyScan },
      goodsHandover: { findMany: failOnLegacyScan },
      uspk: { findMany: failOnLegacyScan },
      technicalEvaluation: { findMany: failOnLegacyScan },
      spk: { findMany: failOnLegacyScan },
      serviceHandover: { findMany: failOnLegacyScan },
      scheduleRevision: { findMany: failOnLegacyScan },
      progressLog: { findMany: failOnLegacyScan },
    } as unknown as Parameters<typeof syncDocumentAttachmentTx>[0];

    await syncDocumentAttachmentTx(mockTx, {
      projectId: "prj-a",
      attachmentValue: `/api/files/${fileId}/download`,
      category: "Purchase Order (PO)",
      docNumber: "PO-001",
      uploadedById: "u-pic-a",
      uploadedByRole: "PIC",
      uploadedBy: "PIC Kebun A",
    });

    assert.equal(legacyScanCount, 0);
    assert.equal(attachmentCreated, true);
    assert.equal(storageUpdated, false);
  });

  it("menjalankan fallback legacy scan menggunakan client tx (bukan pool global db) saat StorageObject null", async () => {
    const legacyDriveId = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";
    let txLegacyScanCalls = 0;
    let globalDbTouched = false;

    const failGlobal = async () => {
      globalDbTouched = true;
      throw new Error("Pool global db tidak boleh dipanggil dari dalam tx");
    };
    activeMockDb = createBaseMockDb({
      projectAttachment: { findMany: failGlobal },
      afce: { findMany: failGlobal },
      purchaseOrder: { findMany: failGlobal },
    });

    const countTxScan = async () => {
      txLegacyScanCalls += 1;
      return [];
    };

    const mockTx = {
      storageObject: {
        findUnique: async () => null,
      },
      projectAttachment: {
        findFirst: async () => null,
        findMany: async () => {
          txLegacyScanCalls += 1;
          return [
            {
              projectId: "prj-other",
              fileName: "dok-proyek-lain.pdf",
              fileUrl: `/api/files/${legacyDriveId}/download`,
              googleDriveFileId: legacyDriveId,
            },
          ];
        },
      },
      afce: { findMany: countTxScan },
      purchaseRequisition: { findMany: countTxScan },
      vendorEvaluation: { findMany: countTxScan },
      purchaseOrder: { findMany: countTxScan },
      goodsReceipt: { findMany: countTxScan },
      goodsHandover: { findMany: countTxScan },
      uspk: { findMany: countTxScan },
      technicalEvaluation: { findMany: countTxScan },
      spk: { findMany: countTxScan },
      serviceHandover: { findMany: countTxScan },
      scheduleRevision: { findMany: countTxScan },
      progressLog: { findMany: countTxScan },
    } as unknown as Parameters<typeof syncDocumentAttachmentTx>[0];

    await assert.rejects(
      syncDocumentAttachmentTx(mockTx, {
        projectId: "prj-a",
        attachmentValue: `/api/files/${legacyDriveId}/download`,
        category: "Purchase Requisition (PR)",
        docNumber: "PR-001",
        uploadedById: "u-pic-a",
        uploadedByRole: "PIC",
        uploadedBy: "PIC Kebun A",
      }),
      /proyek lain|tidak dapat ditautkan/i
    );

    assert.equal(txLegacyScanCalls, 13);
    assert.equal(globalDbTouched, false);
  });
});

// ============================================================================
// 4. P1 #4: afce.ts auto-promote APPROVED tanpa deadlock & blokir REJECTED
// ============================================================================
describe("P1 #4: AFCE auto-promote saat nominal turun/sync matriks dan blokir AFCE REJECTED", () => {
  const APPROVAL_RULES = [
    {
      id: "rule-1",
      tierName: "Tier 1 (< 250 Juta)",
      minValue: 0,
      maxValue: 250_000_000,
      levels: ["WM", "ESTATE_MGR"],
      active: true,
    },
    {
      id: "rule-2",
      tierName: "Tier 2 (>= 250 Juta)",
      minValue: 250_000_000,
      maxValue: null,
      levels: ["WM", "ESTATE_MGR", "DIRECTOR"],
      active: true,
    },
  ];

  it("updateAfceAction mereset seluruh level saat nominal berubah pada AFCE non-DRAFT tanpa auto-promote ke APPROVED", async () => {
    let savedUpdateData: Record<string, unknown> | null = null;
    let createdLevelsData: Array<Record<string, unknown>> = [];
    let approvalRecordCreated = false;

    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-1",
          projectId: "prj-a",
          afceNumber: "AFCE-001",
          amount: 400_000_000,
          status: "PENDING_APPROVAL",
          currentLevel: 3,
          requiredLevels: 3,
          currentApproverRole: "Direksi",
          deletedAt: null,
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            projectCode: "PRJ-A-001",
            picId: "u-pic-a",
            status: "IN_PROGRESS",
            deletedAt: null,
          },
          approvalMatrixLevels: [
            { level: 1, code: "WM", label: "Water Management", status: "Approved", approverName: "WM A" },
            { level: 2, code: "ESTATE_MGR", label: "Estate Manager", status: "Approved", approverName: "EM A" },
            { level: 3, code: "DIRECTOR", label: "Direksi", status: "Pending", approverName: null },
          ],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          savedUpdateData = data;
          return {
            id: "afce-1",
            projectId: "prj-a",
            afceNumber: "AFCE-001",
            amount: 200_000_000,
            status: "PENDING_APPROVAL",
            ...data,
            approvalMatrixLevels: [],
            approvalRecords: [],
          };
        },
        findMany: async () => [],
      },
      approvalMatrixRule: {
        findMany: async () => APPROVAL_RULES,
      },
      afceApprovalLevel: {
        deleteMany: async () => ({ count: 3 }),
        createMany: async (args: unknown) => {
          const { data } = args as { data: Array<Record<string, unknown>> };
          createdLevelsData = data;
          return { count: data.length };
        },
      },
      afceApprovalRecord: {
        create: async () => {
          approvalRecordCreated = true;
          return { id: "rec-auto-approve" };
        },
      },
    });

    const res = await updateAfceAction("afce-1", { value: 200_000_000 });
    assert.equal(res.success, true);
    assert.ok(savedUpdateData);
    assert.notEqual((savedUpdateData as Record<string, unknown>).status, "APPROVED");
    assert.equal((savedUpdateData as Record<string, unknown>).approvedAt, null);
    assert.equal((savedUpdateData as Record<string, unknown>).requiredLevels, 2);
    assert.equal((savedUpdateData as Record<string, unknown>).currentLevel, 1);
    assert.equal(approvalRecordCreated, false);
    assert.equal(createdLevelsData.length, 2);
    assert.equal(createdLevelsData[0].status, "Pending");
    assert.equal(createdLevelsData[1].status, "Waiting");
    for (const lvl of createdLevelsData) {
      assert.equal(lvl.approverName, null);
      assert.equal(lvl.decidedAt, null);
      assert.equal(lvl.note, null);
    }
  });

  it("syncAfceWithMatrixAction tidak auto-promote ke APPROVED saat matriks menyusut dan membuka level akhir untuk Approver", async () => {
    let savedUpdateData: Record<string, unknown> | null = null;
    let createdLevelsData: Array<Record<string, unknown>> = [];
    let approvalRecordCreated = false;

    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-sync-1",
          projectId: "prj-a",
          afceNumber: "AFCE-SYNC-001",
          amount: 180_000_000,
          status: "PENDING_APPROVAL",
          currentLevel: 3,
          requiredLevels: 3,
          currentApproverRole: "Direksi",
          deletedAt: null,
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            projectCode: "PRJ-A-001",
            picId: "u-pic-a",
            status: "IN_PROGRESS",
            deletedAt: null,
          },
          approvalMatrixLevels: [
            { level: 1, code: "WM", label: "Water Management", status: "Approved", approverName: "WM A" },
            { level: 2, code: "ESTATE_MGR", label: "Estate Manager", status: "Approved", approverName: "EM A" },
            { level: 3, code: "DIRECTOR", label: "Direksi", status: "Pending", approverName: null },
          ],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          savedUpdateData = data;
          return {
            id: "afce-sync-1",
            projectId: "prj-a",
            afceNumber: "AFCE-SYNC-001",
            amount: 180_000_000,
            ...data,
            approvalMatrixLevels: [],
            approvalRecords: [],
          };
        },
        findMany: async () => [],
      },
      approvalMatrixRule: {
        findMany: async () => APPROVAL_RULES,
      },
      afceApprovalLevel: {
        deleteMany: async () => ({ count: 3 }),
        createMany: async (args: unknown) => {
          const { data } = args as { data: Array<Record<string, unknown>> };
          createdLevelsData = data;
          return { count: data.length };
        },
      },
      afceApprovalRecord: {
        create: async () => {
          approvalRecordCreated = true;
          return { id: "rec-sync-approve" };
        },
      },
    });

    const res = await syncAfceWithMatrixAction("afce-sync-1");
    assert.equal(res.success, true);
    assert.ok(savedUpdateData);
    assert.equal((savedUpdateData as Record<string, unknown>).status, "PENDING_APPROVAL");
    assert.equal((savedUpdateData as Record<string, unknown>).approvedAt, undefined);
    assert.equal(approvalRecordCreated, false);
    assert.equal(createdLevelsData.length, 2);
    assert.equal(createdLevelsData[0].status, "Approved");
    assert.equal(createdLevelsData[1].status, "Pending");
    assert.equal(createdLevelsData[1].approverName, null);
  });

  it("memblokir seluruh mutasi updateAfceAction pada AFCE berstatus APPROVED (termasuk non-value)", async () => {
    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-app",
          projectId: "prj-a",
          afceNumber: "AFCE-APP-001",
          amount: 150_000_000,
          status: "APPROVED",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", status: "IN_PROGRESS", deletedAt: null },
          approvalMatrixLevels: [],
        }),
        findMany: async () => [],
      },
    });

    const editNumRes = await updateAfceAction("afce-app", { afceNumber: "AFCE-APP-999" });
    assert.equal(editNumRes.success, false);
    assert.match(editNumRes.error || "", /Disetujui|tidak dapat diubah/i);

    const editSapRes = await updateAfceAction("afce-app", {
      sapDocNumber: "SAP-NEW",
      sapReference: "REF-NEW",
      sapScreenshotUrl: "https://example.com/spoof.pdf",
    });
    assert.equal(editSapRes.success, false);
    assert.match(editSapRes.error || "", /Disetujui|tidak dapat diubah/i);
  });

  it("memblokir updateAfceAction dan syncAfceWithMatrixAction pada AFCE berstatus REJECTED", async () => {
    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-rej",
          projectId: "prj-a",
          afceNumber: "AFCE-REJ-001",
          amount: 150_000_000,
          status: "REJECTED",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          approvalMatrixLevels: [],
        }),
        findMany: async () => [],
      },
    });

    const updRes = await updateAfceAction("afce-rej", { value: 120_000_000 });
    assert.equal(updRes.success, false);
    assert.match(updRes.error || "", /Ditolak|tidak dapat diubah/i);

    const syncRes = await syncAfceWithMatrixAction("afce-rej");
    assert.equal(syncRes.success, false);
    assert.match(syncRes.error || "", /Ditolak|tidak dapat disinkronkan/i);
  });
});

// ============================================================================
// 5. P1 #5 & P2 #8: Progres fisik multi-SPK & blokir proyek COMPLETED
// ============================================================================
describe("P1 #5 & P2 #8: Progres fisik multi-SPK dan blokir mutasi proyek COMPLETED", () => {
  it("computeAggregatedWorkItemProgress mengagregasi multi-SPK tanpa double-counting dan SPK CLOSED tidak memaksa WBS 100%", () => {
    const pctActiveBoth = computeAggregatedWorkItemProgress({
      spks: [
        { id: "spk-1", status: "ACTIVE", targetVolume: 100 },
        { id: "spk-2", status: "ACTIVE", targetVolume: 100 },
      ],
      logs: [
        { spkId: "spk-1", actualVolume: 100 },
        { spkId: "spk-2", actualVolume: 20 },
      ],
    });
    assert.equal(pctActiveBoth, 60);

    const pctOneClosedOneActive = computeAggregatedWorkItemProgress({
      spks: [
        { id: "spk-1", status: "CLOSED", targetVolume: 100 },
        { id: "spk-2", status: "ACTIVE", targetVolume: 100 },
      ],
      logs: [
        { spkId: "spk-1", actualVolume: 100 },
        { spkId: "spk-2", actualVolume: 0 },
      ],
      treatClosedSpkAsFull: true,
    });
    assert.equal(pctOneClosedOneActive, 50);
  });

  it("updateProgressLogAction memisahkan runningCumulative per spkId dan mengagregasi progres WBS multi-SPK secara akurat", async () => {
    const updatedLogsById = new Map<
      string,
      { cumulativeVolume: number; remainingVolume: number; progressPercent: number }
    >();
    let syncedWorkItemProgress: number | null = null;

    const storedLogs = [
      {
        id: "log-a1",
        projectId: "prj-a",
        workItemId: "wi-phys-1",
        spkId: "spk-1",
        periodType: "DAILY",
        logDate: new Date("2026-05-01T00:00:00Z"),
        recordedAt: new Date("2026-05-01T08:00:00Z"),
        targetVolume: 100,
        actualVolume: 30,
        cumulativeVolume: 30,
        remainingVolume: 70,
        progressPercent: 30,
        actualProgress: null,
        plannedProgress: null,
        variance: null,
        achievement: null,
      },
      {
        id: "log-b1",
        projectId: "prj-a",
        workItemId: "wi-phys-1",
        spkId: "spk-2",
        periodType: "DAILY",
        logDate: new Date("2026-05-02T00:00:00Z"),
        recordedAt: new Date("2026-05-02T08:00:00Z"),
        targetVolume: 100,
        actualVolume: 40,
        cumulativeVolume: 40,
        remainingVolume: 60,
        progressPercent: 40,
        actualProgress: null,
        plannedProgress: null,
        variance: null,
        achievement: null,
      },
      {
        id: "log-a2",
        projectId: "prj-a",
        workItemId: "wi-phys-1",
        spkId: "spk-1",
        periodType: "DAILY",
        logDate: new Date("2026-05-03T00:00:00Z"),
        recordedAt: new Date("2026-05-03T08:00:00Z"),
        targetVolume: 100,
        actualVolume: 20,
        cumulativeVolume: 50,
        remainingVolume: 50,
        progressPercent: 50,
        actualProgress: null,
        plannedProgress: null,
        variance: null,
        achievement: null,
      },
    ];

    activeMockDb = createBaseMockDb({
      progressLog: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          const found = storedLogs.find((l) => l.id === where.id);
          if (!found) return null;
          return {
            ...found,
            project: { id: "prj-a", name: "Pintu Air Kebun A", status: "IN_PROGRESS", deletedAt: null },
            workItem: { id: "wi-phys-1", name: "Galian Parit", progressMode: "Daily" },
          };
        },
        update: async (args: unknown) => {
          const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
          const found = storedLogs.find((l) => l.id === where.id)!;
          if (typeof data.actualVolume === "number") {
            found.actualVolume = data.actualVolume;
          }
          if (typeof data.cumulativeVolume === "number") {
            found.cumulativeVolume = data.cumulativeVolume;
            found.remainingVolume = Number(data.remainingVolume);
            found.progressPercent = Number(data.progressPercent);
            updatedLogsById.set(found.id, {
              cumulativeVolume: found.cumulativeVolume,
              remainingVolume: found.remainingVolume,
              progressPercent: found.progressPercent,
            });
          }
          return found;
        },
        findMany: async () => storedLogs,
      },
      workItem: {
        findUnique: async () => ({ id: "wi-phys-1", progressMode: "Daily" }),
        update: async (args: unknown) => {
          const { data } = args as { data: { progress: number } };
          syncedWorkItemProgress = data.progress;
          return { id: "wi-phys-1", ...data };
        },
        findMany: async () => [
          { id: "wi-phys-1", progress: syncedWorkItemProgress ?? 0, weight: 100, status: "IN_PROGRESS" },
        ],
      },
      spk: {
        findMany: async () => [
          { id: "spk-1", status: "ACTIVE", targetVolume: 100, deletedAt: null },
          { id: "spk-2", status: "ACTIVE", targetVolume: 100, deletedAt: null },
        ],
      },
      uspk: { findMany: async () => [] },
    });

    // Ubah log-a1 dari 30 -> 50 M3:
    // SPK-1 kumulatif: log-a1 = 50 (50%), log-a2 = 70 (70%)
    // SPK-2 kumulatif: log-b1 tetap 40 (40%), TIDAK tercampur SPK-1!
    // Agregasi WBS: (70 + 40) / (100 + 100) = 110 / 200 = 55%
    const res = await updateProgressLogAction("log-a1", { actualVolume: 50 });
    assert.equal(res.success, true);
    assert.equal(updatedLogsById.get("log-a1")?.cumulativeVolume, 50);
    assert.equal(updatedLogsById.get("log-a2")?.cumulativeVolume, 70);
    assert.equal(updatedLogsById.get("log-b1")?.cumulativeVolume, 40);
    assert.equal(syncedWorkItemProgress, 55);
    assert.equal(res.newOverallProgress, 55);
  });

  it("memblokir addDailyProgressAction, addWeeklyProgressAction, updateProgressLogAction, dan deleteProgressLogAction pada proyek COMPLETED", async () => {
    activeMockDb = createBaseMockDb({
      progressLog: {
        findUnique: async () => ({
          id: "log-done-1",
          projectId: "prj-a-done",
          workItemId: "wi-phys-1",
          periodType: "DAILY",
          logDate: new Date("2026-05-01T00:00:00Z"),
          actualVolume: 10,
          progressPercent: 10,
          project: { id: "prj-a-done", name: "Pintu Air Selesai", status: "COMPLETED", deletedAt: null },
          workItem: { id: "wi-phys-1", name: "Galian Parit", progressMode: "Daily" },
        }),
      },
      workItem: {
        findFirst: async () => ({
          id: "wi-phys-1",
          name: "Galian Parit",
          type: "Physical",
          phase: "Physical Execution",
          progressMode: "Daily",
          procurementType: "Tender",
        }),
      },
    });

    const dailyRes = await addDailyProgressAction({
      projectId: "prj-a-done",
      workItemId: "wi-phys-1",
      date: "2026-05-10",
      activity: "Galian tambahan",
      actualVolume: 10,
      progressPercent: 10,
      notes: "",
    });
    assert.equal(dailyRes.success, false);
    assert.match(dailyRes.error || "", /Selesai/i);

    const weeklyRes = await addWeeklyProgressAction({
      projectId: "prj-a-done",
      workItemId: "wi-phys-1",
      period: "W19",
      startDate: "2026-05-04",
      endDate: "2026-05-10",
      actualVolume: 10,
      plannedProgress: 50,
      actualProgress: 50,
      variance: 0,
      achievement: 100,
      notes: "",
    });
    assert.equal(weeklyRes.success, false);
    assert.match(weeklyRes.error || "", /Selesai/i);

    const updateRes = await updateProgressLogAction("log-done-1", { actualVolume: 15 });
    assert.equal(updateRes.success, false);
    assert.match(updateRes.error || "", /Selesai/i);

    const deleteRes = await deleteProgressLogAction("log-done-1");
    assert.equal(deleteRes.success, false);
    assert.match(deleteRes.error || "", /Selesai/i);
  });
});

// ============================================================================
// 6. P1 #6, P2 #6, P2 #8: State machine PR/PO/USPK/SPK, GR epsilon, BAST
// ============================================================================
describe("P1 #6, P2 #6, P2 #8: State machine PR/PO/USPK/SPK, GR 4 desimal + epsilon, dan BAST", () => {
  it("validator murni workflow-state-guards menolak status awal/transisi tidak sah dan menjaga pembulatan 4 desimal + epsilon", () => {
    assert.equal(validatePrCreateStatus("CLOSED").allowed, false);
    assert.equal(validatePrCreateStatus("RELEASED").allowed, true);
    assert.equal(
      validatePrStatusTransition({
        prNumber: "PR-1",
        currentStatus: "RELEASED",
        nextStatus: "DRAFT",
        activeNonCancelledPoCount: 1,
        unclosedActivePoCount: 1,
      }).allowed,
      false
    );

    assert.equal(validatePoCreateStatus("CLOSED").allowed, false);
    assert.equal(validatePoCreateStatus("CANCELLED").allowed, false);
    assert.equal(
      validatePoStatusTransition({
        poNumber: "PO-1",
        currentStatus: "RELEASED",
        nextStatus: "CANCELLED",
        grCount: 1,
        hasCompletedHandover: false,
      }).allowed,
      false
    );

    assert.equal(validateUspkCreateStatus("APPROVED").allowed, false);
    assert.equal(
      validateUspkStatusTransition({
        uspkNumber: "USPK-1",
        currentStatus: "APPROVED",
        nextStatus: "DRAFT",
        allowDecisionStatuses: false,
        activeSpkNumber: "SPK-01",
      }).allowed,
      false
    );

    assert.equal(validateSpkCreateStatus("CLOSED").allowed, false);
    assert.equal(
      validateSpkStatusTransition({
        spkNumber: "SPK-1",
        currentStatus: "ACTIVE",
        nextStatus: "DRAFT",
        progressLogCount: 2,
        serviceHandoverCount: 0,
        hasCompletedFho: false,
      }).allowed,
      false
    );

    assert.equal(
      validateServiceHandoverMutation({
        nextStatus: "COMPLETED",
        nextType: "FHO",
        hasCompletedPho: false,
      }).allowed,
      false
    );
    assert.equal(
      validateServiceHandoverMutation({
        currentStatus: "COMPLETED",
        currentType: "PHO",
        nextStatus: "PENDING",
        nextType: "PHO",
        hasCompletedPho: true,
      }).allowed,
      false
    );
    assert.equal(
      validateServiceHandoverMutation({
        currentStatus: "COMPLETED",
        currentType: "FHO",
        nextStatus: "COMPLETED",
        nextType: "PHO",
        hasCompletedPho: true,
      }).allowed,
      false
    );

    // Pembulatan 4 desimal + epsilon 1e-6 untuk drift IEEE-754 (0.3 - 0.1 = 0.19999999999999998)
    assert.equal(roundVolume4(0.3 - 0.1), 0.2);
    assert.equal(computeRemainingVolume(0.3, 0.1), 0.2);
    assert.equal(computeRemainingVolume(0.3, 0.3), 0);
    assert.equal(isVolumeWithinRemaining(0.2, 0.2 - GR_VOLUME_EPSILON / 2), true);
    assert.equal(isVolumeWithinRemaining(0.2001, 0.2), false);
  });

  it("createPoAction dan createSpkAction menolak status awal CLOSED", async () => {
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-1", prNumber: "PR-A-001", status: "RELEASED" }),
        findMany: async () => [],
      },
      vendorEvaluation: {
        findFirst: async () => ({ id: "ve-1", prId: "pr-1", result: "RECOMMENDED" }),
        findMany: async () => [],
      },
    });

    const poRes = await createPoAction({
      poNumber: "PO-INIT-CLOSED",
      relatedPrId: "pr-1",
      projectId: "prj-a",
      supplierName: "PT Baja",
      poDate: "2026-05-01",
      poValue: 10_000_000,
      status: "Closed",
      items: [
        {
          materialName: "Semen",
          volume: 10,
          unit: "Sak",
          unitPrice: 1_000_000,
          totalPrice: 10_000_000,
        },
      ],
    });
    assert.equal(poRes.success, false);
    assert.match(poRes.error || "", /Draft atau Released/i);

    const spkRes = await createSpkAction({
      uspkId: "uspk-1",
      projectId: "prj-a",
      spkNumber: "SPK-INIT-CLOSED",
      vendorName: "CV Karya",
      value: 50_000_000,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
      status: "CLOSED",
    });
    assert.equal(spkRes.success, false);
    assert.match(spkRes.error || "", /Draft atau Aktif/i);
  });

  it("updatePrAction, updatePoAction, dan updateSpkStatusAction menolak downgrade saat masih ada dokumen/log anak aktif", async () => {
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findUnique: async () => ({
          id: "pr-1",
          projectId: "prj-a",
          prNumber: "PR-A-001",
          status: "RELEASED",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          purchaseOrders: [{ id: "po-1", status: "RELEASED" }],
        }),
        findMany: async () => [],
      },
      purchaseOrder: {
        findUnique: async () => ({
          id: "po-1",
          projectId: "prj-a",
          poNumber: "PO-A-001",
          status: "RELEASED",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          _count: { goodsReceipts: 1 },
          goodsHandovers: [],
        }),
        findMany: async () => [],
      },
      spk: {
        findUnique: async () => ({
          id: "spk-1",
          projectId: "prj-a",
          spkNumber: "SPK-A-001",
          status: "ACTIVE",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
        }),
        findMany: async () => [],
      },
      progressLog: {
        count: async () => 3,
        findMany: async () => [],
      },
      serviceHandover: {
        findMany: async () => [],
      },
    });

    const prRes = await updatePrAction("pr-1", { status: "Draft" });
    assert.equal(prRes.success, false);
    assert.match(prRes.error || "", /PO aktif/i);

    const poRes = await updatePoAction("po-1", { status: "Cancelled" });
    assert.equal(poRes.success, false);
    assert.match(poRes.error || "", /GR|BAST/i);

    const spkRes = await updateSpkStatusAction("spk-1", "DRAFT");
    assert.equal(spkRes.success, false);
    assert.match(spkRes.error || "", /log progres|BAST Jasa/i);
  });

  it("recordGoodsReceiptAction & deleteGoodsReceiptAction menerapkan pembulatan 4 desimal + epsilon 1e-6 serta menolak hapus GR saat BAST selesai", async () => {
    const poItemState = {
      id: "poi-1",
      poId: "po-1",
      materialName: "Plat Besi 10mm",
      volume: 0.3,
      receivedVolume: 0.1,
      remainingVolume: 0.2,
      unit: "Ton",
      status: "Partially Received",
    };
    let updatedPoProgress: number | null = null;

    activeMockDb = createBaseMockDb({
      purchaseOrder: {
        findUnique: async () => ({
          id: "po-1",
          poNumber: "PO-DEC-01",
          projectId: "prj-a",
          workItemId: null,
          status: "RELEASED",
          deletedAt: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          items: [poItemState],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: { receiptProgressPercent?: number } };
          updatedPoProgress = data.receiptProgressPercent ?? null;
          return { id: "po-1", ...data };
        },
        findMany: async () => [],
      },
      poItem: {
        findUnique: async () => ({ ...poItemState }),
        update: async (args: unknown) => {
          const { data } = args as {
            data: { receivedVolume: number; remainingVolume: number; status: string };
          };
          poItemState.receivedVolume = data.receivedVolume;
          poItemState.remainingVolume = data.remainingVolume;
          poItemState.status = data.status;
          return { ...poItemState };
        },
        findMany: async () => [{ ...poItemState }],
      },
      goodsReceipt: {
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          return {
            id: "gr-1",
            ...data,
            po: { id: "po-1", poNumber: "PO-DEC-01", projectId: "prj-a" },
          };
        },
        findMany: async () => [],
      },
    });

    // 0.1 + 0.2 = 0.30000000000000004 di IEEE-754 -> wajib lolos dengan remainingVolume = 0
    const grOk = await recordGoodsReceiptAction({
      grNumber: "GR-DEC-001",
      poId: "po-1",
      itemId: "poi-1",
      materialName: "Plat Besi 10mm",
      receiptDate: "2026-05-05",
      receivedVolume: 0.2,
      unit: "Ton",
      recordedBy: "PIC Kebun A",
    });
    assert.equal(grOk.success, true);
    assert.equal(poItemState.receivedVolume, 0.3);
    assert.equal(poItemState.remainingVolume, 0);
    assert.equal(poItemState.status, "Received");
    assert.equal(updatedPoProgress, 100);

    // Percobaan terima tambahan melebihi sisa 0 wajib ditolak
    const grOver = await recordGoodsReceiptAction({
      grNumber: "GR-DEC-002",
      poId: "po-1",
      itemId: "poi-1",
      materialName: "Plat Besi 10mm",
      receiptDate: "2026-05-06",
      receivedVolume: 0.01,
      unit: "Ton",
      recordedBy: "PIC Kebun A",
    });
    assert.equal(grOver.success, false);
    assert.match(grOver.error || "", /melebihi sisa pesanan/i);

    // deleteGoodsReceiptAction wajib ditolak jika PO sudah punya BAST COMPLETED
    activeMockDb = createBaseMockDb({
      goodsReceipt: {
        findUnique: async () => ({
          id: "gr-1",
          grNumber: "GR-DEC-001",
          poId: "po-1",
          itemId: "poi-1",
          receivedVolume: 0.2,
          po: {
            id: "po-1",
            projectId: "prj-a",
            workItemId: null,
            deletedAt: null,
            project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
            goodsHandovers: [{ id: "gh-1", status: "COMPLETED" }],
            items: [poItemState],
          },
        }),
        findMany: async () => [],
      },
    });
    const delBlocked = await deleteGoodsReceiptAction("gr-1");
    assert.equal(delBlocked.success, false);
    assert.match(delBlocked.error || "", /BAST Barang berstatus Selesai/i);
  });

  it("recordGoodsHandoverAction & updateGoodsHandoverAction mewajibkan GR 100% sebelum COMPLETED dan melarang downgrade COMPLETED -> PENDING", async () => {
    activeMockDb = createBaseMockDb({
      purchaseOrder: {
        findFirst: async () => ({ id: "po-1", poNumber: "PO-A-001", status: "RELEASED" }),
        findMany: async () => [],
      },
      poItem: {
        findMany: async () => [
          { id: "poi-1", materialName: "Flap Gate", volume: 10, receivedVolume: 6, unit: "Unit" },
        ],
      },
      goodsReceipt: {
        count: async () => 1,
        findMany: async () => [],
      },
      goodsHandover: {
        findFirst: async () => null,
        findUnique: async () => ({
          id: "gh-1",
          poId: "po-1",
          projectId: "prj-a",
          handoverNumber: "BAST-001",
          status: "PENDING",
          po: {
            id: "po-1",
            poNumber: "PO-A-001",
            status: "RELEASED",
            deletedAt: null,
            project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          },
        }),
        findMany: async () => [],
      },
    });

    const createIncomplete = await recordGoodsHandoverAction({
      handoverNumber: "BAST-001",
      poId: "po-1",
      projectId: "prj-a",
      supplierName: "PT Baja",
      handoverDate: "2026-05-10",
      receiverName: "Budi",
      giverName: "Andi",
      status: "COMPLETED",
    });
    assert.equal(createIncomplete.success, false);
    assert.match(createIncomplete.error || "", /100%|belum diterima penuh/i);

    const updateIncomplete = await updateGoodsHandoverAction("gh-1", { status: "COMPLETED" });
    assert.equal(updateIncomplete.success, false);
    assert.match(updateIncomplete.error || "", /100%|belum diterima penuh/i);

    // Downgrade COMPLETED -> PENDING wajib ditolak
    activeMockDb = createBaseMockDb({
      goodsHandover: {
        findUnique: async () => ({
          id: "gh-done",
          poId: "po-1",
          projectId: "prj-a",
          handoverNumber: "BAST-DONE",
          status: "COMPLETED",
          po: {
            id: "po-1",
            poNumber: "PO-A-001",
            status: "CLOSED",
            deletedAt: null,
            project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          },
        }),
        findMany: async () => [],
      },
    });
    const downgradeRes = await updateGoodsHandoverAction("gh-done", { status: "PENDING" });
    assert.equal(downgradeRes.success, false);
    assert.match(downgradeRes.error || "", /tidak|belum bisa diturunkan/i);
  });

  it("recordServiceHandoverAction & updateServiceHandoverAction mewajibkan PHO selesai sebelum FHO COMPLETED dan melarang downgrade COMPLETED -> PENDING", async () => {
    activeMockDb = createBaseMockDb({
      spk: {
        findFirst: async () => ({
          id: "spk-1",
          spkNumber: "SPK-A-001",
          status: "ACTIVE",
          workItemId: "wi-phys-1",
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
        }),
        findMany: async () => [],
      },
      serviceHandover: {
        findMany: async () => [
          { id: "sh-pho", handoverNumber: "PHO-001", handoverType: "PHO", status: "PENDING" },
        ],
        findUnique: async () => ({
          id: "sh-pho-done",
          spkId: "spk-1",
          projectId: "prj-a",
          handoverNumber: "PHO-001",
          handoverType: "PHO",
          status: "COMPLETED",
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          spk: { id: "spk-1", spkNumber: "SPK-A-001", workItemId: "wi-phys-1", deletedAt: null },
        }),
      },
    });

    const fhoWithoutPho = await recordServiceHandoverAction({
      handoverNumber: "FHO-001",
      spkId: "spk-1",
      projectId: "prj-a",
      handoverType: "FHO",
      handoverDate: "2026-06-01",
      receiverName: "Budi",
      giverName: "Kontraktor",
      status: "COMPLETED",
    });
    assert.equal(fhoWithoutPho.success, false);
    assert.match(fhoWithoutPho.error || "", /PHO.*Selesai/i);

    const downgradeService = await updateServiceHandoverAction("sh-pho-done", {
      status: "PENDING",
    });
    assert.equal(downgradeService.success, false);
    assert.match(downgradeService.error || "", /diturunkan kembali ke Pending/i);

    // Jika PHO sudah COMPLETED, pencatatan FHO COMPLETED wajib sukses dan menutup SPK
    let spkClosed = false;
    activeMockDb = createBaseMockDb({
      spk: {
        findFirst: async () => ({
          id: "spk-1",
          spkNumber: "SPK-A-001",
          status: "ACTIVE",
          workItemId: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: { status?: string } };
          if (data.status === "CLOSED") spkClosed = true;
          return { id: "spk-1", ...data };
        },
        findMany: async () => [],
      },
      serviceHandover: {
        findMany: async () => [
          { id: "sh-pho", handoverNumber: "PHO-001", handoverType: "PHO", status: "COMPLETED" },
        ],
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          return { id: "sh-fho", ...data };
        },
      },
    });

    const fhoOk = await recordServiceHandoverAction({
      handoverNumber: "FHO-001",
      spkId: "spk-1",
      projectId: "prj-a",
      handoverType: "FHO",
      handoverDate: "2026-06-15",
      receiverName: "Budi",
      giverName: "Kontraktor",
      status: "COMPLETED",
    });
    assert.equal(fhoOk.success, true);
    assert.equal(spkClosed, true);
  });
});

// ============================================================================
// 7. P2 #8 & P2 #16: closeProjectAction
// ============================================================================
describe("P2 #8 & P2 #16: closeProjectAction guardrail prasyarat, forceClose, dan status akhir", () => {
  it("menahan penutupan bila ada WBS < 100%, PO tanpa BAST selesai, atau SPK terbuka tanpa forceClose", async () => {
    activeMockDb = createBaseMockDb({
      project: {
        findUnique: async () => PROJECT_A,
        findFirst: async () => ({
          ...PROJECT_A,
          workItems: [{ id: "wi-1", progress: 70 }],
          pos: [{ id: "po-1", goodsHandovers: [{ status: "PENDING" }] }],
          spks: [{ id: "spk-1", status: "ACTIVE", serviceHandovers: [] }],
        }),
      },
    });

    const res = await closeProjectAction("prj-a", {
      actualEndDate: "2026-06-01",
      forceClose: false,
    });
    assert.equal(res.success, false);
    assert.match(res.error || "", /1 item WBS belum 100%/i);
    assert.match(res.error || "", /1 PO belum memiliki BAST selesai/i);
    assert.match(res.error || "", /1 SPK belum berstatus Closed/i);

    // forceClose tanpa catatan minimal 5 karakter juga ditolak
    const shortNoteRes = await closeProjectAction("prj-a", {
      actualEndDate: "2026-06-01",
      forceClose: true,
      closingNotes: "ok",
    });
    assert.equal(shortNoteRes.success, false);
  });

  it("mengizinkan forceClose dengan catatan valid dan menolak penutupan proyek COMPLETED atau CANCELLED", async () => {
    let closedStatus: string | null = null;
    let notifInserted = false;

    activeMockDb = createBaseMockDb({
      project: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          if (where.id === "prj-a-done") return PROJECT_A_COMPLETED;
          if (where.id === "prj-a-cancel") return PROJECT_A_CANCELLED;
          return PROJECT_A;
        },
        findFirst: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          if (where.id === "prj-a-done") {
            return { ...PROJECT_A_COMPLETED, workItems: [], pos: [], spks: [] };
          }
          if (where.id === "prj-a-cancel") {
            return { ...PROJECT_A_CANCELLED, workItems: [], pos: [], spks: [] };
          }
          return {
            ...PROJECT_A,
            workItems: [{ id: "wi-1", progress: 80 }],
            pos: [],
            spks: [],
          };
        },
        update: async (args: unknown) => {
          const { data } = args as { data: { status: string } };
          closedStatus = data.status;
          return { ...PROJECT_A, ...data };
        },
      },
      user: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          return USERS[where.id] ?? null;
        },
        findMany: async () => [USERS["u-admin"], USERS["u-approver-a"]],
      },
      notification: {
        createMany: async () => {
          notifInserted = true;
          return { count: 2 };
        },
      },
    });

    const forceRes = await closeProjectAction("prj-a", {
      actualEndDate: "2026-06-01",
      forceClose: true,
      closingNotes: "Ditutup sesuai berita acara keputusan manajemen kebun.",
    });
    assert.equal(forceRes.success, true);
    assert.equal(closedStatus, "COMPLETED");
    assert.equal(notifInserted, true);

    const alreadyDoneRes = await closeProjectAction("prj-a-done", {
      actualEndDate: "2026-06-01",
    });
    assert.equal(alreadyDoneRes.success, false);
    assert.match(alreadyDoneRes.error || "", /sudah berstatus Selesai/i);

    const cancelledRes = await closeProjectAction("prj-a-cancel", {
      actualEndDate: "2026-06-01",
    });
    assert.equal(cancelledRes.success, false);
    assert.match(cancelledRes.error || "", /dibatalkan/i);
  });
});

// ============================================================================
// 8. P2 #2, P2 #3, P2 #16: comments.ts (filter RBAC mention & delete cleanup)
// ============================================================================
describe("P2 #2, P2 #3, P2 #16: addCommentAction filter RBAC mention dan deleteCommentAction cleanup", () => {
  it("addCommentAction menyaring mention pengguna lintas PT agar tidak tersimpan dan tidak menerima notifikasi", async () => {
    let savedMentionedIds: string[] = [];
    let notifiedUserIds: string[] = [];

    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          return USERS[where.id] ?? null;
        },
        findMany: async () => [
          USERS["u-admin"],
          USERS["u-approver-a"],
          USERS["u-pic-b"], // lintas PT (cmp-b), harus disaring keluar!
        ],
      },
      projectComment: {
        create: async (args: unknown) => {
          const { data } = args as { data: { mentionedUserIds: string[]; content: string } };
          savedMentionedIds = data.mentionedUserIds;
          return { id: "cmt-1", ...data };
        },
      },
      notification: {
        createMany: async (args: unknown) => {
          const { data } = args as { data: Array<{ userId: string }> };
          notifiedUserIds = data.map((row) => row.userId);
          return { count: data.length };
        },
      },
    });

    const res = await addCommentAction({
      projectId: "prj-a",
      content: "Mohon tinjauan progres pintu air minggu ini.",
      mentionedUserIds: ["u-admin", "u-approver-a", "u-pic-b"],
    });

    assert.equal(res.success, true);
    assert.deepEqual(savedMentionedIds.sort(), ["u-admin", "u-approver-a"]);
    assert.equal(savedMentionedIds.includes("u-pic-b"), false);
    assert.deepEqual(notifiedUserIds.sort(), ["u-admin", "u-approver-a"]);
    assert.equal(notifiedUserIds.includes("u-pic-b"), false);
  });

  it("deleteCommentAction menolak penghapusan pada proyek soft-deleted dan membersihkan StorageObject pada proyek aktif", async () => {
    activeMockDb = createBaseMockDb({
      projectComment: {
        findUnique: async () => ({
          id: "cmt-del",
          projectId: "prj-a-del",
          userId: "u-pic-a",
          userName: "PIC Kebun A",
          content: "Komentar di proyek arsip",
          project: { id: "prj-a-del", name: "Proyek Di Tempat Sampah", deletedAt: PROJECT_A_DELETED.deletedAt },
          attachments: [],
        }),
      },
    });

    const softDeletedRes = await deleteCommentAction("cmt-del");
    assert.equal(softDeletedRes.success, false);
    assert.match(softDeletedRes.error || "", /Tempat Sampah|diarsipkan/i);

    const r2FileId = encodeR2FileId("projects/PRJ-A/1700000000-dddd1111-diskusi.pdf");
    let commentDeleted = false;
    let deletedStorageFileIds: string[] = [];

    activeMockDb = createBaseMockDb({
      projectComment: {
        findUnique: async () => ({
          id: "cmt-active",
          projectId: "prj-a",
          userId: "u-pic-a",
          userName: "PIC Kebun A",
          content: "Komentar dengan lampiran",
          project: { id: "prj-a", name: "Pintu Air Kebun A", deletedAt: null },
          attachments: [
            {
              fileUrl: `/api/files/${r2FileId}/download`,
              googleDriveFileId: r2FileId,
            },
          ],
        }),
        delete: async () => {
          commentDeleted = true;
          return { id: "cmt-active" };
        },
      },
      storageObject: {
        findMany: async () => [{ fileId: r2FileId }],
        deleteMany: async (args: unknown) => {
          const { where } = args as { where: { fileId?: { in?: string[] } } };
          deletedStorageFileIds = where.fileId?.in ?? [];
          return { count: deletedStorageFileIds.length };
        },
      },
    });

    const activeRes = await deleteCommentAction("cmt-active");
    assert.equal(activeRes.success, true);
    assert.equal(commentDeleted, true);
    assert.deepEqual(deletedStorageFileIds, [r2FileId]);
  });
});

// ============================================================================
// 9. P2 #5: users.ts & master-data.ts (sessionVersion & rate limit sandi)
// ============================================================================
describe("P2 #5: Increment sessionVersion saat ganti/reset sandi dan rate limit ubah kata sandi", () => {
  it("changeCurrentUserPasswordAction menaikkan sessionVersion dan menegakkan rate limit 5 percobaan per pengguna", async () => {
    setActiveUser("u-pic-a");
    await resetRateLimit("password-change:user:u-pic-a");

    const currentHash = await bcrypt.hash("SandiLama123", 4);
    let lastUserUpdateData: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async () => ({
          ...USERS["u-pic-a"],
          passwordHash: currentHash,
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          lastUserUpdateData = data;
          return { id: "u-pic-a" };
        },
      },
    });

    // Percobaan ke-1 berhasil dan menaikkan sessionVersion: { increment: 1 }
    const okRes = await changeCurrentUserPasswordAction({
      currentPassword: "SandiLama123",
      newPassword: "SandiBaru456",
      confirmPassword: "SandiBaru456",
    });
    assert.equal(okRes.success, true);
    assert.ok(lastUserUpdateData);
    assert.deepEqual((lastUserUpdateData as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });

    // Percobaan ke-2 s.d. ke-5 (salah kata sandi) menghabiskan kuota 5 percobaan
    for (let attempt = 2; attempt <= 5; attempt += 1) {
      const wrongRes = await changeCurrentUserPasswordAction({
        currentPassword: "SalahPassword",
        newPassword: "SandiBaru789",
        confirmPassword: "SandiBaru789",
      });
      assert.equal(wrongRes.success, false);
      assert.match(wrongRes.error || "", /belum cocok/i);
    }

    // Percobaan ke-6 wajib diblokir oleh rate limit
    const rateLimitedRes = await changeCurrentUserPasswordAction({
      currentPassword: "SandiLama123",
      newPassword: "SandiBaru999",
      confirmPassword: "SandiBaru999",
    });
    assert.equal(rateLimitedRes.success, false);
    assert.match(rateLimitedRes.error || "", /Terlalu banyak percobaan/i);

    await resetRateLimit("password-change:user:u-pic-a");
  });

  it("updateMasterDataUserAction menaikkan sessionVersion saat Admin mereset sandi dan tidak menaikkannya saat sandi tidak diubah", async () => {
    setActiveUser("u-admin");
    let updateDataWithPassword: Record<string, unknown> | null = null;
    let updateDataWithoutPassword: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          return USERS[where.id] ?? null;
        },
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          if (data.passwordHash) {
            updateDataWithPassword = data;
          } else {
            updateDataWithoutPassword = data;
          }
          return { ...USERS["u-pic-a"], name: (data.name as string) || USERS["u-pic-a"].name };
        },
      },
    });

    const resetRes = await updateMasterDataUserAction("u-pic-a", {
      password: "ResetSandiBaru123",
    });
    assert.equal(resetRes.success, true);
    assert.ok(updateDataWithPassword);
    assert.deepEqual((updateDataWithPassword as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });

    const profileOnlyRes = await updateMasterDataUserAction("u-pic-a", {
      name: "PIC Kebun A Baru",
    });
    assert.equal(profileOnlyRes.success, true);
    assert.ok(updateDataWithoutPassword);
    assert.equal((updateDataWithoutPassword as Record<string, unknown>).sessionVersion, undefined);
  });

  it("updateMasterDataUserAction & deleteMasterDataUserAction menaikkan sessionVersion saat role, isActive, assignedCompanyIds berubah atau saat akun dinonaktifkan", async () => {
    setActiveUser("u-admin");
    let lastUpdateData: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          return USERS[where.id] ?? null;
        },
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          lastUpdateData = data;
          return { ...USERS["u-pic-a"], ...data };
        },
      },
      company: {
        findMany: async (args: unknown) => {
          const ids = (args as { where?: { id?: { in?: string[] } } })?.where?.id?.in ?? [];
          return ["cmp-a", "cmp-b"]
            .filter((cid) => ids.includes(cid))
            .map((id) => ({ id }));
        },
      },
    });

    // Ubah role -> sessionVersion naik
    lastUpdateData = null;
    const roleRes = await updateMasterDataUserAction("u-pic-a", { role: "APPROVER" });
    assert.equal(roleRes.success, true);
    assert.deepEqual((lastUpdateData as unknown as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });

    // Ubah status aktif -> sessionVersion naik
    lastUpdateData = null;
    const statusRes = await updateMasterDataUserAction("u-pic-a", { status: "Inactive" });
    assert.equal(statusRes.success, true);
    assert.deepEqual((lastUpdateData as unknown as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });

    // Ubah assignedCompanyIds -> sessionVersion naik
    lastUpdateData = null;
    const companyRes = await updateMasterDataUserAction("u-pic-a", {
      assignedCompanyIds: ["cmp-a", "cmp-b"],
    });
    assert.equal(companyRes.success, true);
    assert.deepEqual((lastUpdateData as unknown as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });

    // assignedCompanyIds sama persis -> sessionVersion tidak naik
    lastUpdateData = null;
    const sameCompanyRes = await updateMasterDataUserAction("u-pic-a", {
      assignedCompanyIds: ["cmp-a"],
    });
    assert.equal(sameCompanyRes.success, true);
    assert.equal((lastUpdateData as unknown as Record<string, unknown>).sessionVersion, undefined);

    // Deaktivasi di deleteMasterDataUserAction -> sessionVersion naik
    lastUpdateData = null;
    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const { where } = args as { where: { id: string } };
          return USERS[where.id] ?? null;
        },
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          lastUpdateData = data;
          return { ...USERS["u-pic-a"], ...data };
        },
      },
      project: {
        findUnique: async () => PROJECT_A,
        count: async () => 1,
      },
    });
    const deactivateRes = await deleteMasterDataUserAction("u-pic-a");
    assert.equal(deactivateRes.success, true);
    assert.equal("deactivated" in deactivateRes ? deactivateRes.deactivated : false, true);
    assert.equal((lastUpdateData as unknown as Record<string, unknown>).isActive, false);
    assert.deepEqual((lastUpdateData as unknown as Record<string, unknown>).sessionVersion, {
      increment: 1,
    });
  });
});

// ============================================================================
// 10. BE-04, BE-05, BE-07: Guard CLOSED/CANCELLED, Role APPROVER Eval Vendor, TOCTOU PR/USPK
// ============================================================================
describe("Gelombang 1 BE Workflow Guardrails: BE-04, BE-05, BE-07", () => {
  it("BE-04: memblokir mutasi afce, procurement, dan services pada proyek COMPLETED dan CANCELLED", async () => {
    setActiveUser("u-pic-a");
    activeMockDb = createBaseMockDb({
      afce: {
        findFirst: async () => ({ id: "afce-done", status: "APPROVED" }),
        findUnique: async () => ({
          id: "afce-done",
          projectId: "prj-a-done",
          afceNumber: "AFCE-DONE",
          amount: 100_000_000,
          status: "PENDING_APPROVAL",
          deletedAt: null,
          project: PROJECT_A_COMPLETED,
          approvalMatrixLevels: [],
        }),
      },
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-done", status: "RELEASED", prNumber: "PR-DONE" }),
        findUnique: async () => ({
          id: "pr-done",
          projectId: "prj-a-done",
          prNumber: "PR-DONE",
          deletedAt: null,
          project: PROJECT_A_COMPLETED,
        }),
      },
      vendorEvaluation: {
        findFirst: async () => ({ id: "ve-done", prId: "pr-done", result: "RECOMMENDED" }),
      },
      uspk: {
        findUnique: async () => ({
          id: "uspk-cancel",
          projectId: "prj-a-cancel",
          uspkNumber: "USPK-CANCEL",
          status: "APPROVED",
          deletedAt: null,
          project: PROJECT_A_CANCELLED,
          technicalEvaluations: [{ id: "te-cancel", result: "RECOMMENDED" }],
          spks: [],
        }),
      },
      spk: {
        findFirst: async () => null,
        findUnique: async () => ({
          id: "spk-cancel",
          projectId: "prj-a-cancel",
          spkNumber: "SPK-CANCEL",
          status: "ACTIVE",
          deletedAt: null,
          project: PROJECT_A_CANCELLED,
        }),
      },
    });

    const afceCreateDone = await createAfceAction({
      projectId: "prj-a-done",
      afceNumber: "AFCE-BLOCKED-1",
      value: 100_000_000,
      status: "Draft",
    });
    assert.equal(afceCreateDone.success, false);
    assert.match(afceCreateDone.error || "", /Selesai atau Dibatalkan/i);

    const afceUpdateDone = await updateAfceAction("afce-done", { afceNumber: "AFCE-NEW" });
    assert.equal(afceUpdateDone.success, false);
    assert.match(afceUpdateDone.error || "", /Selesai atau Dibatalkan/i);

    const prCreateDone = await createPrAction({
      prNumber: "PR-BLOCKED-1",
      projectId: "prj-a-done",
      releaseDate: "2026-05-10",
      prType: "Material",
      description: "Pengadaan pada proyek selesai",
      status: "Draft",
    });
    assert.equal(prCreateDone.success, false);
    assert.match(prCreateDone.error || "", /Selesai atau Dibatalkan/i);

    const poCreateCancel = await createPoAction({
      poNumber: "PO-BLOCKED-1",
      relatedPrId: "pr-done",
      projectId: "prj-a-cancel",
      supplierName: "PT Baja",
      poDate: "2026-05-12",
      poValue: 5_000_000,
      status: "Draft",
      items: [
        {
          materialName: "Batu",
          volume: 10,
          unit: "m3",
          unitPrice: 500_000,
          totalPrice: 5_000_000,
        },
      ],
    });
    assert.equal(poCreateCancel.success, false);
    assert.match(poCreateCancel.error || "", /Selesai atau Dibatalkan/i);

    const uspkCreateCancel = await createUspkAction({
      projectId: "prj-a-cancel",
      uspkNumber: "USPK-BLOCKED-1",
      vendorName: "CV Karya",
      scope: "Pekerjaan jalan",
      value: 50_000_000,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
      status: "DRAFT",
    });
    assert.equal(uspkCreateCancel.success, false);
    assert.match(uspkCreateCancel.error || "", /Selesai atau Dibatalkan/i);

    const spkCreateCancel = await createSpkAction({
      uspkId: "uspk-cancel",
      projectId: "prj-a-cancel",
      spkNumber: "SPK-BLOCKED-1",
      vendorName: "CV Karya",
      value: 50_000_000,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
      status: "DRAFT",
    });
    assert.equal(spkCreateCancel.success, false);
    assert.match(spkCreateCancel.error || "", /Selesai atau Dibatalkan/i);

    setActiveUser("u-approver-a");
    const evalVendorDone = await recordVendorEvaluationAction({
      prId: "pr-done",
      supplierName: "PT Baja",
      evaluatorName: "Approver PT A",
      evaluatorJabatan: "Regional Head",
      evaluationDate: "2026-05-12",
      result: "RECOMMENDED",
      score: 90,
      notes: "Baik",
    });
    assert.equal(evalVendorDone.success, false);
    assert.match(evalVendorDone.error || "", /Selesai atau Dibatalkan/i);

    const techEvalCancel = await recordTechnicalEvaluationAction({
      uspkId: "uspk-cancel",
      evaluatorName: "Approver PT A",
      evaluatorJabatan: "Regional Head",
      evaluationDate: "2026-05-12",
      result: "RECOMMENDED",
      rekomendasi: "Lanjut",
      score: 90,
      notes: "Baik",
    });
    assert.equal(techEvalCancel.success, false);
    assert.match(techEvalCancel.error || "", /Selesai atau Dibatalkan/i);
  });

  it("BE-05: recordVendorEvaluationAction mengizinkan APPROVER pada PT proyek dan menolak lintas PT / VIEWER", async () => {
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findUnique: async () => ({
          id: "pr-a-1",
          projectId: "prj-a",
          prNumber: "PR-A-001",
          deletedAt: null,
          project: PROJECT_A,
        }),
      },
      vendorEvaluation: {
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          return { id: "ve-new-1", ...data };
        },
      },
    });

    setActiveUser("u-viewer-a");
    const viewerRes = await recordVendorEvaluationAction({
      prId: "pr-a-1",
      supplierName: "CV Material",
      evaluatorName: "Viewer",
      evaluationDate: "2026-05-12",
      result: "RECOMMENDED",
      score: 85,
      notes: "Catatan",
    });
    assert.equal(viewerRes.success, false);
    assert.match(viewerRes.error || "", /izin/i);

    setActiveUser("u-approver-b");
    const crossPtRes = await recordVendorEvaluationAction({
      prId: "pr-a-1",
      supplierName: "CV Material",
      evaluatorName: "Approver PT B",
      evaluationDate: "2026-05-12",
      result: "RECOMMENDED",
      score: 85,
      notes: "Catatan",
    });
    assert.equal(crossPtRes.success, false);
    assert.match(crossPtRes.error || "", /perusahaan \(PT\)/i);

    setActiveUser("u-approver-a");
    const approverRes = await recordVendorEvaluationAction({
      prId: "pr-a-1",
      supplierName: "CV Material",
      evaluatorName: "Approver PT A",
      evaluatorJabatan: "Regional Head",
      evaluationDate: "2026-05-12",
      result: "RECOMMENDED",
      score: 92,
      notes: "Harga kompetitif",
    });
    assert.equal(approverRes.success, true);
  });

  it("BE-07: createPrAction dan createUspkAction mengunci baris dan memvalidasi ulang AFCE APPROVED di dalam transaksi untuk menutup TOCTOU", async () => {
    setActiveUser("u-pic-a");

    // Simulasi TOCTOU pada createPrAction: di luar transaksi AFCE masih APPROVED,
    // tetapi saat masuk $transaction (setelah lock FOR UPDATE) status AFCE sudah berubah sehingga findFirst dalam tx mengembalikan null.
    let prCallCount = 0;
    const prQueryRaws: string[] = [];
    activeMockDb = createBaseMockDb({
      $queryRaw: async (strings: unknown) => {
        prQueryRaws.push(Array.isArray(strings) ? strings.join("?") : String(strings));
        return [];
      },
      afce: {
        findFirst: async () => {
          prCallCount += 1;
          return prCallCount === 1 ? { id: "afce-a-1", status: "APPROVED" } : null;
        },
      },
    });

    const prToctouRes = await createPrAction({
      prNumber: "PR-TOCTOU-01",
      projectId: "prj-a",
      releaseDate: "2026-05-10",
      prType: "Material",
      description: "Uji TOCTOU PR",
      status: "Draft",
    });
    assert.equal(prToctouRes.success, false);
    assert.match(prToctouRes.error || "", /AFCE proyek berstatus Disetujui/i);
    assert.ok(prQueryRaws.some((q) => q.includes("FROM projects") && q.includes("FOR UPDATE")));
    assert.ok(prQueryRaws.some((q) => q.includes("FROM afce") && q.includes("FOR UPDATE")));

    // Simulasi TOCTOU pada createUspkAction
    let uspkCallCount = 0;
    const uspkQueryRaws: string[] = [];
    activeMockDb = createBaseMockDb({
      $queryRaw: async (strings: unknown) => {
        uspkQueryRaws.push(Array.isArray(strings) ? strings.join("?") : String(strings));
        return [];
      },
      afce: {
        findFirst: async () => {
          uspkCallCount += 1;
          return uspkCallCount === 1 ? { id: "afce-a-1", status: "APPROVED" } : null;
        },
      },
    });

    const uspkToctouRes = await createUspkAction({
      projectId: "prj-a",
      uspkNumber: "USPK-TOCTOU-01",
      vendorName: "PT Jasa Sawit",
      scope: "Perawatan parit",
      value: 75_000_000,
      startDate: "2026-05-10",
      endDate: "2026-06-10",
      status: "DRAFT",
    });
    assert.equal(uspkToctouRes.success, false);
    assert.match(uspkToctouRes.error || "", /AFCE proyek berstatus Disetujui/i);
    assert.ok(uspkQueryRaws.some((q) => q.includes("FROM projects") && q.includes("FOR UPDATE")));
    assert.ok(uspkQueryRaws.some((q) => q.includes("FROM afce") && q.includes("FOR UPDATE")));
  });
});
