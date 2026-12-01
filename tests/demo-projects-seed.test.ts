import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDemoSeedPayload } from "@/server/demo-projects-seed";
import {
  INITIAL_APPROVAL_MATRIX,
  INITIAL_BLOCKS,
  INITIAL_COMPANIES,
  INITIAL_LOCATIONS,
  INITIAL_PROJECT_CATEGORIES,
  INITIAL_REGIONS,
  INITIAL_SUPPLIERS,
  INITIAL_USERS,
} from "@/lib/mock-data/master-data";

describe("demo-projects-seed", () => {
  const fixedNow = new Date(2026, 11, 1, 10, 30, 0); // 1 Des 2026
  const payload = buildDemoSeedPayload(fixedNow);

  it("menghasilkan tepat 8 proyek dengan seluruh nomor dokumen unik", () => {
    assert.equal(payload.projects.length, 8);
    assert.equal(payload.afces.length, 8);

    const uniqueSets: Array<[string, string[]]> = [
      ["projectCode", payload.projects.map((p) => p.projectCode)],
      ["afceNumber", payload.afces.map((a) => a.afceNumber)],
      ["prNumber", payload.prs.map((pr) => pr.prNumber)],
      ["poNumber", payload.pos.map((po) => po.poNumber)],
      ["grNumber", payload.grs.map((gr) => gr.grNumber)],
      ["goodsHandover", payload.goodsHandovers.map((gh) => gh.handoverNumber)],
      ["uspkNumber", payload.uspks.map((u) => u.uspkNumber)],
      ["spkNumber", payload.spks.map((s) => s.spkNumber)],
      ["serviceHandover", payload.serviceHandovers.map((sh) => sh.handoverNumber)],
    ];

    for (const [label, list] of uniqueSets) {
      assert.equal(new Set(list).size, list.length, `Duplikasi ditemukan pada ${label}`);
    }
  });

  it("memiliki distribusi status proyek dan EWS yang tepat untuk skenario demo", () => {
    const statusCounts = new Map<string, number>();
    const ewsCounts = new Map<string, number>();

    for (const p of payload.projects) {
      statusCounts.set(p.status, (statusCounts.get(p.status) ?? 0) + 1);
      ewsCounts.set(p.ewsStatus, (ewsCounts.get(p.ewsStatus) ?? 0) + 1);
    }

    assert.equal(statusCounts.get("COMPLETED"), 2);
    assert.equal(statusCounts.get("IN_PROGRESS"), 5);
    assert.equal(statusCounts.get("PLANNED"), 1);

    assert.equal(ewsCounts.get("Normal"), 5);
    assert.equal(ewsCounts.get("Warning"), 2);
    assert.equal(ewsCounts.get("Critical"), 1);
  });

  it("konsisten dengan logika perhitungan EWS pada cron check-deadlines", () => {
    const todayMidnight = new Date(
      fixedNow.getFullYear(),
      fixedNow.getMonth(),
      fixedNow.getDate()
    );
    const threeDaysLater = new Date(todayMidnight.getTime() + 3 * 24 * 60 * 60 * 1000);

    for (const p of payload.projects) {
      if (p.status === "COMPLETED" || p.status === "CANCELLED") {
        assert.equal(p.ewsStatus, "Normal");
        continue;
      }

      const isOverdue = p.targetEndDate < todayMidnight;
      const isWithinThreeDays =
        !isOverdue && p.targetEndDate >= todayMidnight && p.targetEndDate <= threeDaysLater;

      const expectedEws =
        isOverdue || p.scheduleVarianceDays > 14
          ? "Critical"
          : p.scheduleVarianceDays > 7 || isWithinThreeDays
          ? "Warning"
          : "Normal";

      assert.equal(
        p.ewsStatus,
        expectedEws,
        `EWS tidak sinkron untuk ${p.projectCode}: dapat ${p.ewsStatus}, seharusnya ${expectedEws}`
      );
    }
  });

  it("menjamin bobot WBS = 100%, progres berbobot akurat, dan AFCE cocok dengan total BOQ & matriks", () => {
    for (const p of payload.projects) {
      const pWorkItems = payload.workItems.filter((w) => w.projectId === p.id);
      assert.ok(pWorkItems.length >= 2, `Work items kurang pada ${p.projectCode}`);

      const totalWeight = pWorkItems.reduce((sum, w) => sum + w.weight, 0);
      assert.equal(totalWeight, 100, `Total bobot WBS bukan 100 pada ${p.projectCode}`);

      const expectedProgress = Math.round(
        pWorkItems.reduce((sum, w) => sum + (w.progress * w.weight) / totalWeight, 0)
      );
      assert.equal(
        p.progressPercent,
        expectedProgress,
        `Progress tidak sinkron pada ${p.projectCode}`
      );

      const pBoq = payload.boqItems.filter((b) => b.projectId === p.id);
      const boqTotal = pBoq.reduce((sum, b) => sum + b.totalPrice, 0);
      const afce = payload.afces.find((a) => a.projectId === p.id);
      assert.ok(afce, `AFCE tidak ditemukan pada ${p.projectCode}`);
      assert.equal(afce.amount, boqTotal, `Nilai AFCE tidak sama dengan total BOQ pada ${p.projectCode}`);

      const matchedTier = INITIAL_APPROVAL_MATRIX.find(
        (t) => t.active && afce.amount >= t.minValue && afce.amount <= t.maxValue
      );
      assert.ok(matchedTier);
      const expectedLevels = matchedTier.levels.filter(Boolean).length;
      const actualLevels = payload.afceLevels.filter((lvl) => lvl.afceId === afce.id);
      assert.equal(actualLevels.length, expectedLevels, `Jumlah level matriks tidak cocok pada ${p.projectCode}`);
    }
  });

  it("menyiapkan proyek tahap awal PRJ-YYYY-008 untuk demo pencatatan approval AFCE", () => {
    const p8 = payload.projects.find((p) => p.projectCode === "PRJ-2026-008");
    assert.ok(p8);
    assert.equal(p8.status, "PLANNED");
    assert.equal(p8.progressPercent, 0);

    const afce8 = payload.afces.find((a) => a.projectId === p8.id);
    assert.ok(afce8);
    assert.equal(afce8.status, "PENDING_APPROVAL");
    assert.equal(afce8.currentLevel, 2);

    const levels8 = payload.afceLevels
      .filter((l) => l.afceId === afce8.id)
      .sort((a, b) => a.level - b.level);
    assert.deepEqual(
      levels8.map((l) => l.status),
      ["Approved", "Pending", "Waiting"]
    );

    assert.equal(payload.prs.filter((pr) => pr.projectId === p8.id).length, 0);
    assert.equal(payload.pos.filter((po) => po.projectId === p8.id).length, 0);
    assert.equal(payload.uspks.filter((u) => u.projectId === p8.id).length, 0);
    assert.equal(payload.spks.filter((s) => s.projectId === p8.id).length, 0);
  });

  it("seluruh referensi Master Data, relasi wilayah/kebun/blok, dan 8 PIC unik sesuai data default aktual", () => {
    const userEmails = new Set(INITIAL_USERS.map((u) => u.email));
    const regionByCode = new Map(INITIAL_REGIONS.map((r) => [r.code, r]));
    const companyByCode = new Map(INITIAL_COMPANIES.map((c) => [c.code, c]));
    const locationByCode = new Map(INITIAL_LOCATIONS.map((l) => [l.code, l]));
    const blockByCode = new Map(INITIAL_BLOCKS.map((b) => [b.code, b]));
    const categoryCodes = new Set(INITIAL_PROJECT_CATEGORIES.map((c) => c.code));
    const supplierCodes = new Set(INITIAL_SUPPLIERS.map((s) => s.code));

    assert.equal(new Set(payload.projects.map((p) => p.picEmail)).size, 8);

    for (const p of payload.projects) {
      assert.ok(userEmails.has(p.picEmail), `picEmail tidak terdaftar: ${p.picEmail}`);
      assert.ok(categoryCodes.has(p.categoryCode), `categoryCode tidak valid: ${p.categoryCode}`);

      const region = regionByCode.get(p.regionCode);
      const company = companyByCode.get(p.companyCode);
      const location = locationByCode.get(p.locationCode);
      assert.ok(region, `regionCode tidak valid: ${p.regionCode}`);
      assert.ok(company, `companyCode tidak valid: ${p.companyCode}`);
      assert.ok(location, `locationCode tidak valid: ${p.locationCode}`);
      assert.equal(location.regionId, region.id, `Region tidak cocok pada ${p.projectCode}`);
      assert.equal(location.companyId, company.id, `Company tidak cocok pada ${p.projectCode}`);

      for (const bCode of p.blockCodes) {
        const block = blockByCode.get(bCode);
        assert.ok(block, `blockCode tidak valid: ${bCode}`);
        assert.equal(block.estateId, location.id, `Blok ${bCode} tidak milik ${location.name}`);
      }
    }

    const emailChecks = [
      ...payload.afces.map((a) => a.createdByEmail),
      ...payload.afceRecords.map((r) => r.recordedByEmail),
      ...payload.prs.map((pr) => pr.createdByEmail),
      ...payload.vendorEvaluations.map((ev) => ev.evaluatorEmail),
      ...payload.pos.map((po) => po.createdByEmail),
      ...payload.grs.map((gr) => gr.recordedByEmail),
      ...payload.goodsHandovers.map((gh) => gh.createdByEmail),
      ...payload.uspks.map((u) => u.createdByEmail),
      ...payload.technicalEvaluations.map((te) => te.evaluatorEmail),
      ...payload.spks.map((s) => s.createdByEmail),
      ...payload.serviceHandovers.map((sh) => sh.createdByEmail),
      ...payload.progressLogs.map((l) => l.createdByEmail),
      ...payload.comments.map((c) => c.userEmail),
      ...payload.notifications.map((n) => n.userEmail),
    ];
    for (const email of emailChecks) {
      assert.ok(userEmails.has(email), `Email tidak terdaftar di INITIAL_USERS: ${email}`);
    }

    const supplierChecks = [
      ...payload.vendorEvaluations.map((ev) => ev.supplierCode),
      ...payload.pos.map((po) => po.supplierCode),
      ...payload.goodsHandovers.map((gh) => gh.supplierCode),
      ...payload.uspks.map((u) => u.supplierCode),
      ...payload.spks.map((s) => s.supplierCode),
    ];
    for (const code of supplierChecks) {
      assert.ok(supplierCodes.has(code), `Supplier tidak terdaftar: ${code}`);
    }
  });

  it("bebas em-dash, en-dash, emoji Unicode, dan teks dummy lama", () => {
    const serialized = JSON.stringify(payload);
    assert.equal(/[\u2013\u2014]/.test(serialized), false, "Ditemukan em-dash atau en-dash");
    assert.equal(
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(serialized),
      false,
      "Ditemukan emoji Unicode"
    );

    const legacyTokens = [
      "Budi Santoso",
      "Ahmad Dahlan",
      "Siti Rahmawati",
      "Raden Haryo",
      "Dedi Setiawan",
      "Kebun Sei Silau",
      "Kebun Lubuk Dalam",
      "Kebun Pabatu",
      "Kebun Tanah Putih",
      "Kebun Parindu",
      "Kebun Marihat",
      "Kebun Kampar Makmur",
      "Kebun Ngabang",
      "PTPN4",
      "perkebunan.co.id",
    ];
    for (const token of legacyTokens) {
      assert.equal(
        serialized.includes(token),
        false,
        `Masih ditemukan teks dummy lama: ${token}`
      );
    }
  });
});
