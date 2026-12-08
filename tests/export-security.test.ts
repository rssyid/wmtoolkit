import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { escapeXml } from "@/lib/xlsx-writer";
import { escapeCsvCell } from "@/lib/report-export-utils";

describe("export-security", () => {
  it("menghapus karakter kontrol ilegal XML 1.0 sambil mempertahankan karakter whitespace sah dan entity escape", () => {
    const dirty = "Nilai\u0000 & <Test>\u0008 \"Kutipan\"\u000B 'Satu'\u000C\u001F\u007F\nBaris\tTab";
    const escaped = escapeXml(dirty);
    assert.equal(
      escaped,
      "Nilai &amp; &lt;Test&gt; &quot;Kutipan&quot; &apos;Satu&apos;\nBaris\tTab"
    );
  });

  it("menetralkan payload CSV formula injection tanpa merusak angka murni dan teks biasa", () => {
    assert.equal(escapeCsvCell("=SUM(A1:A2)"), "\"'=SUM(A1:A2)\"");
    assert.equal(escapeCsvCell("+cmd|' /C calc'!A0"), "\"'+cmd|' /C calc'!A0\"");
    assert.equal(escapeCsvCell("-2+3"), "\"'-2+3\"");
    assert.equal(escapeCsvCell("@SUM(1+1)"), "\"'@SUM(1+1)\"");
    assert.equal(escapeCsvCell("\t=1+1"), "\"'\t=1+1\"");
    assert.equal(escapeCsvCell("\r=1+1"), "\"'\r=1+1\"");
    assert.equal(escapeCsvCell(-5000), "-5000");
    assert.equal(escapeCsvCell("Normalisasi Parit, Blok A1"), "\"Normalisasi Parit, Blok A1\"");
    assert.equal(escapeCsvCell("Normalisasi Parit"), "Normalisasi Parit");
  });
});
