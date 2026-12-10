import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeCanvasPdfSlices } from "@/lib/report-pdf-utils";

describe("report-pdf-utils", () => {
  it("memuat kanvas standar ke dalam 1 halaman A4 Landscape secara terpusat", () => {
    const slices = computeCanvasPdfSlices({
      logicalWidth: 1600,
      logicalHeight: 950,
      safeBreakYs: [250, 620, 950],
    });

    assert.equal(slices.length, 1);
    assert.equal(slices[0].startY, 0);
    assert.equal(slices[0].endY, 950);
    assert.ok(slices[0].drawWidthMm <= 281 + 0.01);
    assert.ok(slices[0].drawHeightMm <= 194 + 0.01);
    assert.ok(slices[0].offsetXMm >= 8);
    assert.equal(slices[0].offsetYMm, 8);
  });

  it("tetap menjaga 1 halaman slide apabila tinggi kanvas masih dalam batas toleransi 1.25x", () => {
    // 1600 * (194/281) ~= 1104.6px; 1300px masih <= 1104.6 * 1.25 (~1380.8px)
    const slices = computeCanvasPdfSlices({
      logicalWidth: 1600,
      logicalHeight: 1300,
      safeBreakYs: [260, 750, 1300],
    });

    assert.equal(slices.length, 1);
    assert.equal(slices[0].startY, 0);
    assert.equal(slices[0].endY, 1300);
    assert.ok(slices[0].drawHeightMm <= 194 + 0.01);
  });

  it("memotong kanvas panjang ke multi-halaman tepat pada safeBreakYs tanpa membelah baris", () => {
    const slices = computeCanvasPdfSlices({
      logicalWidth: 1600,
      logicalHeight: 2600,
      safeBreakYs: [240, 620, 980, 1340, 1780, 2200, 2600],
    });

    assert.ok(slices.length >= 2);
    assert.equal(slices[0].startY, 0);
    // Halaman 1 maksimal ~1076px -> titik aman terbesar <= 1076 adalah 980
    assert.equal(slices[0].endY, 980);
    assert.equal(slices[1].startY, 980);
    assert.equal(slices[slices.length - 1].endY, 2600);

    for (let i = 1; i < slices.length; i++) {
      assert.equal(slices[i].startY, slices[i - 1].endY);
    }
  });

  it("tetap memecah bersih tanpa loop tak terbatas jika satu blok melebihi tinggi 1 halaman", () => {
    const slices = computeCanvasPdfSlices({
      logicalWidth: 1600,
      logicalHeight: 2400,
      safeBreakYs: [],
    });

    assert.ok(slices.length >= 2);
    assert.equal(slices[0].startY, 0);
    assert.equal(slices[slices.length - 1].endY, 2400);
  });
});
