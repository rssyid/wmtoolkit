import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { SaveWmSummaryRowSchema } from "@/server/schemas";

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

let saveWmSummaryRowAction: typeof import("@/server/actions/projects/wm-summary").saveWmSummaryRowAction;
let saveWeeklyMatrixRowAction: typeof import("@/server/actions/projects/weekly-matrix").saveWeeklyMatrixRowAction;
let saveWeeklyOutlookRowAction: typeof import("@/server/actions/projects/weekly-outlook").saveWeeklyOutlookRowAction;
let addWorkItemAction: typeof import("@/server/actions/projects/wbs").addWorkItemAction;
let updateWorkItemAction: typeof import("@/server/actions/projects/wbs").updateWorkItemAction;
let addBoqItemAction: typeof import("@/server/actions/projects/boq").addBoqItemAction;
let updateBoqItemAction: typeof import("@/server/actions/projects/boq").updateBoqItemAction;
let deleteBoqItemAction: typeof import("@/server/actions/projects/boq").deleteBoqItemAction;
let createProjectAction: typeof import("@/server/actions/projects/crud").createProjectAction;
let updateProjectAction: typeof import("@/server/actions/projects/crud").updateProjectAction;
let saveReportingWeekDefinitionsAction: typeof import("@/server/actions/reporting-calendar").saveReportingWeekDefinitionsAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({ saveWmSummaryRowAction } = await import("@/server/actions/projects/wm-summary"));
  ({ saveWeeklyMatrixRowAction } = await import("@/server/actions/projects/weekly-matrix"));
  ({ saveWeeklyOutlookRowAction } = await import("@/server/actions/projects/weekly-outlook"));
  ({ addWorkItemAction, updateWorkItemAction } = await import("@/server/actions/projects/wbs"));
  ({ addBoqItemAction, updateBoqItemAction, deleteBoqItemAction } = await import(
    "@/server/actions/projects/boq"
  ));
  ({ createProjectAction, updateProjectAction } = await import("@/server/actions/projects/crud"));
  ({ saveReportingWeekDefinitionsAction } = await import("@/server/actions/reporting-calendar"));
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
    estateName: "Kebun A",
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
    estateName: "Kebun B",
    assignedCompanyIds: ["cmp-b"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-approver-a": {
    id: "u-approver-a",
    name: "Approver PT A",
    email: "approver-a@wm.local",
    role: "APPROVER",
    jabatan: "Estate Manager",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-viewer-a": {
    id: "u-viewer-a",
    name: "Viewer PT A",
    email: "viewer-a@wm.local",
    role: "VIEWER",
    jabatan: "Staf Monitoring",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
};

const PROJECTS: Record<string, Record<string, unknown>> = {
  "prj-a": {
    id: "prj-a",
    name: "Pintu Air Kebun A",
    projectCode: "PRJ-A",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "IN_PROGRESS",
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    procurementType: "Tender",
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
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    procurementType: "Tender",
    deletedAt: null,
  },
  "prj-a-cancel": {
    id: "prj-a-cancel",
    name: "Proyek Batal PT A",
    projectCode: "PRJ-A-CANCEL",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "CANCELLED",
    baselineStartDate: new Date("2026-01-01"),
    baselineEndDate: new Date("2026-06-30"),
    targetEndDate: new Date("2026-06-30"),
    procurementType: "Tender",
    deletedAt: null,
  },
};

const LOCATIONS: Record<string, { id: string; companyId: string }> = {
  "loc-a1": { id: "loc-a1", companyId: "cmp-a" },
  "loc-a2": { id: "loc-a2", companyId: "cmp-a" },
  "loc-b1": { id: "loc-b1", companyId: "cmp-b" },
};

function setActiveUser(userId: string) {
  process.env.TEST_AUTH_USER_ID = userId;
}

function createBaseMockDb(
  overrides: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {},
  extra: Partial<Pick<MockDbShape, "$queryRaw" | "$transaction">> = {}
): MockDbShape {
  const base: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {
    user: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? USERS[where.id] ?? null : null;
      },
      findMany: async (args: unknown) => {
        const ids = (args as { where?: { id?: { in?: string[] } } })?.where?.id?.in ?? [];
        return ids.map((id) => USERS[id]).filter((u): u is UserRow => Boolean(u && u.isActive));
      },
    },
    project: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? PROJECTS[where.id] ?? null : null;
      },
      findFirst: async (args: unknown) => {
        const where = (args as { where?: { id?: string; deletedAt?: unknown } })?.where;
        const proj = where?.id ? PROJECTS[where.id] ?? null : null;
        if (!proj) return null;
        if (where?.deletedAt === null && proj.deletedAt !== null) return null;
        return proj;
      },
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return { ...(PROJECTS[where.id] ?? { id: where.id, name: "Proyek", projectCode: "PRJ" }), ...data };
      },
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "prj-new", ...data, pic: null, workItems: [], boqItems: [] };
      },
    },
    estateLocation: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string } })?.where;
        return where?.id ? LOCATIONS[where.id] ?? null : null;
      },
      findMany: async (args: unknown) => {
        const ids = (args as { where?: { id?: { in?: string[] } } })?.where?.id?.in ?? [];
        return ids.map((id) => LOCATIONS[id]).filter(Boolean);
      },
    },
    workItem: {
      findUnique: async () => null,
      findFirst: async () => null,
      findMany: async () => [],
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "wi-new", ...data };
      },
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return { id: where.id, projectId: "prj-a", name: "Item WBS", ...data };
      },
    },
    workItemWeeklyEntry: {
      upsert: async (args: unknown) => {
        const { create } = args as { create: Record<string, unknown> };
        return { id: "wwe-1", ...create };
      },
    },
    boqItem: {
      findUnique: async () => null,
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "boq-new", ...data };
      },
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return { id: where.id, itemCode: "ITEM-1", name: "BOQ", ...data };
      },
      delete: async (args: unknown) => args,
    },
    purchaseRequisition: {
      findFirst: async () => null,
      update: async (args: unknown) => args,
      count: async () => 0,
    },
    purchaseOrder: {
      findFirst: async () => null,
      update: async (args: unknown) => args,
      count: async () => 0,
    },
    spk: {
      count: async () => 0,
    },
    progressLog: {
      count: async () => 0,
    },
    approvalMatrixRule: {
      findMany: async () => [
        {
          id: "tier-1",
          tierName: "Tier 1",
          minValue: 0,
          maxValue: 500_000_000,
          levels: ["WM", "EM"],
          active: true,
        },
      ],
    },
    afce: {
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: "afce-new", ...data, approvalMatrixLevels: [], approvalRecords: [] };
      },
    },
    reportingWeekDefinition: {
      deleteMany: async () => ({ count: 0 }),
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: `rwd-${data.weekOrder}`, ...data };
      },
    },
    notificationSetting: {
      findMany: async () => [],
    },
    notification: {
      findMany: async () => [],
      createMany: async () => ({ count: 0 }),
    },
    auditLog: {
      create: async (args: unknown) => args,
    },
  };

  for (const [model, methods] of Object.entries(overrides)) {
    base[model] = { ...(base[model] ?? {}), ...methods };
  }

  return {
    $queryRaw: extra.$queryRaw ?? (async () => []),
    $transaction:
      extra.$transaction ??
      (async (fn: (tx: MockDbShape) => Promise<unknown>) => fn(dbProxy)),
    ...base,
  };
}

beforeEach(() => {
  setActiveUser("u-pic-a");
  activeMockDb = createBaseMockDb();
});

describe("BE-02: SaveWmSummaryRowSchema & transisi status PR/PO via workflow-state-guards", () => {
  it("memperketat prUpdates.status dan poUpdates.status ke enum PR/PO schema.prisma", () => {
    const validEnumUpper = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-a",
      workItemId: "wi-1",
      prId: "pr-1",
      prUpdates: { status: "RELEASED" },
      poId: "po-1",
      poUpdates: { status: "CLOSED" },
    });
    assert.equal(validEnumUpper.success, true);

    const validTitleCaseNormalized = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-a",
      workItemId: "wi-1",
      prId: "pr-1",
      prUpdates: { status: "Cancelled" },
    });
    assert.equal(validTitleCaseNormalized.success, true);
    if (validTitleCaseNormalized.success) {
      assert.equal(validTitleCaseNormalized.data.prUpdates?.status, "CANCELLED");
    }

    const invalidPrStatus = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-a",
      workItemId: "wi-1",
      prId: "pr-1",
      prUpdates: { status: "APPROVED" },
    });
    assert.equal(invalidPrStatus.success, false);

    const invalidPoStatus = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-a",
      workItemId: "wi-1",
      poId: "po-1",
      poUpdates: { status: "OPEN" },
    });
    assert.equal(invalidPoStatus.success, false);
  });

  it("menolak pembukaan kembali PO CLOSED dengan BAST Barang COMPLETED melalui saveWmSummaryRowAction", async () => {
    let poUpdated = false;
    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-mat-1",
          projectId: "prj-a",
          name: "Pipa HDPE",
          unitCount: 1,
          monthlyRiskStatus: null,
          project: { id: "prj-a", name: "Pintu Air Kebun A", status: "IN_PROGRESS", deletedAt: null },
        }),
      },
      purchaseOrder: {
        findFirst: async () => ({
          id: "po-1",
          poNumber: "PO-A-001",
          poValue: 50_000_000,
          status: "CLOSED",
          workItemId: "wi-mat-1",
          _count: { items: 1, goodsReceipts: 1 },
          goodsHandovers: [{ status: "COMPLETED" }],
        }),
        update: async () => {
          poUpdated = true;
          return {};
        },
        count: async () => 1,
      },
    });

    const res = await saveWmSummaryRowAction({
      projectId: "prj-a",
      workItemId: "wi-mat-1",
      poId: "po-1",
      poUpdates: { status: "RELEASED" },
    });

    assert.equal(res.success, false);
    assert.match(res.error || "", /Closed dengan BAST Barang selesai/i);
    assert.equal(poUpdated, false);
  });
});

describe("BE-03: Isolasi PT pada locationId WorkItem di weekly-matrix & wbs", () => {
  it("menolak locationId lintas PT pada saveWeeklyMatrixRowAction, addWorkItemAction, dan updateWorkItemAction", async () => {
    setActiveUser("u-admin");
    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-1",
          projectId: "prj-a",
          name: "Normalisasi Parit",
          locationId: "loc-a1",
          plannedVolume: 100,
          unit: "m",
          status: "IN_PROGRESS",
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
        findUnique: async () => ({
          id: "wi-1",
          projectId: "prj-a",
          name: "Normalisasi Parit",
          weight: 50,
          progress: 20,
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
      },
    });

    const matrixCrossPt = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { locationId: "loc-b1" },
      entries: [],
    });
    assert.equal(matrixCrossPt.success, false);
    assert.match(matrixCrossPt.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    const addCrossPt = await addWorkItemAction("prj-a", {
      name: "Item WBS Lintas PT",
      locationId: "loc-b1",
    });
    assert.equal(addCrossPt.success, false);
    assert.match(addCrossPt.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    const updateCrossPt = await updateWorkItemAction("wi-1", {
      locationId: "loc-b1",
    });
    assert.equal(updateCrossPt.success, false);
    assert.match(updateCrossPt.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    const addMissingLoc = await addWorkItemAction("prj-a", {
      name: "Item WBS Lokasi Tidak Ada",
      locationId: "loc-missing",
    });
    assert.equal(addMissingLoc.success, false);
    assert.match(addMissingLoc.error || "", /tidak ditemukan/i);
  });

  it("mengizinkan locationId pada PT yang sama dan dapat diakses PIC", async () => {
    setActiveUser("u-pic-a");
    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-1",
          projectId: "prj-a",
          name: "Normalisasi Parit",
          locationId: "loc-a1",
          plannedVolume: 100,
          unit: "m",
          status: "IN_PROGRESS",
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
        findUnique: async () => ({
          id: "wi-1",
          projectId: "prj-a",
          name: "Normalisasi Parit",
          weight: 50,
          progress: 20,
          project: {
            id: "prj-a",
            name: "Pintu Air Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
        findMany: async () => [{ progress: 20, weight: 50, status: "IN_PROGRESS" }],
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          return { id: "wi-new", ...data };
        },
        update: async (args: unknown) => {
          const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
          return { id: where.id, projectId: "prj-a", name: "Normalisasi Parit", ...data };
        },
      },
    });

    const addOk = await addWorkItemAction("prj-a", {
      name: "Item WBS Kebun A2",
      locationId: "loc-a2",
    });
    assert.equal(addOk.success, true);

    const matrixOk = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { locationId: "loc-a2" },
      entries: [],
    });
    assert.equal(matrixOk.success, true);
  });
});

describe("BE-04: Guard proyek COMPLETED/CANCELLED di wm-summary, weekly-matrix, weekly-outlook, dan boq", () => {
  it("menolak mutasi ketika proyek berstatus COMPLETED atau CANCELLED", async () => {
    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async (args: unknown) => {
          const projectId = (args as { where?: { projectId?: string } })?.where?.projectId;
          const status = projectId === "prj-a-cancel" ? "CANCELLED" : "COMPLETED";
          return {
            id: "wi-closed",
            projectId,
            name: "Item Terkunci",
            project: {
              id: projectId,
              name: "Proyek Terkunci",
              status,
              companyId: "cmp-a",
              deletedAt: null,
            },
          };
        },
      },
      boqItem: {
        findUnique: async () => ({
          id: "boq-1",
          projectId: "prj-a-done",
          itemCode: "B-01",
          name: "Galian",
          volume: 10,
          unitPrice: 1000,
          totalPrice: 10000,
          project: {
            id: "prj-a-done",
            name: "Proyek Selesai PT A",
            status: "COMPLETED",
            deletedAt: null,
          },
        }),
      },
    });

    const wmRes = await saveWmSummaryRowAction({
      projectId: "prj-a-done",
      workItemId: "wi-closed",
      workItemUpdates: { reportNotes: "Ubah setelah selesai" },
    });
    assert.equal(wmRes.success, false);
    assert.match(wmRes.error || "", /Selesai atau Dibatalkan/i);

    const matrixRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a-cancel",
      workItemId: "wi-closed",
      year: 2026,
      month: 12,
      entries: [{ weekOrder: 1, plannedVolume: 10 }],
    });
    assert.equal(matrixRes.success, false);
    assert.match(matrixRes.error || "", /Selesai atau Dibatalkan/i);

    const outlookRes = await saveWeeklyOutlookRowAction({
      projectId: "prj-a-done",
      weeklyOutlook: "Selesai",
    });
    assert.equal(outlookRes.success, false);
    assert.match(outlookRes.error || "", /Selesai atau Dibatalkan/i);

    const boqAddRes = await addBoqItemAction("prj-a-done", {
      itemCode: "B-02",
      name: "Timbunan",
      volume: 10,
      unit: "m3",
      unitPrice: 5000,
      totalPrice: 50000,
      weight: 10,
    });
    assert.equal(boqAddRes.success, false);
    assert.match(boqAddRes.error || "", /Selesai atau Dibatalkan/i);

    const boqUpdRes = await updateBoqItemAction("boq-1", { volume: 20 });
    assert.equal(boqUpdRes.success, false);
    assert.match(boqUpdRes.error || "", /Selesai atau Dibatalkan/i);

    const boqDelRes = await deleteBoqItemAction("boq-1");
    assert.equal(boqDelRes.success, false);
    assert.match(boqDelRes.error || "", /Selesai atau Dibatalkan/i);
  });
});

describe("BE-07: Lock transaksi di weekly-outlook dan advisory lock di reporting-calendar", () => {
  it("mengunci baris proyek dengan FOR UPDATE pada saveWeeklyOutlookRowAction", async () => {
    const rawCalls: Array<{ strings: TemplateStringsArray; values: unknown[] }> = [];
    activeMockDb = createBaseMockDb(
      {},
      {
        $queryRaw: async (...args: unknown[]) => {
          const [strings, ...values] = args as [TemplateStringsArray, ...unknown[]];
          rawCalls.push({ strings, values });
          return [];
        },
      }
    );

    const res = await saveWeeklyOutlookRowAction({
      projectId: "prj-a",
      weeklyOutlook: "On Target",
    });
    assert.equal(res.success, true);
    assert.equal(rawCalls.length, 1);
    const sql = rawCalls[0].strings.join(" ");
    assert.match(sql, /SELECT id FROM projects WHERE id = .* FOR UPDATE/i);
    assert.deepEqual(rawCalls[0].values, ["prj-a"]);
  });

  it("mengambil pg_advisory_xact_lock sebelum deleteMany + create pada saveReportingWeekDefinitionsAction", async () => {
    setActiveUser("u-admin");
    const callOrder: string[] = [];
    let advisoryKey: unknown = null;

    activeMockDb = createBaseMockDb(
      {
        reportingWeekDefinition: {
          deleteMany: async () => {
            callOrder.push("deleteMany");
            return { count: 0 };
          },
          create: async (args: unknown) => {
            callOrder.push("create");
            const { data } = args as { data: Record<string, unknown> };
            return { id: `rwd-${data.weekOrder}`, ...data };
          },
        },
      },
      {
        $queryRaw: async (...args: unknown[]) => {
          const [strings, ...values] = args as [TemplateStringsArray, ...unknown[]];
          const sql = strings.join(" ");
          assert.match(sql, /SELECT pg_advisory_xact_lock\(hashtext\(/i);
          advisoryKey = values[0];
          callOrder.push("advisoryLock");
          return [];
        },
      }
    );

    const res = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 1, weekName: "W1", startDate: "2026-12-01", endDate: "2026-12-07" },
        { weekOrder: 2, weekName: "W2", startDate: "2026-12-08", endDate: "2026-12-14" },
      ],
    });
    assert.equal(res.success, true);
    assert.equal(advisoryKey, "reporting-week:2026-12");
    assert.deepEqual(callOrder, ["advisoryLock", "deleteMany", "create", "create"]);
  });
});

describe("BE-08: Validasi peran target PIC & akses PT PIC saat companyId proyek berubah", () => {
  it("menolak penugasan VIEWER atau APPROVER sebagai PIC pada createProjectAction dan updateProjectAction", async () => {
    setActiveUser("u-admin");

    const createWithViewer = await createProjectAction({
      code: "PRJ-TEST-01",
      name: "Proyek Uji Viewer PIC",
      companyId: "cmp-a",
      picId: "u-viewer-a",
      afceValue: 100_000_000,
      baselineStartDate: "2026-01-01",
      baselineEndDate: "2026-06-30",
      targetEndDate: "2026-06-30",
    });
    assert.equal(createWithViewer.success, false);
    assert.match(createWithViewer.error || "", /peran PIC atau Admin/i);

    const updateWithApprover = await updateProjectAction("prj-a", {
      picId: "u-approver-a",
    });
    assert.equal(updateWithApprover.success, false);
    assert.match(updateWithApprover.error || "", /peran PIC atau Admin/i);
  });

  it("menolak perubahan companyId proyek jika existing.picId non-Admin tidak punya akses ke PT baru", async () => {
    setActiveUser("u-admin");
    activeMockDb = createBaseMockDb({
      project: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string } })?.where;
          if (where?.id === "prj-a") {
            return {
              ...PROJECTS["prj-a"],
              locationId: null,
              locationIds: [],
              workItems: [],
              boqItems: [],
            };
          }
          return null;
        },
      },
    });

    const blockedCompanyChange = await updateProjectAction("prj-a", {
      companyId: "cmp-b",
    });
    assert.equal(blockedCompanyChange.success, false);
    assert.match(blockedCompanyChange.error || "", /PIC proyek saat ini belum memiliki akses/i);

    const allowedWithPicTransfer = await updateProjectAction("prj-a", {
      companyId: "cmp-b",
      picId: "u-pic-b",
    });
    assert.equal(allowedWithPicTransfer.success, true);

    // Proyek dengan PIC ber-role ADMIN tetap boleh pindah PT tanpa mengganti picId
    activeMockDb = createBaseMockDb({
      project: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string } })?.where;
          if (where?.id === "prj-a") {
            return {
              ...PROJECTS["prj-a"],
              picId: "u-admin",
              locationId: null,
              locationIds: [],
              workItems: [],
              boqItems: [],
            };
          }
          return null;
        },
      },
    });

    const allowedWithAdminPic = await updateProjectAction("prj-a", {
      companyId: "cmp-b",
    });
    assert.equal(allowedWithAdminPic.success, true);
  });
});
