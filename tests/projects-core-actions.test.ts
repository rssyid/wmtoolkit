import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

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

let updateAfceAction: typeof import("@/server/actions/afce").updateAfceAction;
let submitAfceApprovalAction: typeof import("@/server/actions/afce").submitAfceApprovalAction;
let syncAfceWithMatrixAction: typeof import("@/server/actions/afce").syncAfceWithMatrixAction;
let addWorkItemAction: typeof import("@/server/actions/projects/wbs").addWorkItemAction;
let updateWorkItemAction: typeof import("@/server/actions/projects/wbs").updateWorkItemAction;
let deleteWorkItemAction: typeof import("@/server/actions/projects/wbs").deleteWorkItemAction;
let addBoqItemAction: typeof import("@/server/actions/projects/boq").addBoqItemAction;
let updateBoqItemAction: typeof import("@/server/actions/projects/boq").updateBoqItemAction;
let deleteBoqItemAction: typeof import("@/server/actions/projects/boq").deleteBoqItemAction;
let addMasterDataLocationAction: typeof import("@/server/actions/master-data").addMasterDataLocationAction;
let updateMasterDataLocationAction: typeof import("@/server/actions/master-data").updateMasterDataLocationAction;
let addMasterDataBlockAction: typeof import("@/server/actions/master-data").addMasterDataBlockAction;
let updateMasterDataBlockAction: typeof import("@/server/actions/master-data").updateMasterDataBlockAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({ updateAfceAction, submitAfceApprovalAction, syncAfceWithMatrixAction } = await import(
    "@/server/actions/afce"
  ));
  ({ addWorkItemAction, updateWorkItemAction, deleteWorkItemAction } = await import(
    "@/server/actions/projects/wbs"
  ));
  ({ addBoqItemAction, updateBoqItemAction, deleteBoqItemAction } = await import(
    "@/server/actions/projects/boq"
  ));
  ({
    addMasterDataLocationAction,
    updateMasterDataLocationAction,
    addMasterDataBlockAction,
    updateMasterDataBlockAction,
  } = await import("@/server/actions/master-data"));
});

after(() => {
  globalForPrisma.prisma = previousGlobalPrisma;
  if (previousTestAuthUserId === undefined) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = previousTestAuthUserId;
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
    name: "PIC PT A",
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
    name: "PIC PT B",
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
    jabatan: "Estate Manager",
    estateName: "Kebun A1",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
};

const PROJECTS: Record<string, Record<string, unknown>> = {
  "prj-a": {
    id: "prj-a",
    name: "Gorong-Gorong Kebun A",
    projectCode: "PRJ-A-01",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "IN_PROGRESS",
    procurementType: "Tender",
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    actualStartDate: new Date("2026-01-05"),
    progressPercent: 20,
    deletedAt: null,
  },
  "prj-a-done": {
    id: "prj-a-done",
    name: "Proyek Selesai PT A",
    projectCode: "PRJ-A-DONE",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "COMPLETED",
    procurementType: "Tender",
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    deletedAt: null,
  },
  "prj-a-cancel": {
    id: "prj-a-cancel",
    name: "Proyek Dibatalkan PT A",
    projectCode: "PRJ-A-CANCEL",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "CANCELLED",
    procurementType: "Tender",
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    deletedAt: null,
  },
};

const LOCATIONS: Record<string, { id: string; code: string; name: string; companyId: string; regionId: string }> = {
  "loc-a1": { id: "loc-a1", code: "KBA1", name: "Kebun A1", companyId: "cmp-a", regionId: "reg-1" },
  "loc-a2": { id: "loc-a2", code: "KBA2", name: "Kebun A2", companyId: "cmp-a", regionId: "reg-1" },
  "loc-b1": { id: "loc-b1", code: "KBB1", name: "Kebun B1", companyId: "cmp-b", regionId: "reg-1" },
};

function setActiveUser(userId: string) {
  process.env.TEST_AUTH_USER_ID = userId;
}

function createBaseMockDb(
  overrides: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {}
): MockDbShape {
  const base: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {
    user: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? USERS[where.id] ?? null : null;
      },
      findMany: async () => [USERS["u-approver-a"]],
    },
    project: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? PROJECTS[where.id] ?? null : null;
      },
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return { ...(PROJECTS[where.id] ?? { id: where.id }), ...data };
      },
    },
    region: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id === "reg-1" ? { id: "reg-1" } : null;
      },
    },
    company: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        if (where?.id === "cmp-a" || where?.id === "cmp-b") {
          return { id: where.id };
        }
        return null;
      },
    },
    estateLocation: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string; code?: string } })?.where;
        if (where?.id) return LOCATIONS[where.id] ?? null;
        if (where?.code) {
          return Object.values(LOCATIONS).find((l) => l.code === where.code) ?? null;
        }
        return null;
      },
      findFirst: async () => null,
      findMany: async (args: unknown) => {
        const ids = (args as { where?: { id?: { in?: string[] } } })?.where?.id?.in ?? [];
        return ids.map((id) => LOCATIONS[id]).filter(Boolean);
      },
      create: async (args: unknown) => ({
        id: "loc-created",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: (args as { where: { id: string } }).where.id,
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    estateBlock: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async (args: unknown) => ({
        id: "blk-created",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: (args as { where: { id: string } }).where.id,
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    approvalMatrixRule: {
      findMany: async () => [
        { id: "tier-1", tierName: "Kecil", minValue: 0, maxValue: 100_000_000, levels: ["WM"], active: true },
        {
          id: "tier-2",
          tierName: "Menengah",
          minValue: 100_000_001,
          maxValue: 500_000_000,
          levels: ["WM", "EM", "RH"],
          active: true,
        },
      ],
    },
    afce: {
      findUnique: async () => null,
      update: async (args: unknown) => ({
        id: (args as { where: { id: string } }).where.id,
        projectId: "prj-a",
        afceNumber: "AFCE-001",
        amount: 200_000_000,
        status: "PENDING_APPROVAL",
        approvalMatrixLevels: [],
        approvalRecords: [],
        ...(args as { data: Record<string, unknown> }).data,
      }),
    },
    afceApprovalLevel: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async () => ({ count: 0 }),
      update: async (args: unknown) => args,
    },
    afceApprovalRecord: {
      create: async (args: unknown) => args,
    },
    workItem: {
      findUnique: async () => null,
      findMany: async () => [],
      create: async (args: unknown) => ({
        id: "wi-created",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: (args as { where: { id: string } }).where.id,
        projectId: "prj-a",
        name: "Item WBS",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      delete: async (args: unknown) => args,
    },
    boqItem: {
      findUnique: async () => null,
      create: async (args: unknown) => ({
        id: "boq-created",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      update: async (args: unknown) => ({
        id: (args as { where: { id: string } }).where.id,
        projectId: "prj-a",
        itemCode: "B-01",
        name: "BOQ",
        ...(args as { data: Record<string, unknown> }).data,
      }),
      delete: async (args: unknown) => args,
    },
    purchaseRequisition: { count: async () => 0 },
    purchaseOrder: { count: async () => 0 },
    uspk: { count: async () => 0 },
    spk: { count: async () => 0 },
    progressLog: { count: async () => 0 },
    projectAttachment: {
      findFirst: async () => null,
      create: async (args: unknown) => args,
    },
    storageObject: {
      findUnique: async () => null,
      findFirst: async () => null,
    },
    notificationSetting: { findMany: async () => [] },
    notification: { createMany: async () => ({ count: 0 }) },
    auditLog: { create: async (args: unknown) => args },
  };

  for (const [model, methods] of Object.entries(overrides)) {
    base[model] = { ...(base[model] ?? {}), ...methods };
  }

  return {
    $queryRaw: async () => [],
    $transaction: async (fn: (tx: MockDbShape) => Promise<unknown>) => fn(dbProxy),
    ...base,
  };
}

beforeEach(() => {
  setActiveUser("u-pic-a");
  activeMockDb = createBaseMockDb();
});

describe("Perbaikan AFCE Gelombang 1 dan 2 (afce.ts)", () => {
  it("memblokir seluruh pembaruan field AFCE ketika status sudah APPROVED", async () => {
    let afceUpdated = false;
    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-approved",
          projectId: "prj-a",
          afceNumber: "AFCE-APP-01",
          amount: 150_000_000,
          status: "APPROVED",
          deletedAt: null,
          project: PROJECTS["prj-a"],
          approvalMatrixLevels: [
            { id: "lvl-1", level: 1, code: "WM", label: "Water Management", status: "Approved" },
          ],
        }),
        update: async () => {
          afceUpdated = true;
          return {};
        },
      },
    });

    const res = await updateAfceAction("afce-approved", {
      afceNumber: "AFCE-EDIT-01",
      sapDocNumber: "SAP-NEW",
      sapReference: "REF-NEW",
    });

    assert.equal(res.success, false);
    assert.match(res.error || "", /sudah Disetujui tidak dapat diubah/i);
    assert.equal(afceUpdated, false);
  });

  it("mereset seluruh level persetujuan (tanpa mempertahankan Approved atau auto-promote) saat nominal AFCE non-DRAFT berubah", async () => {
    let deletedLevels = false;
    let createdLevelsData: Array<Record<string, unknown>> = [];
    let updatedAfceData: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-pending",
          projectId: "prj-a",
          afceNumber: "AFCE-001",
          amount: 50_000_000,
          status: "PENDING_APPROVAL",
          currentLevel: 2,
          requiredLevels: 2,
          deletedAt: null,
          project: PROJECTS["prj-a"],
          approvalMatrixLevels: [
            {
              id: "lvl-1",
              level: 1,
              code: "WM",
              label: "Water Management",
              status: "Approved",
              approverName: "Approver 1",
            },
            {
              id: "lvl-2",
              level: 2,
              code: "EM",
              label: "Estate Manager",
              status: "Pending",
              approverName: null,
            },
          ],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          updatedAfceData = data;
          return {
            id: "afce-pending",
            projectId: "prj-a",
            afceNumber: "AFCE-001",
            status: "PENDING_APPROVAL",
            ...data,
            approvalMatrixLevels: createdLevelsData,
            approvalRecords: [],
          };
        },
      },
      afceApprovalLevel: {
        deleteMany: async () => {
          deletedLevels = true;
          return { count: 2 };
        },
        createMany: async (args: unknown) => {
          createdLevelsData = (args as { data: Array<Record<string, unknown>> }).data;
          return { count: createdLevelsData.length };
        },
      },
    });

    const res = await updateAfceAction("afce-pending", {
      value: 250_000_000,
    });

    assert.equal(res.success, true);
    assert.equal(deletedLevels, true);
    assert.equal(createdLevelsData.length, 3);
    assert.equal(createdLevelsData[0].code, "WM");
    assert.equal(createdLevelsData[0].status, "Pending");
    assert.equal(createdLevelsData[0].approverName, null);
    assert.equal(createdLevelsData[0].decidedAt, null);
    assert.equal(createdLevelsData[1].status, "Waiting");
    assert.equal(createdLevelsData[2].status, "Waiting");

    assert.ok(updatedAfceData);
    assert.equal((updatedAfceData as Record<string, unknown>).requiredLevels, 3);
    assert.equal((updatedAfceData as Record<string, unknown>).currentLevel, 1);
    assert.equal((updatedAfceData as Record<string, unknown>).approvedAt, null);
  });

  it("tidak melakukan auto-promote ke APPROVED saat PIC memanggil submitAfceApprovalAction atau syncAfceWithMatrixAction", async () => {
    const levelUpdates: Array<{ id: string; data: Record<string, unknown> }> = [];
    let submittedAfceData: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-rev",
          projectId: "prj-a",
          afceNumber: "AFCE-REV-01",
          amount: 50_000_000,
          status: "NEED_REVISION",
          currentLevel: 2,
          requiredLevels: 2,
          currentApproverRole: "Estate Manager",
          deletedAt: null,
          project: PROJECTS["prj-a"],
          approvalMatrixLevels: [
            { id: "lvl-1", level: 1, code: "WM", label: "Water Management", status: "Approved" },
            { id: "lvl-2", level: 2, code: "EM", label: "Estate Manager", status: "Approved" },
          ],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          submittedAfceData = data;
          return {
            id: "afce-rev",
            projectId: "prj-a",
            afceNumber: "AFCE-REV-01",
            ...data,
            approvalMatrixLevels: [],
            approvalRecords: [],
          };
        },
      },
      afceApprovalLevel: {
        update: async (args: unknown) => {
          const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
          levelUpdates.push({ id: where.id, data });
          return args;
        },
      },
    });

    const submitRes = await submitAfceApprovalAction("afce-rev", "Ajukan ulang setelah revisi");
    assert.equal(submitRes.success, true);
    assert.ok(submittedAfceData);
    assert.equal((submittedAfceData as Record<string, unknown>).status, "PENDING_APPROVAL");
    assert.equal(levelUpdates.length, 1);
    assert.equal(levelUpdates[0].id, "lvl-2");
    assert.equal(levelUpdates[0].data.status, "Pending");
    assert.equal(levelUpdates[0].data.approverName, null);

    // Uji syncAfceWithMatrixAction ketika tier menyusut dan level tersisa sebelumnya Approved.
    let syncedLevels: Array<Record<string, unknown>> = [];
    let syncedAfceData: Record<string, unknown> | null = null;
    activeMockDb = createBaseMockDb({
      afce: {
        findUnique: async () => ({
          id: "afce-shrink",
          projectId: "prj-a",
          afceNumber: "AFCE-SHRINK",
          amount: 50_000_000,
          status: "PENDING_APPROVAL",
          requiredLevels: 2,
          currentApproverRole: "Estate Manager",
          deletedAt: null,
          project: PROJECTS["prj-a"],
          approvalMatrixLevels: [
            {
              id: "lvl-1",
              level: 1,
              code: "WM",
              label: "Water Management",
              status: "Approved",
              approverName: "Approver 1",
              approverJabatan: "Water Management",
              decidedAt: new Date("2026-12-01"),
              note: "OK",
              sapDocNumber: "SAP-1",
              sapEvidenceUrl: null,
            },
            {
              id: "lvl-2",
              level: 2,
              code: "EM",
              label: "Estate Manager",
              status: "Pending",
              approverName: null,
              approverJabatan: "Estate Manager",
              decidedAt: null,
              note: null,
              sapDocNumber: null,
              sapEvidenceUrl: null,
            },
          ],
        }),
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          syncedAfceData = data;
          return {
            id: "afce-shrink",
            projectId: "prj-a",
            afceNumber: "AFCE-SHRINK",
            ...data,
            approvalMatrixLevels: syncedLevels,
            approvalRecords: [],
          };
        },
      },
      afceApprovalLevel: {
        deleteMany: async () => ({ count: 2 }),
        createMany: async (args: unknown) => {
          syncedLevels = (args as { data: Array<Record<string, unknown>> }).data;
          return { count: syncedLevels.length };
        },
      },
    });

    const syncRes = await syncAfceWithMatrixAction("afce-shrink");
    assert.equal(syncRes.success, true);
    assert.equal(syncedLevels.length, 1);
    assert.equal(syncedLevels[0].status, "Pending");
    assert.equal(syncedLevels[0].approverName, null);
    assert.ok(syncedAfceData);
    assert.equal((syncedAfceData as Record<string, unknown>).status, "PENDING_APPROVAL");
  });
});

describe("Guard WBS & BOQ (wbs.ts dan boq.ts)", () => {
  it("menolak tambah, ubah, dan hapus WBS saat proyek COMPLETED atau CANCELLED", async () => {
    for (const projectId of ["prj-a-done", "prj-a-cancel"]) {
      const addRes = await addWorkItemAction(projectId, {
        name: "Galian Parit",
        type: "Physical",
        weight: 50,
      });
      assert.equal(addRes.success, false);
      assert.match(addRes.error || "", /Selesai atau Dibatalkan/i);

      activeMockDb = createBaseMockDb({
        workItem: {
          findUnique: async () => ({
            id: "wi-closed",
            projectId,
            name: "Galian Parit",
            weight: 50,
            progress: 100,
            project: PROJECTS[projectId],
          }),
        },
      });

      const updRes = await updateWorkItemAction("wi-closed", { name: "Galian Revisi" });
      assert.equal(updRes.success, false);
      assert.match(updRes.error || "", /Selesai atau Dibatalkan/i);

      const delRes = await deleteWorkItemAction("wi-closed");
      assert.equal(delRes.success, false);
      assert.match(delRes.error || "", /Selesai atau Dibatalkan/i);
    }
  });

  it("menolak locationId lintas PT pada addWorkItemAction dan updateWorkItemAction", async () => {
    const addCrossPt = await addWorkItemAction("prj-a", {
      name: "Pekerjaan Drainase",
      type: "Physical",
      weight: 30,
      locationId: "loc-b1",
    });
    assert.equal(addCrossPt.success, false);
    assert.match(addCrossPt.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    activeMockDb = createBaseMockDb({
      workItem: {
        findUnique: async () => ({
          id: "wi-a1",
          projectId: "prj-a",
          name: "Pekerjaan Drainase",
          weight: 30,
          progress: 0,
          project: PROJECTS["prj-a"],
        }),
      },
    });

    const updCrossPt = await updateWorkItemAction("wi-a1", {
      locationId: "loc-b1",
    });
    assert.equal(updCrossPt.success, false);
    assert.match(updCrossPt.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    const updSamePt = await updateWorkItemAction("wi-a1", {
      locationId: "loc-a2",
    });
    assert.equal(updSamePt.success, true);
  });

  it("menolak penghapusan WBS yang masih terikat PR, PO, USPK, SPK, atau log progres", async () => {
    activeMockDb = createBaseMockDb({
      workItem: {
        findUnique: async () => ({
          id: "wi-used",
          projectId: "prj-a",
          name: "Pengadaan Pipa",
          weight: 40,
          project: PROJECTS["prj-a"],
        }),
      },
      purchaseRequisition: { count: async () => 1 },
    });

    const delRes = await deleteWorkItemAction("wi-used");
    assert.equal(delRes.success, false);
    assert.match(delRes.error || "", /masih terhubung ke transaksi PR, PO, USPK, SPK, atau log progres/i);
  });

  it("menolak tambah, ubah, dan hapus BOQ saat proyek COMPLETED/CANCELLED serta isolasi akses PT", async () => {
    for (const projectId of ["prj-a-done", "prj-a-cancel"]) {
      const addRes = await addBoqItemAction(projectId, {
        itemCode: "B-01",
        name: "Semen",
        volume: 10,
        unit: "Zak",
        unitPrice: 70000,
        totalPrice: 700000,
        weight: 10,
      });
      assert.equal(addRes.success, false);
      assert.match(addRes.error || "", /Selesai atau Dibatalkan/i);

      activeMockDb = createBaseMockDb({
        boqItem: {
          findUnique: async () => ({
            id: "boq-closed",
            projectId,
            itemCode: "B-01",
            name: "Semen",
            volume: 10,
            unitPrice: 70000,
            totalPrice: 700000,
            project: PROJECTS[projectId],
          }),
        },
      });

      const updRes = await updateBoqItemAction("boq-closed", { volume: 15 });
      assert.equal(updRes.success, false);
      assert.match(updRes.error || "", /Selesai atau Dibatalkan/i);

      const delRes = await deleteBoqItemAction("boq-closed");
      assert.equal(delRes.success, false);
      assert.match(delRes.error || "", /Selesai atau Dibatalkan/i);
    }

    // Uji isolasi PT: PIC PT B ditolak memodifikasi BOQ proyek PT A
    setActiveUser("u-pic-b");
    activeMockDb = createBaseMockDb({
      boqItem: {
        findUnique: async () => ({
          id: "boq-a1",
          projectId: "prj-a",
          itemCode: "B-01",
          name: "Semen",
          volume: 10,
          unitPrice: 70000,
          totalPrice: 700000,
          project: PROJECTS["prj-a"],
        }),
      },
    });
    const crossPtAdd = await addBoqItemAction("prj-a", {
      itemCode: "B-02",
      name: "Besi",
      volume: 5,
      unit: "Batang",
      unitPrice: 100000,
      totalPrice: 500000,
      weight: 5,
    });
    assert.equal(crossPtAdd.success, false);
    assert.match(crossPtAdd.error || "", /akses|izin/i);

    const crossPtUpd = await updateBoqItemAction("boq-a1", { volume: 20 });
    assert.equal(crossPtUpd.success, false);
    assert.match(crossPtUpd.error || "", /akses|izin/i);
  });
});

describe("Validasi Master Data (master-data.ts)", () => {
  it("memvalidasi parent regionId, companyId, dan keunikan code pada add/update lokasi kebun", async () => {
    setActiveUser("u-admin");

    const missingRegion = await addMasterDataLocationAction({
      code: "KBA9",
      name: "Kebun Baru",
      regionId: "reg-missing",
      companyId: "cmp-a",
      district: "Ketapang",
    });
    assert.equal(missingRegion.success, false);
    assert.match(missingRegion.error || "", /Wilayah induk tidak ditemukan/i);

    const missingCompany = await addMasterDataLocationAction({
      code: "KBA9",
      name: "Kebun Baru",
      regionId: "reg-1",
      companyId: "cmp-missing",
      district: "Ketapang",
    });
    assert.equal(missingCompany.success, false);
    assert.match(missingCompany.error || "", /Perusahaan \(PT\) induk tidak ditemukan/i);

    const duplicateCode = await addMasterDataLocationAction({
      code: "KBA1",
      name: "Kebun Duplikat",
      regionId: "reg-1",
      companyId: "cmp-a",
      district: "Ketapang",
    });
    assert.equal(duplicateCode.success, false);
    assert.match(duplicateCode.error || "", /Kode kebun "KBA1" sudah terdaftar/i);

    const validAdd = await addMasterDataLocationAction({
      code: "KBA9",
      name: "Kebun A9",
      regionId: "reg-1",
      companyId: "cmp-a",
      district: "Ketapang",
      hectares: 1200,
    });
    assert.equal(validAdd.success, true);

    const invalidUpdateRegion = await updateMasterDataLocationAction("loc-a1", {
      regionId: "reg-missing",
    });
    assert.equal(invalidUpdateRegion.success, false);
    assert.match(invalidUpdateRegion.error || "", /Wilayah induk tidak ditemukan/i);

    const invalidUpdateCompany = await updateMasterDataLocationAction("loc-a1", {
      companyId: "cmp-missing",
    });
    assert.equal(invalidUpdateCompany.success, false);
    assert.match(invalidUpdateCompany.error || "", /Perusahaan \(PT\) induk tidak ditemukan/i);
  });

  it("memvalidasi parent estateId dan duplikat code per estateId pada add/update blok kebun", async () => {
    setActiveUser("u-admin");

    const missingEstate = await addMasterDataBlockAction({
      estateId: "loc-missing",
      code: "BL-01",
      name: "Blok 01",
      afdeling: "AFD-1",
    });
    assert.equal(missingEstate.success, false);
    assert.match(missingEstate.error || "", /Kebun induk tidak ditemukan/i);

    const blocks: Array<{ id: string; estateId: string; code: string }> = [
      { id: "blk-1", estateId: "loc-a1", code: "BL-01" },
    ];
    activeMockDb = createBaseMockDb({
      estateBlock: {
        findUnique: async (args: unknown) => {
          const id = (args as { where?: { id?: string } })?.where?.id;
          return blocks.find((b) => b.id === id) ?? null;
        },
        findFirst: async (args: unknown) => {
          const where = (
            args as { where?: { estateId?: string; code?: string; NOT?: { id?: string } } }
          )?.where;
          return (
            blocks.find(
              (b) =>
                b.estateId === where?.estateId &&
                b.code === where?.code &&
                b.id !== where?.NOT?.id
            ) ?? null
          );
        },
      },
    });

    // Kode sama pada estateId yang sama -> ditolak
    const dupSameEstate = await addMasterDataBlockAction({
      estateId: "loc-a1",
      code: "BL-01",
      name: "Blok 01 Duplikat",
      afdeling: "AFD-1",
    });
    assert.equal(dupSameEstate.success, false);
    assert.match(dupSameEstate.error || "", /sudah terdaftar pada kebun ini/i);

    // Kode sama pada estateId berbeda -> diizinkan
    const sameCodeDiffEstate = await addMasterDataBlockAction({
      estateId: "loc-a2",
      code: "BL-01",
      name: "Blok 01 Kebun A2",
      afdeling: "AFD-1",
    });
    assert.equal(sameCodeDiffEstate.success, true);

    // Update estateId ke kebun yang tidak ditemukan -> ditolak
    const updMissingEstate = await updateMasterDataBlockAction("blk-1", {
      estateId: "loc-missing",
    });
    assert.equal(updMissingEstate.success, false);
    assert.match(updMissingEstate.error || "", /Kebun induk tidak ditemukan/i);

    // Update estateId ke kebun yang sudah punya kode sama -> ditolak
    blocks.push({ id: "blk-2", estateId: "loc-a2", code: "BL-01" });
    const updConflictEstate = await updateMasterDataBlockAction("blk-1", {
      estateId: "loc-a2",
    });
    assert.equal(updConflictEstate.success, false);
    assert.match(updConflictEstate.error || "", /sudah dipakai pada kebun ini/i);
  });
});
