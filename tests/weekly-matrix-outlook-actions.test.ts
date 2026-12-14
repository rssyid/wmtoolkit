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

let saveWeeklyMatrixRowAction: typeof import("@/server/actions/projects/weekly-matrix").saveWeeklyMatrixRowAction;
let saveWeeklyOutlookRowAction: typeof import("@/server/actions/projects/weekly-outlook").saveWeeklyOutlookRowAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({ saveWeeklyMatrixRowAction } = await import("@/server/actions/projects/weekly-matrix"));
  ({ saveWeeklyOutlookRowAction } = await import("@/server/actions/projects/weekly-outlook"));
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
    jabatan: "Staf",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
};

const PROJECTS: Record<string, Record<string, unknown>> = {
  "prj-a": {
    id: "prj-a",
    name: "Normalisasi Parit Kebun A",
    projectCode: "PRJ-A-01",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "IN_PROGRESS",
    actualStartDate: new Date("2026-01-10"),
    progressPercent: 25,
    weeklyOutlook: null,
    reportUom: null,
    reportVolume: null,
    reportNotes: null,
    needsAttention: false,
    weeklyIssue: null,
    correctiveAction: null,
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
    deletedAt: null,
  },
  "prj-a-trash": {
    id: "prj-a-trash",
    name: "Proyek Recycle Bin PT A",
    projectCode: "PRJ-A-TRASH",
    picId: "u-pic-a",
    createdById: "u-pic-a",
    companyId: "cmp-a",
    locationId: "loc-a1",
    locationIds: ["loc-a1"],
    status: "IN_PROGRESS",
    deletedAt: new Date("2026-12-01"),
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
        return { ...(PROJECTS[where.id] ?? { id: where.id, name: "Proyek" }), ...data };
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
      findFirst: async (args: unknown) => {
        const where = (args as { where?: { id?: string; projectId?: string } })?.where;
        if (!where?.projectId || !where?.id) return null;
        const proj = PROJECTS[where.projectId];
        if (!proj) return null;
        return {
          id: where.id,
          projectId: where.projectId,
          name: "Galian Parit Blok A",
          locationId: "loc-a1",
          plannedVolume: 100,
          unit: "m3",
          status: "PLANNED",
          progress: 0,
          weight: 50,
          project: {
            id: proj.id,
            name: proj.name,
            status: proj.status,
            companyId: proj.companyId,
            deletedAt: proj.deletedAt,
          },
        };
      },
      findMany: async () => [],
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
        return {
          id: where.id,
          projectId: "prj-a",
          name: "Galian Parit Blok A",
          locationId: "loc-a1",
          plannedVolume: 100,
          unit: "m3",
          status: "PLANNED",
          ...data,
        };
      },
    },
    workItemWeeklyEntry: {
      upsert: async (args: unknown) => {
        const { create } = args as { create: Record<string, unknown> };
        return { id: `wwe-${create.weekOrder}`, ...create };
      },
    },
    purchaseOrder: {
      count: async () => 0,
    },
    spk: {
      count: async () => 0,
    },
    progressLog: {
      count: async () => 0,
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

describe("saveWeeklyMatrixRowAction", () => {
  it("menegakkan RBAC dan isolasi PT pengguna serta menolak proyek di Recycle Bin", async () => {
    for (const userId of ["u-viewer-a", "u-approver-a", "u-pic-b"]) {
      setActiveUser(userId);
      const res = await saveWeeklyMatrixRowAction({
        projectId: "prj-a",
        workItemId: "wi-1",
        year: 2026,
        month: 12,
        entries: [{ weekOrder: 1, plannedVolume: 20 }],
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /izin|akses|hanya dapat dilakukan/i);
    }

    setActiveUser("u-pic-a");
    const trashRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a-trash",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      entries: [{ weekOrder: 1, plannedVolume: 20 }],
    });
    assert.equal(trashRes.success, false);
    assert.match(trashRes.error || "", /Recycle Bin/i);
  });

  it("menolak mutasi saat proyek berstatus COMPLETED atau CANCELLED", async () => {
    for (const projectId of ["prj-a-done", "prj-a-cancel"]) {
      const res = await saveWeeklyMatrixRowAction({
        projectId,
        workItemId: "wi-1",
        year: 2026,
        month: 12,
        entries: [{ weekOrder: 1, plannedVolume: 25 }],
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /Selesai atau Dibatalkan/i);
    }
  });

  it("mengunci baris proyek dengan SELECT ... FOR UPDATE sebelum membaca dan mengubah data", async () => {
    const callOrder: string[] = [];
    let lockedId: unknown = null;

    activeMockDb = createBaseMockDb(
      {
        workItem: {
          findFirst: async () => {
            callOrder.push("findWorkItem");
            return {
              id: "wi-1",
              projectId: "prj-a",
              name: "Galian Parit",
              locationId: "loc-a1",
              plannedVolume: 100,
              unit: "m3",
              status: "PLANNED",
              project: {
                id: "prj-a",
                name: "Normalisasi Parit Kebun A",
                status: "IN_PROGRESS",
                companyId: "cmp-a",
                deletedAt: null,
              },
            };
          },
        },
        workItemWeeklyEntry: {
          upsert: async (args: unknown) => {
            callOrder.push("upsertEntry");
            const { create } = args as { create: Record<string, unknown> };
            return { id: "wwe-1", ...create };
          },
        },
      },
      {
        $queryRaw: async (...args: unknown[]) => {
          const [strings, ...values] = args as [TemplateStringsArray, ...unknown[]];
          const sql = strings.join(" ");
          assert.match(sql, /SELECT id FROM projects WHERE id = .* FOR UPDATE/i);
          lockedId = values[0];
          callOrder.push("forUpdate");
          return [];
        },
      }
    );

    const res = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      entries: [{ weekOrder: 1, plannedVolume: 30 }],
    });

    assert.equal(res.success, true);
    assert.equal(lockedId, "prj-a");
    assert.equal(callOrder[0], "forUpdate");
    assert.ok(callOrder.indexOf("findWorkItem") > callOrder.indexOf("forUpdate"));
    assert.ok(callOrder.indexOf("upsertEntry") > callOrder.indexOf("findWorkItem"));
  });

  it("menegakkan isolasi PT pada workItemUpdates.locationId", async () => {
    const crossPtRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { locationId: "loc-b1" },
      entries: [],
    });
    assert.equal(crossPtRes.success, false);
    assert.match(crossPtRes.error || "", /tidak sesuai dengan perusahaan \(PT\) proyek/i);

    const unknownLocRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { locationId: "loc-tidak-ada" },
      entries: [],
    });
    assert.equal(unknownLocRes.success, false);
    assert.match(unknownLocRes.error || "", /Lokasi kebun \(UO\) yang dipilih tidak ditemukan/i);

    const samePtRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { locationId: "loc-a2" },
      entries: [],
    });
    assert.equal(samePtRes.success, true);
  });

  it("memblokir perubahan status manual saat WorkItem terikat eksekusi namun mengizinkan saat belum terikat", async () => {
    let capturedBoundUpdate: Record<string, unknown> | null = null;
    let projectRecalculateQueries = 0;

    activeMockDb = createBaseMockDb({
      purchaseOrder: { count: async () => 1 },
      workItem: {
        findFirst: async () => ({
          id: "wi-bound",
          projectId: "prj-a",
          name: "Pengadaan Pipa",
          locationId: "loc-a1",
          plannedVolume: 50,
          unit: "Batang",
          status: "IN_PROGRESS",
          project: {
            id: "prj-a",
            name: "Normalisasi Parit Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
        findMany: async () => {
          projectRecalculateQueries += 1;
          return [];
        },
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          capturedBoundUpdate = data;
          return { id: "wi-bound", projectId: "prj-a", name: "Pengadaan Pipa", ...data };
        },
      },
    });

    const boundRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-bound",
      year: 2026,
      month: 12,
      workItemUpdates: {
        status: "Completed",
        reportNotes: "Catatan terikat PO",
      },
      entries: [],
    });

    assert.equal(boundRes.success, true);
    assert.ok(capturedBoundUpdate);
    assert.equal((capturedBoundUpdate as Record<string, unknown>).status, undefined);
    assert.equal((capturedBoundUpdate as Record<string, unknown>).reportNotes, "Catatan terikat PO");
    assert.equal(projectRecalculateQueries, 0);

    // Saat belum terikat eksekusi (PO=0, SPK=0, progressLog=0), status manual diizinkan dan progres proyek dihitung ulang.
    let capturedFreeUpdate: Record<string, unknown> | null = null;
    let recalculated = false;
    activeMockDb = createBaseMockDb({
      workItem: {
        findFirst: async () => ({
          id: "wi-free",
          projectId: "prj-a",
          name: "Pekerjaan Persiapan",
          locationId: "loc-a1",
          plannedVolume: 10,
          unit: "Hari",
          status: "PLANNED",
          project: {
            id: "prj-a",
            name: "Normalisasi Parit Kebun A",
            status: "IN_PROGRESS",
            companyId: "cmp-a",
            deletedAt: null,
          },
        }),
        findMany: async () => {
          recalculated = true;
          return [{ progress: 50, weight: 100, status: "IN_PROGRESS" }];
        },
        update: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          capturedFreeUpdate = data;
          return { id: "wi-free", projectId: "prj-a", name: "Pekerjaan Persiapan", ...data };
        },
      },
    });

    const freeRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-free",
      year: 2026,
      month: 12,
      workItemUpdates: { status: "In Progress" },
      entries: [],
    });

    assert.equal(freeRes.success, true);
    assert.ok(capturedFreeUpdate);
    assert.equal((capturedFreeUpdate as Record<string, unknown>).status, "IN_PROGRESS");
    assert.equal(recalculated, true);
  });

  it("melakukan upsert entri mingguan beserta validasi format endDate", async () => {
    const upsertCalls: Array<Record<string, unknown>> = [];
    activeMockDb = createBaseMockDb({
      workItemWeeklyEntry: {
        upsert: async (args: unknown) => {
          upsertCalls.push(args as Record<string, unknown>);
          const { create } = args as { create: Record<string, unknown> };
          return { id: `wwe-${create.weekOrder}`, ...create };
        },
      },
    });

    const badDateRes = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: { endDate: "tanggal-salah" },
      entries: [{ weekOrder: 1, plannedVolume: 10 }],
    });
    assert.equal(badDateRes.success, false);
    assert.match(badDateRes.error || "", /tanggal selesai tidak valid/i);

    const res = await saveWeeklyMatrixRowAction({
      projectId: "prj-a",
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      workItemUpdates: {
        plannedVolume: 120,
        unit: " m3 ",
        endDate: "2026-12-28",
        reportNotes: " Normalisasi bertahap ",
      },
      entries: [
        { weekOrder: 1, plannedVolume: 40, manualActualVolume: 35, notes: " Minggu 1 " },
        { weekOrder: 2, plannedVolume: 80, manualActualVolume: null, notes: "  " },
      ],
    });

    assert.equal(res.success, true);
    assert.equal(upsertCalls.length, 2);

    const firstUpsert = upsertCalls[0] as {
      where: { workItemId_year_month_weekOrder: Record<string, unknown> };
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    assert.deepEqual(firstUpsert.where.workItemId_year_month_weekOrder, {
      workItemId: "wi-1",
      year: 2026,
      month: 12,
      weekOrder: 1,
    });
    assert.equal(firstUpsert.create.plannedVolume, 40);
    assert.equal(firstUpsert.create.manualActualVolume, 35);
    assert.equal(firstUpsert.create.notes, "Minggu 1");
    assert.equal(firstUpsert.create.updatedById, "u-pic-a");

    const secondUpsert = upsertCalls[1] as { create: Record<string, unknown> };
    assert.equal(secondUpsert.create.manualActualVolume, null);
    assert.equal(secondUpsert.create.notes, null);
  });
});

describe("saveWeeklyOutlookRowAction", () => {
  it("menegakkan RBAC dan isolasi PT serta menolak proyek di Recycle Bin", async () => {
    for (const userId of ["u-viewer-a", "u-approver-a", "u-pic-b"]) {
      setActiveUser(userId);
      const res = await saveWeeklyOutlookRowAction({
        projectId: "prj-a",
        weeklyOutlook: "On Target",
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /izin|akses|hanya dapat dilakukan/i);
    }

    setActiveUser("u-pic-a");
    const trashRes = await saveWeeklyOutlookRowAction({
      projectId: "prj-a-trash",
      weeklyOutlook: "On Target",
    });
    assert.equal(trashRes.success, false);
    assert.match(trashRes.error || "", /Recycle Bin/i);
  });

  it("menolak perubahan outlook jika proyek berstatus COMPLETED atau CANCELLED", async () => {
    for (const projectId of ["prj-a-done", "prj-a-cancel"]) {
      const res = await saveWeeklyOutlookRowAction({
        projectId,
        weeklyOutlook: "Selesai",
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /Selesai atau Dibatalkan/i);
    }
  });

  it("mengunci baris proyek dengan FOR UPDATE, memperbarui field outlook, dan mencatat audit log", async () => {
    const rawSqlCalls: Array<{ sql: string; values: unknown[] }> = [];
    const auditPayloads: Array<Record<string, unknown>> = [];
    let updatedData: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb(
      {
        project: {
          update: async (args: unknown) => {
            const { where, data } = args as { where: { id: string }; data: Record<string, unknown> };
            updatedData = data;
            return { ...PROJECTS[where.id], ...data };
          },
        },
        auditLog: {
          create: async (args: unknown) => {
            auditPayloads.push((args as { data: Record<string, unknown> }).data);
            return args;
          },
        },
      },
      {
        $queryRaw: async (...args: unknown[]) => {
          const [strings, ...values] = args as [TemplateStringsArray, ...unknown[]];
          rawSqlCalls.push({ sql: strings.join(" "), values });
          return [];
        },
      }
    );

    setActiveUser("u-admin");
    const res = await saveWeeklyOutlookRowAction({
      projectId: "prj-a",
      weeklyOutlook: "Potensi Carry Forward",
      reportUom: " m ",
      reportVolume: 450,
      reportNotes: " Kendala curah hujan tinggi ",
      needsAttention: true,
      weeklyIssue: " Akses jalan licin ",
      correctiveAction: " Tambah pompa dewatering ",
    });

    assert.equal(res.success, true);
    assert.equal(rawSqlCalls.length, 1);
    assert.match(rawSqlCalls[0].sql, /SELECT id FROM projects WHERE id = .* FOR UPDATE/i);
    assert.deepEqual(rawSqlCalls[0].values, ["prj-a"]);

    assert.ok(updatedData);
    assert.equal((updatedData as Record<string, unknown>).weeklyOutlook, "Potensi Carry Forward");
    assert.equal((updatedData as Record<string, unknown>).reportUom, "m");
    assert.equal((updatedData as Record<string, unknown>).reportVolume, 450);
    assert.equal((updatedData as Record<string, unknown>).reportNotes, "Kendala curah hujan tinggi");
    assert.equal((updatedData as Record<string, unknown>).needsAttention, true);
    assert.equal((updatedData as Record<string, unknown>).weeklyIssue, "Akses jalan licin");
    assert.equal(
      (updatedData as Record<string, unknown>).correctiveAction,
      "Tambah pompa dewatering"
    );

    assert.equal(auditPayloads.length, 1);
    assert.equal(auditPayloads[0].entityType, "PROJECT");
    assert.equal(auditPayloads[0].projectId, "prj-a");
  });
});
