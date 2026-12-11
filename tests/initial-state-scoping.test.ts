import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterAccessibleProjectIdsFromRows,
  resolveAuditCategoryEntityTypes,
  toProjectCountsMap,
} from "@/server/state/pure-helpers";
import { mapMasterDataPayload, toDateStr } from "@/server/state/mappers";

describe("initial-state-scoping", () => {
  const locMap = new Map<string, string>([
    ["loc-pt1", "pt-1"],
    ["loc-pt2", "pt-2"],
  ]);

  const sampleProjects = [
    {
      id: "prj-pt1-active",
      companyId: "pt-1",
      locationId: "loc-pt1",
      locationIds: ["loc-pt1"],
      picId: "pic-a",
      createdById: "pic-a",
      deletedAt: null,
    },
    {
      id: "prj-pt1-deleted-a",
      companyId: "pt-1",
      locationId: "loc-pt1",
      locationIds: ["loc-pt1"],
      picId: "pic-a",
      createdById: "pic-a",
      deletedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "prj-pt1-deleted-b",
      companyId: "pt-1",
      locationId: "loc-pt1",
      locationIds: ["loc-pt1"],
      picId: "pic-b",
      createdById: "pic-b",
      deletedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "prj-pt2-fallback-loc",
      companyId: null,
      locationId: null,
      locationIds: ["loc-pt2"],
      picId: "pic-b",
      createdById: "pic-b",
      deletedAt: null,
    },
  ];

  it("membatasi proyek non-Admin per PT dan menjaga aturan soft-delete PIC", () => {
    const visibleForPicA = filterAccessibleProjectIdsFromRows(sampleProjects, {
      userId: "pic-a",
      role: "PIC",
      isAdminUser: false,
      assignedCompanyIds: ["pt-1"],
      locationCompanyById: locMap,
    });
    assert.deepEqual(visibleForPicA, ["prj-pt1-active", "prj-pt1-deleted-a"]);

    const visibleForApproverPt2 = filterAccessibleProjectIdsFromRows(sampleProjects, {
      userId: "app-2",
      role: "APPROVER",
      isAdminUser: false,
      assignedCompanyIds: ["pt-2"],
      locationCompanyById: locMap,
    });
    assert.deepEqual(visibleForApproverPt2, ["prj-pt2-fallback-loc"]);

    const visibleNoCompany = filterAccessibleProjectIdsFromRows(sampleProjects, {
      userId: "viewer-x",
      role: "VIEWER",
      isAdminUser: false,
      assignedCompanyIds: [],
      locationCompanyById: locMap,
    });
    assert.deepEqual(visibleNoCompany, []);
  });

  it("mengizinkan ADMIN melihat seluruh proyek tanpa filter PT", () => {
    const visibleAdmin = filterAccessibleProjectIdsFromRows(sampleProjects, {
      userId: "admin-1",
      role: "ADMIN",
      isAdminUser: true,
      assignedCompanyIds: [],
      locationCompanyById: locMap,
    });
    assert.equal(visibleAdmin.length, 4);
  });

  it("memetakan agregasi count kolaborasi dan kategori audit log secara akurat", () => {
    const counts = toProjectCountsMap([
      { projectId: "prj-1", cnt: 5 },
      { projectId: "prj-2", cnt: 0 },
      { projectId: null, cnt: 9 },
    ]);
    assert.deepEqual(counts, { "prj-1": 5, "prj-2": 0 });

    assert.deepEqual(resolveAuditCategoryEntityTypes("BARANG"), [
      "PR",
      "PO",
      "GR",
      "GOODS_HANDOVER",
      "VENDOR_EVALUATION",
    ]);
    assert.deepEqual(resolveAuditCategoryEntityTypes("JASA"), [
      "USPK",
      "TECHNICAL_EVALUATION",
      "SPK",
      "SERVICE_HANDOVER",
    ]);
    assert.equal(resolveAuditCategoryEntityTypes("ALL"), null);
  });

  it("mengonversi timestamp UTC dan string Postgres ke tanggal kalender WIB tanpa geser H-1", () => {
    // 2026-05-09T18:30:00Z = 2026-05-10 01:30 WIB
    assert.equal(toDateStr(new Date("2026-05-09T18:30:00.000Z")), "2026-05-10");
    // Format json_agg Postgres tanpa suffix Z
    assert.equal(toDateStr("2026-05-09T18:30:00.123"), "2026-05-10");
    // Kolom tanggal murni UTC midnight (00:00Z = 07:00 WIB -> tetap hari sama)
    assert.equal(toDateStr(new Date("2026-05-09T00:00:00.000Z")), "2026-05-09");
    assert.equal(toDateStr("2026-05-09T00:00:00"), "2026-05-09");
    assert.equal(toDateStr("2026-05-09"), "2026-05-09");
    assert.equal(toDateStr(null), "");
  });

  it("menyaring direktori pengguna non-Admin agar hanya menampilkan PT terkait, Admin, dan PIC proyek terlihat", () => {
    const rawUsers = [
      { id: "u-admin", name: "Admin Pusat", email: "admin@pt.id", role: "ADMIN", assignedCompanyIds: [], isActive: true, updatedAt: "2026-05-01" },
      { id: "u-pic-a", name: "PIC PT A", email: "pica@pt.id", role: "PIC", assignedCompanyIds: ["pt-1"], isActive: true, updatedAt: "2026-05-01" },
      { id: "u-app-a", name: "Approver PT A", email: "appa@pt.id", role: "APPROVER", assignedCompanyIds: ["pt-1"], isActive: true, updatedAt: "2026-05-01" },
      { id: "u-pic-b", name: "PIC PT B", email: "picb@pt.id", role: "PIC", assignedCompanyIds: ["pt-2"], isActive: true, updatedAt: "2026-05-01" },
      { id: "u-pic-ref", name: "Ex PIC PT A", email: "expic@pt.id", role: "PIC", assignedCompanyIds: [], isActive: false, updatedAt: "2026-05-01" },
    ];

    const mappedForNonAdmin = mapMasterDataPayload({
      regions: [],
      companies: [],
      locations: [],
      blocks: [],
      materials: [],
      suppliers: [],
      users: rawUsers,
      matrixRules: [],
      categories: [],
      projectTypes: [],
      procurementTypes: [],
      isAdminUser: false,
      activeUserId: "u-pic-a",
      assignedCompanySet: new Set(["pt-1"]),
      referencedPicIds: new Set(["u-pic-ref"]),
    });

    const visibleUserIds = mappedForNonAdmin.users.map((u) => u.id);
    assert.equal(visibleUserIds.includes("u-admin"), true);
    assert.equal(visibleUserIds.includes("u-pic-a"), true);
    assert.equal(visibleUserIds.includes("u-app-a"), true);
    assert.equal(visibleUserIds.includes("u-pic-ref"), true);
    assert.equal(visibleUserIds.includes("u-pic-b"), false);
  });
});
