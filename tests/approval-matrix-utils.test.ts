import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  findMatchingApprovalTier,
  formatApprovalChainSummary,
  generateMatrixLevelsFromTier,
  getActiveLevelsFromTier,
  getInitialApprovalStatus,
  isAfceLevelsOutOfSync,
} from "@/lib/approval-matrix-utils";
import type { AFCEDocument, ApprovalMatrixRule } from "@/types";

const TIERS: ApprovalMatrixRule[] = [
  {
    id: "tier-1",
    tierName: "Tier 1 Kecil",
    minValue: 0,
    maxValue: 100_000_000,
    levels: ["WM", "EM", null, null, null, null, null, null, null],
    active: true,
    updatedAt: "2026-01-01",
  },
  {
    id: "tier-2-inactive",
    tierName: "Tier 2 Nonaktif",
    minValue: 100_000_001,
    maxValue: 500_000_000,
    levels: ["WM", "EM", "GEM", null, null, null, null, null, null],
    active: false,
    updatedAt: "2026-01-01",
  },
  {
    id: "tier-2-active",
    tierName: "Tier 2 Menengah",
    minValue: 100_000_001,
    maxValue: 500_000_000,
    levels: ["WM", "EM", "RH", "CFO", null, null, null, null, null],
    active: true,
    updatedAt: "2026-01-01",
  },
];

describe("approval-matrix-utils", () => {
  it("memilih tier aktif yang sesuai rentang nilai dan memfallback saat perlu", () => {
    assert.equal(findMatchingApprovalTier(50_000_000, []) , undefined);

    const matchedActive = findMatchingApprovalTier(250_000_000, TIERS);
    assert.equal(matchedActive?.id, "tier-2-active");

    const inactiveOnly: ApprovalMatrixRule[] = [TIERS[1]];
    assert.equal(findMatchingApprovalTier(250_000_000, inactiveOnly)?.id, "tier-2-inactive");

    const outOfRange = findMatchingApprovalTier(999_999_999, TIERS);
    assert.equal(outOfRange?.id, "tier-1");
  });

  it("mengambil level aktif dan men-fallback ke WM jika kosong", () => {
    assert.deepEqual(getActiveLevelsFromTier(TIERS[2]), ["WM", "EM", "RH", "CFO"]);
    assert.deepEqual(getActiveLevelsFromTier(undefined), ["WM"]);
    assert.deepEqual(
      getActiveLevelsFromTier({ ...TIERS[0], levels: [null, null] }),
      ["WM"]
    );
  });

  it("menghasilkan daftar level approval sesuai status awal AFCE", () => {
    const pendingLevels = generateMatrixLevelsFromTier(TIERS[2], "afce-1", "Pending Approval");
    assert.equal(pendingLevels.length, 4);
    assert.equal(pendingLevels[0].status, "Pending");
    assert.equal(pendingLevels[1].status, "Waiting");
    assert.equal(pendingLevels[3].code, "CFO");

    const approvedLevels = generateMatrixLevelsFromTier(TIERS[0], "afce-2", "Approved");
    assert.deepEqual(
      approvedLevels.map((l) => l.status),
      ["Approved", "Approved"]
    );
  });

  it("membentuk teks status approval awal dengan benar", () => {
    const levels = generateMatrixLevelsFromTier(TIERS[0], "afce-3", "Pending Approval");
    assert.match(getInitialApprovalStatus(levels, "Pending Approval"), /Level 1:/);
    assert.equal(getInitialApprovalStatus(levels, "Draft"), "Penyusunan Draf AFCE");
    assert.match(getInitialApprovalStatus(levels, "Approved"), /^Disetujui oleh /);
    assert.equal(getInitialApprovalStatus([], "Pending Approval"), "Menunggu Pengajuan Persetujuan");
  });

  it("mendeteksi sinkronisasi level AFCE terhadap aturan matriks terbaru", () => {
    const levels = generateMatrixLevelsFromTier(TIERS[2], "afce-sync", "Pending Approval");
    const baseAfce: AFCEDocument = {
      id: "afce-sync",
      afceNumber: "AFCE-001",
      projectId: "prj-1",
      projectCode: "PRJ-001",
      projectName: "Perbaikan Pintu Air",
      value: 250_000_000,
      status: "Pending Approval",
      currentLevel: 1,
      requiredLevels: 4,
      currentApproverRole: "Water Management",
      sapDocNumber: "SAP-100",
      history: [],
      approvalMatrixLevels: levels,
    };

    assert.equal(isAfceLevelsOutOfSync(baseAfce, TIERS), false);
    assert.equal(
      isAfceLevelsOutOfSync(
        { ...baseAfce, approvalMatrixLevels: levels.slice(0, 2) },
        TIERS
      ),
      true
    );
    assert.equal(
      isAfceLevelsOutOfSync(
        {
          ...baseAfce,
          approvalMatrixLevels: [
            { ...levels[0], code: "CFO" },
            ...levels.slice(1),
          ],
        },
        TIERS
      ),
      true
    );
  });

  it("memformat ringkasan rantai approval dengan aman", () => {
    assert.equal(formatApprovalChainSummary([]), "-");
    assert.equal(
      formatApprovalChainSummary(["WM", "EM", "CFO"]),
      "WM > EM > CFO (3 Level Wajib)"
    );
  });
});
