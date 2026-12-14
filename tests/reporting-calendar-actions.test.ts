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

let saveReportingCalendarSettingAction: typeof import("@/server/actions/reporting-calendar").saveReportingCalendarSettingAction;
let saveReportingWeekDefinitionsAction: typeof import("@/server/actions/reporting-calendar").saveReportingWeekDefinitionsAction;
let resetReportingWeekDefinitionsAction: typeof import("@/server/actions/reporting-calendar").resetReportingWeekDefinitionsAction;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  ({
    saveReportingCalendarSettingAction,
    saveReportingWeekDefinitionsAction,
    resetReportingWeekDefinitionsAction,
  } = await import("@/server/actions/reporting-calendar"));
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
  "u-pic": {
    id: "u-pic",
    name: "PIC Kebun",
    email: "pic@wm.local",
    role: "PIC",
    jabatan: "Asisten Sipil",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-approver": {
    id: "u-approver",
    name: "Approver Kebun",
    email: "approver@wm.local",
    role: "APPROVER",
    jabatan: "Estate Manager",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
  "u-viewer": {
    id: "u-viewer",
    name: "Viewer Kebun",
    email: "viewer@wm.local",
    role: "VIEWER",
    jabatan: "Staf",
    estateName: "Kebun A",
    assignedCompanyIds: ["cmp-a"],
    isActive: true,
    sessionVersion: 1,
  },
};

function setActiveUser(userId?: string) {
  if (!userId) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = userId;
  }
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
    reportingCalendarSetting: {
      findUnique: async () => null,
      upsert: async (args: unknown) => {
        const { create } = args as { create: Record<string, unknown> };
        return { ...create, updatedAt: new Date("2026-12-10T00:00:00.000Z") };
      },
    },
    reportingWeekDefinition: {
      deleteMany: async () => ({ count: 0 }),
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return { id: `rwd-${data.weekOrder}`, ...data };
      },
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
  setActiveUser("u-admin");
  activeMockDb = createBaseMockDb();
});

describe("saveReportingCalendarSettingAction", () => {
  it("hanya mengizinkan peran ADMIN untuk mengubah pengaturan kalender laporan", async () => {
    for (const userId of ["u-pic", "u-approver", "u-viewer"]) {
      setActiveUser(userId);
      const res = await saveReportingCalendarSettingAction({
        weekStartDay: 1,
        defaultWeekPrefix: "M",
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /izin|ADMIN/i);
    }

    setActiveUser("u-tidak-ada");
    const unauthRes = await saveReportingCalendarSettingAction({
      weekStartDay: 1,
      defaultWeekPrefix: "M",
    });
    assert.equal(unauthRes.success, false);
    assert.match(unauthRes.error || "", /berakhir|login|masuk/i);
  });

  it("memvalidasi rentang weekStartDay dan awalan nama minggu", async () => {
    const badDay = await saveReportingCalendarSettingAction({
      weekStartDay: 7,
      defaultWeekPrefix: "W",
    });
    assert.equal(badDay.success, false);

    const negativeDay = await saveReportingCalendarSettingAction({
      weekStartDay: -1,
      defaultWeekPrefix: "W",
    });
    assert.equal(negativeDay.success, false);

    const emptyPrefix = await saveReportingCalendarSettingAction({
      weekStartDay: 1,
      defaultWeekPrefix: "   ",
    });
    assert.equal(emptyPrefix.success, false);
  });

  it("menyimpan pengaturan siklus minggu via upsert dan mencatat beforeData/afterData di audit log", async () => {
    const auditPayloads: Array<Record<string, unknown>> = [];
    let upsertPayload: Record<string, unknown> | null = null;

    activeMockDb = createBaseMockDb({
      reportingCalendarSetting: {
        findUnique: async () => ({
          id: "default",
          weekStartDay: 1,
          defaultWeekPrefix: "W",
        }),
        upsert: async (args: unknown) => {
          upsertPayload = args as Record<string, unknown>;
          const { update } = args as { update: Record<string, unknown> };
          return {
            id: "default",
            ...update,
            updatedAt: new Date("2026-12-10T01:00:00.000Z"),
          };
        },
      },
      auditLog: {
        create: async (args: unknown) => {
          auditPayloads.push((args as { data: Record<string, unknown> }).data);
          return args;
        },
      },
    });

    const res = await saveReportingCalendarSettingAction({
      weekStartDay: 6,
      defaultWeekPrefix: "MG",
    });

    assert.equal(res.success, true);
    assert.ok(upsertPayload);
    const typedUpsert = upsertPayload as {
      where: { id: string };
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    assert.equal(typedUpsert.where.id, "default");
    assert.equal(typedUpsert.update.weekStartDay, 6);
    assert.equal(typedUpsert.update.defaultWeekPrefix, "MG");
    assert.equal(typedUpsert.update.updatedById, "u-admin");

    assert.equal(auditPayloads.length, 1);
    assert.deepEqual(auditPayloads[0].beforeData, {
      weekStartDay: 1,
      defaultWeekPrefix: "W",
    });
    assert.deepEqual(auditPayloads[0].afterData, {
      weekStartDay: 6,
      defaultWeekPrefix: "MG",
    });
  });
});

describe("saveReportingWeekDefinitionsAction", () => {
  it("menolak pengguna non-ADMIN", async () => {
    for (const userId of ["u-pic", "u-approver", "u-viewer"]) {
      setActiveUser(userId);
      const res = await saveReportingWeekDefinitionsAction({
        year: 2026,
        month: 12,
        weeks: [
          { weekOrder: 1, weekName: "W1", startDate: "2026-12-01", endDate: "2026-12-07" },
        ],
      });
      assert.equal(res.success, false);
      assert.match(res.error || "", /izin|ADMIN/i);
    }
  });

  it("menolak duplikat weekOrder dalam satu bulan sebelum transaksi dijalankan", async () => {
    let txCalled = false;
    activeMockDb = createBaseMockDb(
      {},
      {
        $transaction: async (fn) => {
          txCalled = true;
          return fn(dbProxy);
        },
      }
    );

    const res = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 1, weekName: "W1", startDate: "2026-12-01", endDate: "2026-12-07" },
        { weekOrder: 1, weekName: "W1 Duplikat", startDate: "2026-12-08", endDate: "2026-12-14" },
      ],
    });

    assert.equal(res.success, false);
    assert.match(res.error || "", /Nomor urut minggu \(1\) tidak boleh duplikat/i);
    assert.equal(txCalled, false);
  });

  it("menolak overlap tanggal antar-minggu baik bertabrakan di hari batas maupun mundur", async () => {
    let txCalled = false;
    activeMockDb = createBaseMockDb(
      {},
      {
        $transaction: async (fn) => {
          txCalled = true;
          return fn(dbProxy);
        },
      }
    );

    const touchBoundaryRes = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 1, weekName: "W1", startDate: "2026-12-01", endDate: "2026-12-07" },
        { weekOrder: 2, weekName: "W2", startDate: "2026-12-07", endDate: "2026-12-14" },
      ],
    });
    assert.equal(touchBoundaryRes.success, false);
    assert.match(touchBoundaryRes.error || "", /tumpang tindih atau mendahului/i);

    const backwardRes = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 1, weekName: "W1", startDate: "2026-12-10", endDate: "2026-12-16" },
        { weekOrder: 2, weekName: "W2", startDate: "2026-12-01", endDate: "2026-12-09" },
      ],
    });
    assert.equal(backwardRes.success, false);
    assert.match(backwardRes.error || "", /tumpang tindih atau mendahului/i);
    assert.equal(txCalled, false);
  });

  it("menolak rentang minggu dengan startDate melebihi endDate", async () => {
    const res = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 1, weekName: "W1", startDate: "2026-12-10", endDate: "2026-12-05" },
      ],
    });
    assert.equal(res.success, false);
    assert.match(res.error || "", /tanggal mulai melebihi tanggal selesai/i);
  });

  it("mengambil pg_advisory_xact_lock sebelum deleteMany dan create berurutan sesuai weekOrder", async () => {
    const callOrder: string[] = [];
    const createdRows: Array<Record<string, unknown>> = [];
    let lockKeyUsed: unknown = null;

    activeMockDb = createBaseMockDb(
      {
        reportingWeekDefinition: {
          deleteMany: async (args: unknown) => {
            callOrder.push("deleteMany");
            const where = (args as { where: { year: number; month: number } }).where;
            assert.deepEqual(where, { year: 2026, month: 12 });
            return { count: 2 };
          },
          create: async (args: unknown) => {
            const { data } = args as { data: Record<string, unknown> };
            callOrder.push(`create:${String(data.weekOrder)}`);
            createdRows.push(data);
            return { id: `rwd-${data.weekOrder}`, ...data };
          },
        },
      },
      {
        $queryRaw: async (...args: unknown[]) => {
          const [strings, ...values] = args as [TemplateStringsArray, ...unknown[]];
          const sql = strings.join(" ");
          assert.match(sql, /SELECT pg_advisory_xact_lock\(hashtext\(/i);
          lockKeyUsed = values[0];
          callOrder.push("advisoryLock");
          return [];
        },
      }
    );

    // Kirim weekOrder tidak berurutan untuk memastikan server mengurutkannya sebelum validasi & simpan.
    const res = await saveReportingWeekDefinitionsAction({
      year: 2026,
      month: 12,
      weeks: [
        { weekOrder: 2, weekName: " W2 ", startDate: "2026-12-08", endDate: "2026-12-14" },
        { weekOrder: 1, weekName: " W1 ", startDate: "2026-12-01", endDate: "2026-12-07" },
      ],
    });

    assert.equal(res.success, true);
    assert.equal(lockKeyUsed, "reporting-week:2026-12");
    assert.deepEqual(callOrder, ["advisoryLock", "deleteMany", "create:1", "create:2"]);
    assert.equal(createdRows.length, 2);
    assert.equal(createdRows[0].weekName, "W1");
    assert.equal(createdRows[0].updatedById, "u-admin");
    assert.equal((createdRows[0].startDate as Date).toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal((createdRows[0].endDate as Date).toISOString(), "2026-12-07T00:00:00.000Z");
    assert.equal(createdRows[1].weekName, "W2");
  });
});

describe("resetReportingWeekDefinitionsAction", () => {
  it("hanya mengizinkan ADMIN untuk mereset override minggu laporan", async () => {
    for (const userId of ["u-pic", "u-approver", "u-viewer"]) {
      setActiveUser(userId);
      const res = await resetReportingWeekDefinitionsAction({ year: 2026, month: 12 });
      assert.equal(res.success, false);
      assert.match(res.error || "", /izin|ADMIN/i);
    }
  });

  it("mengambil pg_advisory_xact_lock lalu menghapus override dan mencatat audit log", async () => {
    const callOrder: string[] = [];
    const auditPayloads: Array<Record<string, unknown>> = [];
    let lockKeyUsed: unknown = null;

    activeMockDb = createBaseMockDb(
      {
        reportingWeekDefinition: {
          deleteMany: async (args: unknown) => {
            callOrder.push("deleteMany");
            const where = (args as { where: { year: number; month: number } }).where;
            assert.deepEqual(where, { year: 2026, month: 12 });
            return { count: 4 };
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
          const sql = strings.join(" ");
          assert.match(sql, /SELECT pg_advisory_xact_lock\(hashtext\(/i);
          lockKeyUsed = values[0];
          callOrder.push("advisoryLock");
          return [];
        },
      }
    );

    const res = await resetReportingWeekDefinitionsAction({ year: 2026, month: 12 });
    assert.equal(res.success, true);
    assert.equal(lockKeyUsed, "reporting-week:2026-12");
    assert.deepEqual(callOrder, ["advisoryLock", "deleteMany"]);
    assert.equal(auditPayloads.length, 1);
    assert.equal(auditPayloads[0].action, "DELETE");
    assert.deepEqual(auditPayloads[0].afterData, {
      year: 2026,
      month: 12,
      deletedCount: 4,
    });
  });
});
