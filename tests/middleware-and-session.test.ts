import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { authConfig } from "@/auth.config";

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
const previousDefaultUserPassword = process.env.DEFAULT_USER_PASSWORD;
const previousAuthSecret = process.env.AUTH_SECRET;

let isSessionVersionValid: typeof import("@/server/auth-guard").isSessionVersionValid;
let addMasterDataUserAction: typeof import("@/server/actions/master-data").addMasterDataUserAction;
let middlewareHandler: typeof import("@/middleware").default;
let middlewareConfig: typeof import("@/middleware").config;

before(async () => {
  globalForPrisma.prisma = dbProxy;
  if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET) {
    process.env.AUTH_SECRET = "test-middleware-secret-32-chars-minimum";
  }
  ({ isSessionVersionValid } = await import("@/server/auth-guard"));
  ({ addMasterDataUserAction } = await import("@/server/actions/master-data"));
  ({ default: middlewareHandler, config: middlewareConfig } = await import("@/middleware"));
});

after(() => {
  globalForPrisma.prisma = previousGlobalPrisma;
  if (previousTestAuthUserId === undefined) {
    delete process.env.TEST_AUTH_USER_ID;
  } else {
    process.env.TEST_AUTH_USER_ID = previousTestAuthUserId;
  }
  if (previousDefaultUserPassword === undefined) {
    delete process.env.DEFAULT_USER_PASSWORD;
  } else {
    process.env.DEFAULT_USER_PASSWORD = previousDefaultUserPassword;
  }
  if (previousAuthSecret === undefined) {
    delete process.env.AUTH_SECRET;
  } else {
    process.env.AUTH_SECRET = previousAuthSecret;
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
};

function createBaseMockDb(
  overrides: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {}
): MockDbShape {
  const base: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {
    user: {
      findUnique: async (args: unknown) => {
        const where = (args as { where?: { id?: string; email?: string } })?.where;
        if (where?.id) return USERS[where.id] ?? null;
        if (where?.email) {
          return Object.values(USERS).find((u) => u.email === where.email) ?? null;
        }
        return null;
      },
      create: async (args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return {
          id: "u-created-1",
          name: data.name,
          email: data.email,
          role: data.role,
          jabatan: data.jabatan,
          estateName: data.estateName ?? null,
          assignedCompanyIds: data.assignedCompanyIds ?? [],
          bio: null,
          timeZone: "WIB",
          avatarUrl: null,
          isActive: data.isActive ?? true,
          updatedAt: new Date("2026-12-10T00:00:00.000Z"),
        };
      },
    },
    company: {
      findMany: async (args: unknown) => {
        const ids = (args as { where?: { id?: { in?: string[] } } })?.where?.id?.in ?? [];
        return ids.filter((id) => id === "cmp-a" || id === "cmp-b").map((id) => ({ id }));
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
    $queryRaw: async () => [],
    $transaction: async (fn: (tx: MockDbShape) => Promise<unknown>) => fn(dbProxy),
    ...base,
  };
}

function invokeAuthorized(pathname: string, user: { id: string; role: string } | null) {
  const authorized = authConfig.callbacks?.authorized;
  assert.ok(authorized, "authConfig.callbacks.authorized harus tersedia");
  return authorized({
    auth: user ? ({ user } as never) : null,
    request: { nextUrl: new URL(`http://localhost:3000${pathname}`) } as never,
  });
}

beforeEach(() => {
  process.env.TEST_AUTH_USER_ID = "u-admin";
  delete process.env.DEFAULT_USER_PASSWORD;
  activeMockDb = createBaseMockDb();
});

describe("authConfig.callbacks.authorized & perilaku src/middleware.ts", () => {
  it("mengarahkan root (/) dan /login sesuai status login", () => {
    const rootGuest = invokeAuthorized("/", null);
    assert.ok(rootGuest instanceof Response);
    assert.equal(new URL(rootGuest.headers.get("location") || "").pathname, "/login");

    const rootUser = invokeAuthorized("/", { id: "u-pic", role: "PIC" });
    assert.ok(rootUser instanceof Response);
    assert.equal(new URL(rootUser.headers.get("location") || "").pathname, "/dashboard");

    const loginGuest = invokeAuthorized("/login", null);
    assert.equal(loginGuest, true);

    const loginUser = invokeAuthorized("/login", { id: "u-pic", role: "PIC" });
    assert.ok(loginUser instanceof Response);
    assert.equal(new URL(loginUser.headers.get("location") || "").pathname, "/dashboard");
  });

  it("memproteksi rute privat aplikasi dan membatasi /master-data hanya untuk ADMIN", () => {
    const privateRoutes = [
      "/dashboard",
      "/workspace/prj-1",
      "/master-data",
      "/master-data/users",
      "/settings",
      "/notifications",
      "/reports",
      "/guide",
    ];

    for (const route of privateRoutes) {
      assert.equal(invokeAuthorized(route, null), false, `Rute ${route} harus ditolak saat belum login`);
    }

    for (const route of ["/dashboard", "/workspace/prj-1", "/settings", "/notifications", "/reports", "/guide"]) {
      assert.equal(invokeAuthorized(route, { id: "u-pic", role: "PIC" }), true);
    }

    for (const role of ["PIC", "APPROVER", "VIEWER"]) {
      const res = invokeAuthorized("/master-data/users", { id: "u-1", role });
      assert.ok(res instanceof Response, `Peran ${role} harus dialihkan dari /master-data`);
      assert.equal(new URL(res.headers.get("location") || "").pathname, "/dashboard");
    }

    assert.equal(invokeAuthorized("/master-data/users", { id: "u-admin", role: "ADMIN" }), true);
  });

  it("meloloskan rute API di callback authorized agar middleware dapat membalas JSON 401 untuk API privat", async () => {
    assert.equal(invokeAuthorized("/api/health", null), true);
    assert.equal(invokeAuthorized("/api/auth/session", null), true);
    assert.equal(invokeAuthorized("/api/cron/check-deadlines", null), true);
    assert.equal(invokeAuthorized("/api/projects", null), true);

    assert.ok(middlewareConfig.matcher.includes("/api/:path*"));
    assert.ok(middlewareConfig.matcher.includes("/master-data/:path*"));

    const invokeMiddleware = middlewareHandler as unknown as (
      req: NextRequest,
      ctx: unknown
    ) => Promise<Response | undefined>;

    const privateApiRes = await invokeMiddleware(
      new NextRequest("http://localhost:3000/api/projects"),
      {}
    );
    assert.ok(privateApiRes instanceof Response);
    assert.equal(privateApiRes.status, 401);
    const body = (await privateApiRes.json()) as { success: boolean; error: string };
    assert.equal(body.success, false);
    assert.match(body.error, /Sesi Anda telah berakhir/i);

    const uploadApiRes = await invokeMiddleware(
      new NextRequest("http://localhost:3000/api/upload", { method: "POST" }),
      {}
    );
    assert.ok(uploadApiRes instanceof Response);
    assert.equal(uploadApiRes.status, 401);

    const healthApiRes = await invokeMiddleware(
      new NextRequest("http://localhost:3000/api/health"),
      {}
    );
    if (healthApiRes) {
      assert.notEqual(healthApiRes.status, 401);
    }

    const cronApiRes = await invokeMiddleware(
      new NextRequest("http://localhost:3000/api/cron/check-deadlines"),
      {}
    );
    if (cronApiRes) {
      assert.notEqual(cronApiRes.status, 401);
    }
  });

  it("memvalidasi sessionVersion dan propagasi klaim jwt/session callback", async () => {
    assert.equal(isSessionVersionValid(undefined, 1), true);
    assert.equal(isSessionVersionValid(undefined, 2), false);
    assert.equal(isSessionVersionValid(2, 2), true);
    assert.equal(isSessionVersionValid(1, 2), false);
    assert.equal(isSessionVersionValid("invalid", 1), false);

    const jwtCb = authConfig.callbacks?.jwt;
    const sessionCb = authConfig.callbacks?.session;
    assert.ok(jwtCb && sessionCb);

    const token = await jwtCb({
      token: {},
      user: {
        id: "u-pic",
        name: "PIC Kebun",
        email: "pic@wm.local",
        role: "PIC",
        jabatan: "Asisten Sipil",
        estateName: "Kebun A",
        sessionVersion: 3,
      } as never,
      trigger: "signIn",
      account: null,
    });
    assert.ok(token);
    assert.equal(token.id, "u-pic");
    assert.equal(token.role, "PIC");
    assert.equal(token.sessionVersion, 3);

    const session = await sessionCb({
      session: { user: { name: "", email: "" }, expires: "2026-12-31T00:00:00.000Z" } as never,
      token,
      user: {} as never,
      trigger: "update",
      newSession: undefined,
    });
    const sessionUser = session.user as unknown as Record<string, unknown>;
    assert.equal(sessionUser.id, "u-pic");
    assert.equal(sessionUser.role, "PIC");
    assert.equal(sessionUser.sessionVersion, 3);
  });
});

describe("addMasterDataUserAction dan generatedTemporaryPassword", () => {
  it("mengembalikan generatedTemporaryPassword acak kuat saat password kosong dan DEFAULT_USER_PASSWORD tidak disetel", async () => {
    let savedPasswordHash = "";
    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string; email?: string } })?.where;
          if (where?.id) return USERS[where.id] ?? null;
          return null;
        },
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          savedPasswordHash = String(data.passwordHash || "");
          return {
            id: "u-new-1",
            name: data.name,
            email: data.email,
            role: data.role,
            jabatan: data.jabatan,
            estateName: data.estateName ?? null,
            assignedCompanyIds: data.assignedCompanyIds ?? [],
            bio: null,
            timeZone: "WIB",
            avatarUrl: null,
            isActive: true,
            updatedAt: new Date("2026-12-10T00:00:00.000Z"),
          };
        },
      },
    });

    const res = await addMasterDataUserAction({
      name: "Budi Santoso",
      email: "budi@wm.local",
      role: "PIC",
      jabatan: "Asisten Sipil",
      assignedCompanyIds: ["cmp-a"],
    });

    assert.equal(res.success, true);
    if (!res.success) return;
    assert.ok(res.generatedTemporaryPassword);
    assert.ok(res.generatedTemporaryPassword.length >= 16);
    assert.equal(await bcrypt.compare(res.generatedTemporaryPassword, savedPasswordHash), true);
  });

  it("tidak mengembalikan generatedTemporaryPassword saat password diisi eksplisit atau memakai DEFAULT_USER_PASSWORD", async () => {
    let savedPasswordHash = "";
    activeMockDb = createBaseMockDb({
      user: {
        findUnique: async (args: unknown) => {
          const where = (args as { where?: { id?: string } })?.where;
          if (where?.id) return USERS[where.id] ?? null;
          return null;
        },
        create: async (args: unknown) => {
          const { data } = args as { data: Record<string, unknown> };
          savedPasswordHash = String(data.passwordHash || "");
          return {
            id: "u-new-2",
            name: data.name,
            email: data.email,
            role: data.role,
            jabatan: data.jabatan,
            estateName: null,
            assignedCompanyIds: [],
            bio: null,
            timeZone: "WIB",
            avatarUrl: null,
            isActive: true,
            updatedAt: new Date("2026-12-10T00:00:00.000Z"),
          };
        },
      },
    });

    const explicitRes = await addMasterDataUserAction({
      name: "Sari Dewi",
      email: "sari@wm.local",
      password: "PasswordKuat123!",
      role: "APPROVER",
    });
    assert.equal(explicitRes.success, true);
    if (!explicitRes.success) return;
    assert.equal(explicitRes.generatedTemporaryPassword, undefined);
    assert.equal(await bcrypt.compare("PasswordKuat123!", savedPasswordHash), true);

    process.env.DEFAULT_USER_PASSWORD = "EnvDefaultPassword99";
    const envDefaultRes = await addMasterDataUserAction({
      name: "Dian Pratama",
      email: "dian@wm.local",
      role: "VIEWER",
    });
    assert.equal(envDefaultRes.success, true);
    if (!envDefaultRes.success) return;
    assert.equal(envDefaultRes.generatedTemporaryPassword, undefined);
    assert.equal(await bcrypt.compare("EnvDefaultPassword99", savedPasswordHash), true);
  });

  it("menolak non-ADMIN, email duplikat, dan assignedCompanyIds yang tidak terdaftar", async () => {
    process.env.TEST_AUTH_USER_ID = "u-pic";
    const nonAdminRes = await addMasterDataUserAction({
      name: "User Gagal",
      email: "gagal@wm.local",
      role: "VIEWER",
    });
    assert.equal(nonAdminRes.success, false);
    assert.match(nonAdminRes.error || "", /izin|ADMIN/i);

    process.env.TEST_AUTH_USER_ID = "u-admin";
    const dupEmailRes = await addMasterDataUserAction({
      name: "PIC Duplikat",
      email: "PIC@WM.LOCAL",
      role: "PIC",
    });
    assert.equal(dupEmailRes.success, false);
    assert.match(dupEmailRes.error || "", /sudah terdaftar/i);

    const invalidCompanyRes = await addMasterDataUserAction({
      name: "PIC PT Invalid",
      email: "baru@wm.local",
      role: "PIC",
      assignedCompanyIds: ["cmp-tidak-ada"],
    });
    assert.equal(invalidCompanyRes.success, false);
    assert.match(invalidCompanyRes.error || "", /ID perusahaan \(PT\) yang ditugaskan tidak ditemukan/i);
  });
});
