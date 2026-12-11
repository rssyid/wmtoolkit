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
    assert.equal(outOfRange?.id, "tier-2-active");
  });

  it("mengurutkan tier berdasarkan minValue ASC serta fallback ke tier tertinggi saat melampaui batas atas dan terendah saat di bawah batas bawah", () => {
    const unsortedTiers: ApprovalMatrixRule[] = [
      {
        id: "tier-high",
        tierName: "Tier 3 Besar",
        minValue: 500_000_001,
        maxValue: 2_000_000_000,
        levels: ["WM", "EM", "RH", "CFO", "COO", null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
      {
        id: "tier-low",
        tierName: "Tier 1 Kecil",
        minValue: 10_000_000,
        maxValue: 100_000_000,
        levels: ["WM", "EM", null, null, null, null, null, null, null],
        active: true,
        updatedAt: "2026-01-01",
      },
      {
        id: "tier-mid-inactive",
        tierName: "Tier 2 Nonaktif",
        minValue: 100_000_001,
        maxValue: 500_000_000,
        levels: ["WM", "EM", "GEM", null, null, null, null, null, null],
        active: false,
        updatedAt: "2026-01-01",
      },
    ];

    assert.equal(findMatchingApprovalTier(5_000_000_000, unsortedTiers)?.id, "tier-high");
    assert.equal(findMatchingApprovalTier(5_000_000, unsortedTiers)?.id, "tier-low");
    assert.equal(findMatchingApprovalTier(50_000_000, unsortedTiers)?.id, "tier-low");
    assert.equal(findMatchingApprovalTier(1_000_000_000, unsortedTiers)?.id, "tier-high");
    // Nilai pada celah atas (di antara tier-low dan tier-high, sementara tier-mid nonaktif)
    // memakai fallback konservatif ke tier aktif tertinggi, bukan tier nonaktif.
    assert.equal(findMatchingApprovalTier(250_000_000, unsortedTiers)?.id, "tier-high");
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
    assert.match(getInitialApprovalStatus(levels, "Pending Approval"), /level 1:/);
    assert.equal(getInitialApprovalStatus(levels, "Draft"), "Penyusunan draf AFCE");
    assert.match(getInitialApprovalStatus(levels, "Approved"), /^Disetujui oleh /);
    assert.equal(getInitialApprovalStatus([], "Pending Approval"), "Menunggu pengajuan persetujuan");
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
      "WM > EM > CFO (3 level wajib)"
    );
  });

  it("mendukung objek batas Decimal ala Prisma agar pemilihan tier server dan klien selalu identik", () => {
    const prismaLikeRules = [
      {
        id: "db-tier-2",
        tierName: "Menengah",
        minValue: { toNumber: () => 100_000_001 },
        maxValue: { toNumber: () => 500_000_000 },
        active: true,
        levels: ["WM", "EM", "RH"],
      },
      {
        id: "db-tier-1",
        tierName: "Kecil",
        minValue: { toNumber: () => 10_000_000 },
        maxValue: { toNumber: () => 100_000_000 },
        active: true,
        levels: ["WM", "EM"],
      },
    ];

    // Nilai di bawah minValue terendah dipetakan ke tier terendah (selaras dengan klien)
    assert.equal(findMatchingApprovalTier(5_000_000, prismaLikeRules)?.id, "db-tier-1");
    assert.equal(findMatchingApprovalTier(250_000_000, prismaLikeRules)?.id, "db-tier-2");
    assert.equal(findMatchingApprovalTier(999_999_999, prismaLikeRules)?.id, "db-tier-2");
  });
});
