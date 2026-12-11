import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { encodeR2FileId } from "@/server/cloudflare-r2";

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

let createAfceAction: typeof import("@/server/actions/afce").createAfceAction;
let processAfceApprovalAction: typeof import("@/server/actions/afce").processAfceApprovalAction;
let createPrAction: typeof import("@/server/actions/procurement").createPrAction;
let createPoAction: typeof import("@/server/actions/procurement").createPoAction;
let createUspkAction: typeof import("@/server/actions/services").createUspkAction;
let createSpkAction: typeof import("@/server/actions/services").createSpkAction;
let addAttachmentAction: typeof import("@/server/actions/attachments").addAttachmentAction;
let deleteMasterDataCompanyAction: typeof import("@/server/actions/master-data").deleteMasterDataCompanyAction;
let deleteMasterDataLocationAction: typeof import("@/server/actions/master-data").deleteMasterDataLocationAction;
let deleteMasterDataUserAction: typeof import("@/server/actions/master-data").deleteMasterDataUserAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({ createAfceAction, processAfceApprovalAction } = await import("@/server/actions/afce"));
  ({ createPrAction, createPoAction } = await import("@/server/actions/procurement"));
  ({ createUspkAction, createSpkAction } = await import("@/server/actions/services"));
  ({ addAttachmentAction } = await import("@/server/actions/attachments"));
  ({
    deleteMasterDataCompanyAction,
    deleteMasterDataLocationAction,
    deleteMasterDataUserAction,
  } = await import("@/server/actions/master-data"));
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
  },
  "u-pic-a1": {
    id: "u-pic-a1",
    name: "PIC Utama PT A",
    email: "pic-a1@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun A1",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
  },
  "u-pic-a2": {
    id: "u-pic-a2",
    name: "PIC Lain PT A",
    email: "pic-a2@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun A1",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
  },
  "u-pic-b1": {
    id: "u-pic-b1",
    name: "PIC PT B",
    email: "pic-b1@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun B1",
    assignedCompanyIds: ["cmp-b"],
    isActive: true,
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
  },
};

const PROJECTS: Record<string, Record<string, unknown>> = {
  "prj-a": {
    id: "prj-a",
    name: "Normalisasi Parit PT A",
    projectCode: "PRJ-A-01",
    picId: "u-pic-a1",
    createdById: "u-pic-a1",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1", "loc-a2"],
    deletedAt: null,
  },
  "prj-b": {
    id: "prj-b",
    name: "Jembatan Beton PT B",
    projectCode: "PRJ-B-01",
    picId: "u-pic-b1",
    createdById: "u-pic-b1",
    companyId: "cmp-b",
    locationId: "loc-b1",
    locationIds: ["loc-b1"],
    deletedAt: null,
  },
};

function createBaseMockDb(overrides: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {}): MockDbShape {
  const auditLogs: unknown[] = [];

  const base: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {
    user: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? USERS[where.id] ?? null : null;
      },
      update: async (args: unknown) => args,
      delete: async (args: unknown) => args,
    },
    project: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? PROJECTS[where.id] ?? null : null;
      },
      update: async (args: unknown) => args,
      count: async () => 0,
    },
    estateLocation: {
      findMany: async () => [],
      findUnique: async () => null,
      count: async () => 0,
      delete: async (args: unknown) => args,
    },
    estateBlock: {
      count: async () => 0,
    },
    company: {
      findUnique: async () => null,
      delete: async (args: unknown) => args,
    },
    approvalMatrixRule: {
      findMany: async () => [
        {
          id: "tier-1",
          tierName: "Tier 1",
          minValue: 0,
          maxValue: 500000000,
          levels: ["WM", "EM"],
          active: true,
        },
      ],
    },
    afce: {
      findFirst: async () => null,
      findUnique: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "afce-created-1",
        ...(args as { data: Record<string, unknown> }).data,
        approvalMatrixLevels: [],
        approvalRecords: [],
      }),
      update: async (args: unknown) => args,
    },
    afceApprovalLevel: {
      findMany: async () => [],
      update: async (args: unknown) => args,
    },
    afceApprovalRecord: {
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => args,
    },
    workItem: {
      findFirst: async () => null,
    },
    purchaseRequisition: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "pr-created-1",
        ...(args as { data: Record<string, unknown> }).data,
        project: PROJECTS["prj-a"],
      }),
    },
    vendorEvaluation: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
    },
    purchaseOrder: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "po-created-1",
        ...(args as { data: Record<string, unknown> }).data,
        project: PROJECTS["prj-a"],
        items: [],
      }),
    },
    goodsReceipt: {
      findMany: async () => [],
      count: async () => 0,
    },
    goodsHandover: {
      findMany: async () => [],
      count: async () => 0,
    },
    uspk: {
      findFirst: async () => null,
      findUnique: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "uspk-created-1",
        ...(args as { data: Record<string, unknown> }).data,
        project: PROJECTS["prj-a"],
      }),
    },
    technicalEvaluation: {
      findMany: async () => [],
      count: async () => 0,
    },
    spk: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "spk-created-1",
        ...(args as { data: Record<string, unknown> }).data,
        project: PROJECTS["prj-a"],
      }),
    },
    serviceHandover: {
      findMany: async () => [],
      count: async () => 0,
    },
    progressLog: {
      findMany: async () => [],
      count: async () => 0,
    },
    scheduleRevision: {
      findMany: async () => [],
    },
    projectComment: {
      findFirst: async () => null,
      count: async () => 0,
    },
    projectAttachment: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async (args: unknown) => ({
        id: "att-created-1",
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    storageObject: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    auditLog: {
      count: async () => 0,
      create: async (args: unknown) => {
        auditLogs.push(args);
        return { id: `audit-${auditLogs.length}` };
      },
    },
  };

  for (const [modelName, methods] of Object.entries(overrides)) {
    base[modelName] = { ...(base[modelName] || {}), ...methods };
  }

  return {
    $queryRaw: async () => [],
    $transaction: async (fn: (tx: MockDbShape) => Promise<unknown>) => fn(dbProxy),
    ...base,
  };
}

beforeEach(() => {
  process.env.TEST_AUTH_USER_ID = "u-admin";
  activeMockDb = createBaseMockDb();
});

after(() => {
  globalForPrisma.prisma = previousGlobalPrisma;
  if (previousTestAuthUserId === undefined) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = previousTestAuthUserId;
  }
});

describe("Server Actions Integration: isolasi PT fail-closed & kepemilikan PIC", () => {
  it("menolak sesi tidak terautentikasi dan menolak PIC PT B mengelola proyek PT A (fail-closed)", async () => {
    process.env.TEST_AUTH_USER_ID = "__ANON__";
    const unauthRes = await createAfceAction({
      projectId: "prj-a",
      afceNumber: "AFCE-001",
      value: 100000000,
      status: "Draft",
    });
    assert.equal(unauthRes.success, false);
    assert.match(unauthRes.error || "", /sesi/i);

    process.env.TEST_AUTH_USER_ID = "u-pic-b1";
    const crossPtRes = await createAfceAction({
      projectId: "prj-a",
      afceNumber: "AFCE-002",
      value: 100000000,
      status: "Draft",
    });
    assert.equal(crossPtRes.success, false);
    assert.match(crossPtRes.error || "", /perusahaan \(PT\)/i);
  });

  it("menolak PIC lain dalam PT yang sama tetapi mengizinkan PIC pemilik proyek", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a2";
    const otherPicRes = await createAfceAction({
      projectId: "prj-a",
      afceNumber: "AFCE-003",
      value: 100000000,
      status: "Draft",
    });
    assert.equal(otherPicRes.success, false);
    assert.match(otherPicRes.error || "", /Admin atau PIC proyek/i);

    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    const ownerRes = await createAfceAction({
      projectId: "prj-a",
      afceNumber: "AFCE-004",
      value: 125000000,
      status: "Pending Approval",
    });
    assert.equal(ownerRes.success, true);
  });
});

describe("Server Actions Integration: guardrail AFCE & otorisasi approval", () => {
  it("menolak pembuatan AFCE kedua ketika proyek masih memiliki AFCE aktif non-Rejected", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    activeMockDb = createBaseMockDb({
      afce: {
        findFirst: async () => ({
          id: "afce-existing",
          afceNumber: "AFCE-EXISTING-01",
          status: "PENDING_APPROVAL",
        }),
      },
    });

    const res = await createAfceAction({
      projectId: "prj-a",
      afceNumber: "AFCE-DUP-01",
      value: 150000000,
      status: "Pending Approval",
    });

    assert.equal(res.success, false);
    assert.match(res.error || "", /AFCE aktif/i);
  });

  it("menolak Approver PT B menyetujui AFCE proyek PT A dan meloloskan Approver PT A", async () => {
    const mockAfce = {
      id: "afce-pending-a",
      projectId: "prj-a",
      afceNumber: "AFCE-A-01",
      status: "PENDING_APPROVAL",
      currentLevel: 1,
      requiredLevels: 1,
      deletedAt: null,
      project: PROJECTS["prj-a"],
      approvalMatrixLevels: [
        {
          id: "lvl-1",
          afceId: "afce-pending-a",
          level: 1,
          code: "WM",
          label: "Water Management",
          isRequired: true,
          status: "Pending",
        },
      ],
    };

    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => mockAfce,
        update: async (args: unknown) => ({
          ...mockAfce,
          ...(args as { data: Record<string, unknown> }).data,
        }),
      },
      afceApprovalLevel: {
        findMany: async () => [
          {
            ...mockAfce.approvalMatrixLevels[0],
            status: "Approved",
          },
        ],
        update: async (args: unknown) => args,
      },
    });

    process.env.TEST_AUTH_USER_ID = "u-approver-b";
    const deniedRes = await processAfceApprovalAction({
      afceId: "afce-pending-a",
      action: "Approve",
      approverName: "Approver PT B",
      approverRole: "Water Management",
      note: "Coba lintas PT",
    });
    assert.equal(deniedRes.success, false);
    assert.match(deniedRes.error || "", /perusahaan \(PT\)/i);

    process.env.TEST_AUTH_USER_ID = "u-approver-a";
    const approvedRes = await processAfceApprovalAction({
      afceId: "afce-pending-a",
      action: "Approve",
      approverName: "Approver PT A",
      approverRole: "Water Management",
      note: "Disetujui sesuai SAP",
    });
    assert.equal(approvedRes.success, true);
    assert.equal(
      (approvedRes as { afce?: { status?: string } }).afce?.status,
      "APPROVED"
    );
  });
});

describe("Server Actions Integration: guardrail jalur Barang (PR -> PO)", () => {
  it("menolak PR sebelum AFCE proyek berstatus Disetujui dan meloloskan PR saat AFCE sudah APPROVED", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";

    const blockedPr = await createPrAction({
      prNumber: "PR-2026-001",
      projectId: "prj-a",
      releaseDate: "2026-05-10",
      prType: "Material",
      description: "Pengadaan batu split",
      status: "Released",
    });
    assert.equal(blockedPr.success, false);
    assert.match(blockedPr.error || "", /AFCE proyek berstatus Disetujui/i);

    activeMockDb = createBaseMockDb({
      afce: {
        findFirst: async () => ({ id: "afce-approved-a", status: "APPROVED" }),
      },
    });
    const okPr = await createPrAction({
      prNumber: "PR-2026-001",
      projectId: "prj-a",
      releaseDate: "2026-05-10",
      prType: "Material",
      description: "Pengadaan batu split",
      status: "Released",
    });
    assert.equal(okPr.success, true);
  });

  it("mewajibkan PR berstatus RELEASED dan memiliki Evaluasi Vendor RECOMMENDED sebelum menerbitkan PO", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    const poPayload = {
      poNumber: "PO-2026-001",
      relatedPrId: "pr-a-1",
      projectId: "prj-a",
      supplierName: "CV Sumber Material",
      poDate: "2026-05-12",
      poValue: 1, // Sengaja kecil; server harus menghitung ulang dari item
      status: "Released",
      items: [
        {
          materialName: "Semen Portland",
          volume: 100,
          unit: "Sak",
          unitPrice: 75000,
          totalPrice: 7500000,
        },
      ],
    };

    // 1. PR masih DRAFT -> ditolak
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-a-1", status: "DRAFT", prNumber: "PR-2026-001" }),
      },
    });
    const draftPrRes = await createPoAction(poPayload);
    assert.equal(draftPrRes.success, false);
    assert.match(draftPrRes.error || "", /Released/i);

    // 2. PR sudah RELEASED tetapi belum ada Evaluasi Vendor RECOMMENDED -> ditolak
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-a-1", status: "RELEASED", prNumber: "PR-2026-001" }),
      },
      vendorEvaluation: {
        findFirst: async () => null,
      },
    });
    const noEvalRes = await createPoAction(poPayload);
    assert.equal(noEvalRes.success, false);
    assert.match(noEvalRes.error || "", /Evaluasi rekanan/i);

    // 3. PR RELEASED + Evaluasi Vendor RECOMMENDED -> sukses dan poValue dihitung di server
    let savedPoValue = 0;
    activeMockDb = createBaseMockDb({
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-a-1", status: "RELEASED", prNumber: "PR-2026-001" }),
      },
      vendorEvaluation: {
        findFirst: async () => ({ id: "ve-1", prId: "pr-a-1", result: "RECOMMENDED" }),
      },
      purchaseOrder: {
        create: async (args: unknown) => {
          const data = (args as { data: Record<string, unknown> }).data;
          savedPoValue = Number(data.poValue);
          return {
            id: "po-ok-1",
            ...data,
            project: PROJECTS["prj-a"],
            items: [],
          };
        },
      },
    });
    const okPoRes = await createPoAction(poPayload);
    assert.equal(okPoRes.success, true);
    assert.equal(savedPoValue, 7500000);
  });
});

describe("Server Actions Integration: guardrail jalur Jasa (USPK -> SPK)", () => {
  it("menolak USPK langsung APPROVED dan menolak USPK sebelum AFCE APPROVED", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";

    const directApproved = await createUspkAction({
      projectId: "prj-a",
      uspkNumber: "USPK-2026-01",
      vendorName: "PT Kontraktor Sawit",
      scope: "Pengerukan parit utama sepanjang 2 km",
      value: 200000000,
      startDate: "2026-05-15",
      endDate: "2026-06-15",
      status: "APPROVED",
    });
    assert.equal(directApproved.success, false);
    assert.match(directApproved.error || "", /Evaluasi teknis/i);

    const noAfce = await createUspkAction({
      projectId: "prj-a",
      uspkNumber: "USPK-2026-01",
      vendorName: "PT Kontraktor Sawit",
      scope: "Pengerukan parit utama sepanjang 2 km",
      value: 200000000,
      startDate: "2026-05-15",
      endDate: "2026-06-15",
      status: "SUBMITTED",
    });
    assert.equal(noAfce.success, false);
    assert.match(noAfce.error || "", /AFCE proyek berstatus Disetujui/i);

    activeMockDb = createBaseMockDb({
      afce: {
        findFirst: async () => ({ id: "afce-approved-a" }),
      },
    });
    const okUspk = await createUspkAction({
      projectId: "prj-a",
      uspkNumber: "USPK-2026-01",
      vendorName: "PT Kontraktor Sawit",
      scope: "Pengerukan parit utama sepanjang 2 km",
      value: 200000000,
      startDate: "2026-05-15",
      endDate: "2026-06-15",
      status: "SUBMITTED",
    });
    assert.equal(okUspk.success, true);
  });

  it("menegakkan guardrail evaluasi teknis terbaru RECOMMENDED dan aturan 1 USPK untuk 1 SPK aktif", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    const spkPayload = {
      uspkId: "uspk-a-1",
      projectId: "prj-a",
      spkNumber: "SPK-2026-01",
      vendorName: "PT Kontraktor Sawit",
      value: 200000000,
      startDate: "2026-05-20",
      endDate: "2026-06-30",
      status: "ACTIVE",
    };

    // 1. Evaluasi teknis terbaru NOT_RECOMMENDED -> ditolak
    activeMockDb = createBaseMockDb({
      uspk: {
        findUnique: async () => ({
          id: "uspk-a-1",
          projectId: "prj-a",
          uspkNumber: "USPK-2026-01",
          status: "APPROVED",
          deletedAt: null,
          technicalEvaluations: [{ id: "te-1", result: "NOT_RECOMMENDED" }],
        }),
      },
    });
    const badEvalRes = await createSpkAction(spkPayload);
    assert.equal(badEvalRes.success, false);
    assert.match(badEvalRes.error || "", /Evaluasi teknis/i);

    // 2. USPK sudah punya SPK aktif -> ditolak (1 USPK = 1 SPK)
    activeMockDb = createBaseMockDb({
      uspk: {
        findUnique: async () => ({
          id: "uspk-a-1",
          projectId: "prj-a",
          uspkNumber: "USPK-2026-01",
          status: "APPROVED",
          deletedAt: null,
          technicalEvaluations: [{ id: "te-2", result: "RECOMMENDED" }],
        }),
      },
      spk: {
        findFirst: async () => ({ spkNumber: "SPK-EXISTING-01" }),
      },
    });
    const dupSpkRes = await createSpkAction(spkPayload);
    assert.equal(dupSpkRes.success, false);
    assert.match(dupSpkRes.error || "", /1 USPK untuk 1 SPK/i);

    // 3. USPK APPROVED + RECOMMENDED + belum ada SPK aktif -> sukses
    activeMockDb = createBaseMockDb({
      uspk: {
        findUnique: async () => ({
          id: "uspk-a-1",
          projectId: "prj-a",
          uspkNumber: "USPK-2026-01",
          status: "APPROVED",
          deletedAt: null,
          technicalEvaluations: [{ id: "te-2", result: "RECOMMENDED" }],
        }),
      },
      spk: {
        findFirst: async () => null,
      },
    });
    const okSpkRes = await createSpkAction(spkPayload);
    assert.equal(okSpkRes.success, true);
  });
});

describe("Server Actions Integration: validasi StorageObject lintas-PT", () => {
  const fileOwnedByProjectA = encodeR2FileId("projects/PRJ-A-01/1700000000-aaaa1111-rahasia.pdf");

  it("menolak penautan StorageObject milik proyek PT A ke proyek PT B pada addAttachmentAction maupun createPoAction", async () => {
    process.env.TEST_AUTH_USER_ID = "u-admin";
    activeMockDb = createBaseMockDb({
      storageObject: {
        findUnique: async () => ({
          fileId: fileOwnedByProjectA,
          provider: "r2",
          objectKey: "projects/PRJ-A-01/1700000000-aaaa1111-rahasia.pdf",
          projectId: "prj-a",
          uploadedById: "u-pic-a1",
          fileName: "rahasia.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1024,
        }),
      },
      purchaseRequisition: {
        findFirst: async () => ({ id: "pr-b-1", status: "RELEASED", prNumber: "PR-B-01" }),
      },
      vendorEvaluation: {
        findFirst: async () => ({ id: "ve-b-1", prId: "pr-b-1", result: "RECOMMENDED" }),
      },
    });

    const attRes = await addAttachmentAction({
      projectId: "prj-b",
      source: "UPLOAD",
      fileName: "rahasia.pdf",
      fileUrl: `/api/files/${fileOwnedByProjectA}/preview`,
      googleDriveFileId: fileOwnedByProjectA,
    });
    assert.equal(attRes.success, false);
    assert.match(attRes.error || "", /proyek lain/i);

    const poCrossFileRes = await createPoAction({
      poNumber: "PO-B-001",
      relatedPrId: "pr-b-1",
      projectId: "prj-b",
      supplierName: "CV Rekanan B",
      poDate: "2026-05-12",
      poValue: 500000,
      status: "Released",
      attachmentName: `/api/files/${fileOwnedByProjectA}/download`,
      items: [
        {
          materialName: "Pasir",
          volume: 10,
          unit: "m3",
          unitPrice: 50000,
          totalPrice: 500000,
        },
      ],
    });
    assert.equal(poCrossFileRes.success, false);
    assert.match(poCrossFileRes.error || "", /proyek lain/i);
  });

  it("mengizinkan penautan StorageObject milik proyek yang sama", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    activeMockDb = createBaseMockDb({
      storageObject: {
        findUnique: async () => ({
          fileId: fileOwnedByProjectA,
          provider: "r2",
          objectKey: "projects/PRJ-A-01/1700000000-aaaa1111-rahasia.pdf",
          projectId: "prj-a",
          uploadedById: "u-pic-a1",
          fileName: "rahasia.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1024,
        }),
      },
    });

    const okRes = await addAttachmentAction({
      projectId: "prj-a",
      source: "UPLOAD",
      fileName: "rahasia.pdf",
      fileUrl: `/api/files/${fileOwnedByProjectA}/preview`,
      googleDriveFileId: fileOwnedByProjectA,
    });
    assert.equal(okRes.success, true);
  });
});

describe("Server Actions Integration: cek dependensi hapus Master Data (#23)", () => {
  it("menolak penghapusan Master Data oleh non-Admin (PIC)", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic-a1";
    const res = await deleteMasterDataCompanyAction("cmp-a");
    assert.equal(res.success, false);
    assert.match(res.error || "", /Peran PIC belum memiliki izin/i);
  });

  it("mencegah hapus Company bila masih dipakai proyek (meski jumlah kebun 0) dan meloloskan bila bersih", async () => {
    process.env.TEST_AUTH_USER_ID = "u-admin";
    let companyDeleted = false;

    activeMockDb = createBaseMockDb({
      company: {
        findUnique: async () => ({ id: "cmp-a", code: "PTA", name: "PT Agro Sawit A" }),
        delete: async () => {
          companyDeleted = true;
          return { id: "cmp-a" };
        },
      },
      estateLocation: {
        count: async () => 0,
      },
      project: {
        count: async (args: unknown) => {
          const where = (args as { where?: { companyId?: string } })?.where;
          return where?.companyId === "cmp-a" ? 2 : 0;
        },
      },
    });

    const blocked = await deleteMasterDataCompanyAction("cmp-a");
    assert.equal(blocked.success, false);
    assert.match(blocked.error || "", /2 proyek/i);
    assert.equal(companyDeleted, false);

    activeMockDb = createBaseMockDb({
      company: {
        findUnique: async () => ({ id: "cmp-free", code: "PTF", name: "PT Bebas" }),
        delete: async () => {
          companyDeleted = true;
          return { id: "cmp-free" };
        },
      },
      estateLocation: { count: async () => 0 },
      project: { count: async () => 0 },
    });

    const ok = await deleteMasterDataCompanyAction("cmp-free");
    assert.equal(ok.success, true);
    assert.equal(companyDeleted, true);
  });

  it("mencegah hapus Location bila masih dirujuk di kolom JSON locationIds proyek", async () => {
    process.env.TEST_AUTH_USER_ID = "u-admin";
    let locationDeleted = false;
    let capturedProjectWhere: unknown = null;

    activeMockDb = createBaseMockDb({
      estateLocation: {
        findUnique: async () => ({ id: "loc-a2", code: "KBN-A2", name: "Kebun A2" }),
        delete: async () => {
          locationDeleted = true;
          return { id: "loc-a2" };
        },
      },
      estateBlock: { count: async () => 0 },
      project: {
        count: async (args: unknown) => {
          capturedProjectWhere = (args as { where?: unknown })?.where;
          // Simulasi proyek yang hanya merujuk loc-a2 di kolom JSON locationIds (bukan locationId)
          const orList = (capturedProjectWhere as { OR?: Array<Record<string, unknown>> })?.OR || [];
          const checksJsonArray = orList.some((cond) => {
            const locIdsFilter = cond.locationIds as { array_contains?: string[] } | undefined;
            return Array.isArray(locIdsFilter?.array_contains) && locIdsFilter.array_contains.includes("loc-a2");
          });
          return checksJsonArray ? 1 : 0;
        },
      },
    });

    const blocked = await deleteMasterDataLocationAction("loc-a2");
    assert.equal(blocked.success, false);
    assert.match(blocked.error || "", /1 proyek/i);
    assert.equal(locationDeleted, false);

    activeMockDb = createBaseMockDb({
      estateLocation: {
        findUnique: async () => ({ id: "loc-free", code: "KBN-FREE", name: "Kebun Kosong" }),
        delete: async () => {
          locationDeleted = true;
          return { id: "loc-free" };
        },
      },
      estateBlock: { count: async () => 0 },
      project: { count: async () => 0 },
    });

    const ok = await deleteMasterDataLocationAction("loc-free");
    assert.equal(ok.success, true);
    assert.equal(locationDeleted, true);
  });

  it("menonaktifkan User alih-alih hapus permanen saat memiliki dependensi ServiceHandover dan menghapus permanen bila bersih", async () => {
    process.env.TEST_AUTH_USER_ID = "u-admin";

    // 1. Admin tidak bisa menghapus akun sendiri
    const selfRes = await deleteMasterDataUserAction("u-admin");
    assert.equal(selfRes.success, false);
    assert.match(selfRes.error || "", /akun Admin Anda sendiri/i);

    // 2. User dengan dependensi ServiceHandover -> dinonaktifkan (isActive: false)
    let deactivated = false;
    let hardDeleted = false;
    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string } })?.where;
          return where?.id ? USERS[where.id] ?? null : null;
        },
        update: async (args: unknown) => {
          const data = (args as { data?: { isActive?: boolean } })?.data;
          if (data?.isActive === false) deactivated = true;
          return args;
        },
        delete: async () => {
          hardDeleted = true;
          return { id: "u-pic-a2" };
        },
      },
      serviceHandover: {
        count: async (args: unknown) => {
          const where = (args as { where?: { createdById?: string } })?.where;
          return where?.createdById === "u-pic-a2" ? 1 : 0;
        },
      },
    });

    const withShRes = await deleteMasterDataUserAction("u-pic-a2");
    assert.equal(withShRes.success, true);
    assert.equal("deactivated" in withShRes ? withShRes.deactivated : undefined, true);
    assert.equal(deactivated, true);
    assert.equal(hardDeleted, false);

    // 3. User tanpa dependensi apa pun -> dihapus permanen
    deactivated = false;
    hardDeleted = false;
    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string } })?.where;
          return where?.id ? USERS[where.id] ?? null : null;
        },
        update: async () => {
          deactivated = true;
          return {};
        },
        delete: async () => {
          hardDeleted = true;
          return { id: "u-pic-a2" };
        },
      },
    });

    const cleanRes = await deleteMasterDataUserAction("u-pic-a2");
    assert.equal(cleanRes.success, true);
    assert.equal("deactivated" in cleanRes ? cleanRes.deactivated : undefined, false);
    assert.equal(deactivated, false);
    assert.equal(hardDeleted, true);
  });
});
