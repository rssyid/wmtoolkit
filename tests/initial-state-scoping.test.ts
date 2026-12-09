import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterAccessibleProjectIdsFromRows,
  resolveAuditCategoryEntityTypes,
  toProjectCountsMap,
} from "@/server/state/pure-helpers";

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
});
