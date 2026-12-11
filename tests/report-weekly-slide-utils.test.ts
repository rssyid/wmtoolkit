import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  buildWeeklySlideDeckPlan,
  estimateAttentionRowHeight,
  estimateDetailRowHeight,
} from "@/lib/report-weekly-slide-utils";
import { computeMinCategoryGroupHeight } from "@/lib/report-weekly-slide-capture";
import type {
  WeeklyOutlookGroup,
  WeeklyOutlookReport,
  WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";
import type { Project } from "@/types";

function makeDummyProject(id: string, code: string, name: string): Project {
  return {
    id,
    code,
    name,
    description: "Pekerjaan water management",
    picName: "Budi",
    afceNumber: "AFCE-001",
    afceValue: 100_000_000,
    afceStatus: "Approved",
    approvalStatus: "Disetujui Direksi",
    locationId: "loc-1",
    locationName: "Kebun PTW 1",
    companyName: "PT. PTW",
    projectCategoryName: "KESATUAN BANJIR",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 50,
    baselineStartDate: "2026-01-10",
    baselineEndDate: "2026-11-25",
    targetEndDate: "2026-11-25",
    durationDays: 319,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-11-25",
    workItems: [],
    revisions: [],
    surveyAndBoq: [],
  };
}

function makeRow(
  rowNumber: number,
  overrides: Partial<WeeklyOutlookRow> = {}
): WeeklyOutlookRow {
  const id = overrides.projectId ?? `prj-${rowNumber}`;
  const code = overrides.projectCode ?? `WMP/26/01-${String(rowNumber).padStart(2, "0")}`;
  const name = overrides.projectName ?? `Proyek Water Management ${rowNumber}`;
  return {
    rowNumber,
    projectId: id,
    projectCode: code,
    projectName: name,
    companyName: "PT. PTW",
    locationName: "Kebun PTW 1",
    categoryName: "KESATUAN BANJIR",
    uom: "m",
    autoUom: "m",
    workVolume: 1200,
    autoWorkVolume: 1200,
    volumeSource: "project",
    arStatus: "done",
    poStatus: "done",
    spkStatus: "done",
    targetEndDate: "2026-11-25",
    targetCompletionLabel: "Nov-26",
    executionStatus: "WIP",
    lastWeekProgress: 40,
    thisWeekProgress: 55,
    outlook: "On Target",
    autoOutlook: "On Target",
    isOutlookManual: false,
    shortRemarks: "Pelaksanaan galian berjalan sesuai jadwal mingguan.",
    autoRemarks: "Pelaksanaan galian berjalan sesuai jadwal mingguan.",
    needsAttentionManual: false,
    isAttention: false,
    issueText: "",
    isIssueMissing: false,
    correctiveActionRaw: "",
    correctiveActionItems: [],
    rawProject: makeDummyProject(id, code, name),
    ...overrides,
  };
}

function makeReport(
  groups: WeeklyOutlookGroup[],
  attentionRows: WeeklyOutlookRow[] = [],
  overrides: Partial<WeeklyOutlookReport> = {}
): WeeklyOutlookReport {
  const allRows = groups.flatMap((g) => g.rows);
  const totalProjects = allRows.length;
  const selesaiCount = allRows.filter((r) => r.outlook === "Selesai").length;
  const onTargetCount = allRows.filter((r) => r.outlook === "On Target").length;
  const carryForwardCount = allRows.filter(
    (r) => r.outlook === "Potensi Carry Forward"
  ).length;
  const pct = (n: number) =>
    totalProjects > 0 ? Math.round((n / totalProjects) * 100) : 0;

  return {
    reportTitle: "Laporan outlook proyek WM PT. PTW 2026",
    scopeCompanyLabel: "PT. PTW",
    targetYearLabel: "2026",
    cutOffDate: "2026-11-25",
    lastWeekDate: "2026-11-18",
    lastUpdateLabel: "25 Nov 2026",
    summary: {
      totalProjects,
      selesaiCount,
      onTargetCount,
      carryForwardCount,
      selesaiPercent: pct(selesaiCount),
      onTargetPercent: pct(onTargetCount),
      carryForwardPercent: pct(carryForwardCount),
      avgThisWeekProgress:
        totalProjects > 0
          ? Math.round(
              (allRows.reduce((s, r) => s + r.thisWeekProgress, 0) /
                totalProjects) *
                10
            ) / 10
          : 0,
    },
    categorySummaries: [],
    groups,
    filteredGroups: groups,
    totalFilteredRows: totalProjects,
    attentionRows,
    ...overrides,
  };
}

describe("report-weekly-slide-utils", () => {
  it("mengekspor dimensi kanvas standar 16:9 (1920x1080)", () => {
    assert.equal(SLIDE_WIDTH, 1920);
    assert.equal(SLIDE_HEIGHT, 1080);
  });

  it("mengembalikan 1 slide executive-one-pager valid saat totalProjects === 0", () => {
    const emptyReport = makeReport([], []);
    const slides = buildWeeklySlideDeckPlan(emptyReport);

    assert.equal(slides.length, 1);
    assert.equal(slides[0].index, 1);
    assert.equal(slides[0].total, 1);
    assert.equal(slides[0].kind, "executive-one-pager");
    assert.equal(slides[0].includeSummary, true);
    assert.deepEqual(slides[0].detailGroups, []);
    assert.equal(slides[0].includeAttention, false);
    assert.deepEqual(slides[0].attentionRows, []);
  });

  it("mengembalikan 1 slide executive-one-pager saat <= 6 baris detail dan <= 2 baris perhatian", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      makeRow(i + 1, {
        categoryName: i < 3 ? "KESATUAN BANJIR" : "POMPANISASI",
        isAttention: i === 4,
        outlook: i === 4 ? "Potensi Carry Forward" : "On Target",
        issueText: i === 4 ? "Keterlambatan pengiriman komponen pompa." : "",
        correctiveActionItems:
          i === 4 ? ["Eskalasi pengiriman ke vendor utama"] : [],
      })
    );
    const groups: WeeklyOutlookGroup[] = [
      { categoryName: "KESATUAN BANJIR", projectCount: 3, rows: rows.slice(0, 3) },
      { categoryName: "POMPANISASI", projectCount: 2, rows: rows.slice(3, 5) },
    ];
    const report = makeReport(groups, [rows[4]]);
    const slides = buildWeeklySlideDeckPlan(report);

    assert.equal(slides.length, 1);
    assert.equal(slides[0].kind, "executive-one-pager");
    assert.equal(slides[0].includeSummary, true);
    assert.equal(slides[0].detailGroups.length, 2);
    assert.equal(slides[0].includeAttention, true);
    assert.equal(slides[0].attentionRows.length, 1);
    assert.equal(slides[0].index, 1);
    assert.equal(slides[0].total, 1);
  });

  it("tetap muat 1 slide executive-one-pager tepat pada batas 6 detail dan 2 perhatian", () => {
    const rows = Array.from({ length: 6 }, (_, i) =>
      makeRow(i + 1, {
        isAttention: i >= 4,
        outlook: i >= 4 ? "Potensi Carry Forward" : "Selesai",
        issueText: i >= 4 ? "Kendala mobilisasi alat berat." : "",
        correctiveActionItems: i >= 4 ? ["Koordinasi unit alat berat"] : [],
      })
    );
    const report = makeReport(
      [{ categoryName: "KESATUAN BANJIR", projectCount: 6, rows }],
      rows.slice(4)
    );
    const slides = buildWeeklySlideDeckPlan(report);

    assert.equal(slides.length, 1);
    assert.equal(slides[0].kind, "executive-one-pager");
    assert.equal(slides[0].includeAttention, true);
    assert.equal(slides[0].attentionRows.length, 2);
  });

  it("memecah 8 proyek menjadi multi-slide summary-and-detail, detail-continuation, dan attention", () => {
    const rows = Array.from({ length: 8 }, (_, i) =>
      makeRow(i + 1, {
        categoryName: i < 4 ? "KESATUAN BANJIR" : "NORMALISASI SUNGAI",
        isAttention: i >= 6,
        outlook: i >= 6 ? "Potensi Carry Forward" : "On Target",
        issueText: i >= 6 ? "Curah hujan tinggi menghambat akses lokasi." : "",
        correctiveActionItems:
          i >= 6 ? ["Penjadwalan ulang shift kerja lapangan"] : [],
      })
    );
    const groups: WeeklyOutlookGroup[] = [
      { categoryName: "KESATUAN BANJIR", projectCount: 4, rows: rows.slice(0, 4) },
      {
        categoryName: "NORMALISASI SUNGAI",
        projectCount: 4,
        rows: rows.slice(4, 8),
      },
    ];
    const report = makeReport(groups, rows.slice(6), {
      targetYearLabel: "Semua Tahun",
    });
    const slides = buildWeeklySlideDeckPlan(report);

    assert.ok(slides.length >= 3);
    assert.equal(slides[0].kind, "summary-and-detail");
    assert.equal(slides[0].includeSummary, true);
    assert.equal(slides[0].includeAttention, false);

    const contSlides = slides.filter((s) => s.kind === "detail-continuation");
    assert.ok(contSlides.length >= 1);
    for (const s of contSlides) {
      assert.equal(s.includeSummary, false);
      assert.equal(s.includeAttention, false);
    }

    const attSlides = slides.filter((s) => s.kind === "attention");
    assert.equal(attSlides.length, 1);
    assert.equal(attSlides[0].includeAttention, true);
    assert.equal(attSlides[0].attentionRows.length, 2);

    // Pastikan total baris detail di seluruh slide tepat 8 tanpa kehilangan data
    const totalRenderedDetail = slides.reduce(
      (sum, s) =>
        sum + s.detailGroups.reduce((gs, g) => gs + g.rows.length, 0),
      0
    );
    assert.equal(totalRenderedDetail, 8);

    // Verifikasi index dan total berurutan 1..N
    slides.forEach((s, idx) => {
      assert.equal(s.index, idx + 1);
      assert.equal(s.total, slides.length);
      assert.ok(!s.title.includes("\u2014") && !s.title.includes("\u2013"));
      assert.ok(!s.subtitle.includes("\u2014") && !s.subtitle.includes("\u2013"));
    });
  });

  it("memecah kategori besar (>12 baris) dengan mempertahankan categoryName dan projectCount asli", () => {
    const rows = Array.from({ length: 16 }, (_, i) =>
      makeRow(i + 1, { categoryName: "DESILTING" })
    );
    const report = makeReport(
      [{ categoryName: "DESILTING", projectCount: 16, rows }],
      []
    );
    const slides = buildWeeklySlideDeckPlan(report);

    assert.ok(slides.length >= 2);
    assert.equal(slides[0].kind, "summary-and-detail");
    assert.ok(slides.slice(1).every((s) => s.kind === "detail-continuation"));

    const allRowNumbers: number[] = [];
    for (const s of slides) {
      for (const g of s.detailGroups) {
        assert.ok(g.rows.length > 0, "Tidak boleh ada grup kosong");
        assert.equal(g.categoryName, "DESILTING");
        assert.equal(g.projectCount, 16);
        for (const r of g.rows) {
          allRowNumbers.push(r.rowNumber);
        }
      }
    }
    assert.deepEqual(
      allRowNumbers,
      Array.from({ length: 16 }, (_, i) => i + 1)
    );
  });

  it("memisahkan proyek perhatian khusus ke slide attention tersendiri bila jumlah attention > 2", () => {
    const rows = Array.from({ length: 4 }, (_, i) =>
      makeRow(i + 1, {
        isAttention: true,
        outlook: "Potensi Carry Forward",
        issueText: `Kendala teknis pada titik ${i + 1}`,
        correctiveActionItems: [`Tindakan perbaikan ${i + 1}`],
      })
    );
    const report = makeReport(
      [{ categoryName: "PINTU AIR", projectCount: 4, rows }],
      rows
    );
    const slides = buildWeeklySlideDeckPlan(report);

    assert.equal(slides.length, 2);
    assert.equal(slides[0].kind, "summary-and-detail");
    assert.equal(slides[0].includeAttention, false);
    assert.equal(slides[1].kind, "attention");
    assert.equal(slides[1].includeAttention, true);
    assert.equal(slides[1].attentionRows.length, 4);
  });

  it("memecah daftar attention yang sangat banyak menjadi beberapa slide attention", () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      makeRow(i + 1, {
        isAttention: true,
        outlook: "Potensi Carry Forward",
        issueText:
          "Permasalahan pengiriman material impor serta penyesuaian teknis desain struktur beton di lapangan.",
        correctiveActionItems: [
          "Koordinasi percepatan logistik pelabuhan",
          "Revisi gambar kerja bersama konsultan pengawas",
          "Penambahan tenaga kerja lokal di afdeling terkait",
        ],
      })
    );
    const report = makeReport(
      [{ categoryName: "BENDUNG", projectCount: 12, rows }],
      rows
    );
    const slides = buildWeeklySlideDeckPlan(report);
    const attSlides = slides.filter((s) => s.kind === "attention");

    assert.ok(attSlides.length >= 2);
    const totalAtt = attSlides.reduce(
      (sum, s) => sum + s.attentionRows.length,
      0
    );
    assert.equal(totalAtt, 12);
  });

  it("menghitung estimasi tinggi baris dinamis untuk teks multi-baris panjang", () => {
    const shortRow = makeRow(1, { shortRemarks: "Normal" });
    const longRow = makeRow(2, {
      shortRemarks:
        "Keterangan sangat panjang mengenai pekerjaan galian saluran primer dan sekunder yang harus dikerjakan bertahap mengikuti kondisi pasang surut air di area kebun sawit.\nCatatan tambahan baris kedua untuk evaluasi mingguan.",
      issueText:
        "Akses jalan menuju blok terendam banjir musiman sehingga mobilisasi unit alat berat tertunda selama beberapa hari kerja dan membutuhkan pembuatan tanggul darurat di sepanjang jalur akses utama.",
      correctiveActionItems: [
        "Perbaikan badan jalan sementara menggunakan sirtu dan pemadatan mekanis",
        "Relokasi sementara unit ekskavator ke blok prioritas terdampak banjir",
        "Koordinasi jadwal shift lembur operator selama jendela cuaca cerah",
      ],
    });

    assert.ok(estimateDetailRowHeight(longRow) > estimateDetailRowHeight(shortRow));
    assert.ok(
      estimateAttentionRowHeight(longRow) > estimateAttentionRowHeight(shortRow)
    );
  });

  it("menjaga tinggi minimum grup kategori Slide 16:9 minimal catLines * 15 + 28", () => {
    assert.equal(computeMinCategoryGroupHeight(1), 43);
    assert.equal(computeMinCategoryGroupHeight(2), 58);
    assert.equal(computeMinCategoryGroupHeight(3), 73);
    assert.equal(computeMinCategoryGroupHeight(4), 88);
    assert.ok(computeMinCategoryGroupHeight(3) > 40);
  });
});
