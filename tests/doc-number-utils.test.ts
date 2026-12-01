import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateNextDocNumber } from "@/lib/doc-number-utils";

describe("doc-number-utils: generateNextDocNumber", () => {
  it("memulai dari 0001 saat daftar nomor kosong", () => {
    assert.equal(generateNextDocNumber("PR", [], 4, 2026), "PR-2026-0001");
    assert.equal(generateNextDocNumber("PHO", [null, undefined], 4, 2026), "PHO-2026-0001");
  });

  it("mengambil angka maksimum + 1 agar aman meski ada data lama dihapus", () => {
    const existing = ["PO-2026-0001", "PO-2026-0004", "PO-2026-0002"];
    assert.equal(generateNextDocNumber("PO", existing, 4, 2026), "PO-2026-0005");
  });

  it("mengabaikan nomor dari tahun atau prefiks lain", () => {
    const existing = ["PO-2025-0099", "USPK-2026-0010", "PO-2026-0002"];
    assert.equal(generateNextDocNumber("PO", existing, 4, 2026), "PO-2026-0003");
  });

  it("mendukung prefiks dengan tanda hubung dan panjang padding kustom", () => {
    const existing = ["AFCE-2026-009", "AFCE-2026-012"];
    assert.equal(generateNextDocNumber("AFCE", existing, 3, 2026), "AFCE-2026-013");
  });
});
