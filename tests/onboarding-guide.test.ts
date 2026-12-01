import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ONBOARDING_STORAGE,
  ONBOARDING_STEPS,
  OnboardingDetectionContext,
  buildResetOnboardingState,
  computeOnboardingSteps,
  normalizeOnboardingState,
} from "@/lib/onboarding-guide";
import { DEFAULT_USER_PROFILE } from "@/types";

function createPopulatedContext(): OnboardingDetectionContext {
  return {
    activeUserId: "user-rasyid",
    userProfile: {
      ...DEFAULT_USER_PROFILE,
      fullName: "Rasyid",
      email: "rasyid@example.com",
      username: "user-rasyid",
      role: "Estate Engineer",
      systemRole: "PIC",
      selectedLocation: "Kebun Sawit Jaya",
    },
    projects: [
      {
        id: "prj-1",
        code: "PRJ-2026-001",
        name: "Pembangunan Jalan Kebun",
        description: "Proyek jalan",
        picId: "user-rasyid",
        status: "In Progress",
        projectType: "Physical Work",
        procurementType: "Tender",
        locationId: "loc-1",
        locationName: "Kebun Sawit Jaya",
        companyName: "PT Sawit",
        regionName: "Kalimantan",
        budget: 100000000,
        spent: 50000000,
        progress: 40,
        baselineStartDate: "2026-01-01",
        baselineEndDate: "2026-03-31",
        targetEndDate: "2026-03-31",
        lastUpdated: "2026-02-01",
        afceStatus: "Approved",
        workItems: [],
        revisions: [],
        pic: "Rasyid",
        category: "Infrastruktur",
      } as unknown as OnboardingDetectionContext["projects"][number],
    ],
    afces: [
      {
        id: "afce-1",
        projectId: "prj-1",
        afceNumber: "AFCE-001",
        status: "Approved",
      } as unknown as OnboardingDetectionContext["afces"][number],
    ],
    prs: [
      {
        id: "pr-1",
        projectId: "prj-1",
        prNumber: "PR-001",
      } as unknown as OnboardingDetectionContext["prs"][number],
    ],
    vendorEvaluations: [
      {
        id: "ve-1",
      } as unknown as OnboardingDetectionContext["vendorEvaluations"][number],
    ],
    pos: [
      {
        id: "po-1",
        projectId: "prj-1",
        poNumber: "PO-001",
      } as unknown as OnboardingDetectionContext["pos"][number],
    ],
    goodsHandovers: [],
    uspks: [
      {
        id: "uspk-1",
        projectId: "prj-1",
      } as unknown as OnboardingDetectionContext["uspks"][number],
    ],
    technicalEvaluations: [],
    spkContracts: [
      {
        id: "spk-1",
        projectId: "prj-1",
      } as unknown as OnboardingDetectionContext["spkContracts"][number],
    ],
    dailyProgress: [
      {
        id: "dp-1",
      } as unknown as OnboardingDetectionContext["dailyProgress"][number],
    ],
    weeklyProgress: [],
    visitedReports: true,
  };
}

describe("onboarding-guide", () => {
  it("mengembalikan default state bersih 0/7 untuk input null atau tidak valid", () => {
    const empty = normalizeOnboardingState(null);
    assert.deepEqual(empty, DEFAULT_ONBOARDING_STORAGE);
    assert.equal(empty.version, 2);
    assert.equal(empty.welcomeDismissed, false);
    assert.equal(empty.dashboardWidgetHidden, false);
    assert.deepEqual(empty.manualCompletedStepIds, []);

    const corrupted = normalizeOnboardingState({
      version: 1,
      welcomeDismissed: 1,
      manualCompletedStepIds: [
        "profile-setup",
        "invalid-step-id",
        "profile-setup",
        123,
        "reports-monitoring",
      ],
      visitedReports: true,
    });

    assert.equal(corrupted.version, 2);
    assert.equal(corrupted.welcomeDismissed, true);
    assert.deepEqual(corrupted.manualCompletedStepIds, [
      "profile-setup",
      "reports-monitoring",
    ]);
  });

  it("tetap menghitung 0/7 meskipun database memiliki proyek, AFCE, PR/PO, USPK/SPK, dan log progres", () => {
    const ctx = createPopulatedContext();
    const freshState = normalizeOnboardingState(null);
    const steps = computeOnboardingSteps(ctx, freshState);

    assert.equal(steps.length, ONBOARDING_STEPS.length);
    assert.equal(
      steps.filter((s) => s.isCompleted).length,
      0
    );
    assert.equal(
      steps.every((s) => s.isAutoCompleted === false),
      true
    );
    assert.equal(
      steps.find((s) => s.id === "afce-approval")?.resolvedHref,
      "/workspace/prj-1/afce"
    );
  });

  it("menandai tahap sesuai pilihan manual dan mengembalikan tepat ke 0/7 saat reset", () => {
    const ctx = createPopulatedContext();
    const partialState = normalizeOnboardingState({
      welcomeDismissed: true,
      manualCompletedStepIds: ["profile-setup", "create-project"],
    });

    const partialSteps = computeOnboardingSteps(ctx, partialState);
    assert.equal(partialSteps.filter((s) => s.isCompleted).length, 2);

    const resetState = buildResetOnboardingState({
      welcomeDismissed: true,
      nowIso: "2026-12-01T11:00:00.000Z",
    });
    const resetSteps = computeOnboardingSteps(ctx, resetState);

    assert.equal(resetSteps.filter((s) => s.isCompleted).length, 0);
    assert.equal(resetState.welcomeDismissed, true);
    assert.equal(resetState.dashboardWidgetHidden, false);
    assert.equal(resetState.visitedReports, false);
    assert.equal(resetState.updatedAt, "2026-12-01T11:00:00.000Z");
  });
});
