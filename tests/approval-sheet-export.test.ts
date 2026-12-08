import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import {
  buildProjectApprovalSheetData,
  sanitizeDocumentText,
  terbilangRupiah,
} from "@/lib/approval-sheet-data";
import { generateApprovalSheetPdfBytes } from "@/lib/approval-sheet-pdf";
import { generateApprovalSheetDocxBytes } from "@/lib/approval-sheet-docx";
import type { AFCEDocument, Project } from "@/types";

function extractZipEntryText(zipBytes: Uint8Array, targetPath: string): string {
  const buf = Buffer.from(zipBytes);
  // Cari End of Central Directory (0x06054b50) dari belakang
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, "EOCD ZIP harus ditemukan");

  const centralDirSize = buf.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (cursor < end) {
    assert.equal(buf.readUInt32LE(cursor), 0x02014b50, "Central header valid");
    const method = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const fileNameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    const fileName = buf
      .subarray(cursor + 46, cursor + 46 + fileNameLen)
      .toString("utf8");

    if (fileName === targetPath) {
      assert.equal(
        buf.readUInt32LE(localHeaderOffset),
        0x04034b50,
        "Local header valid"
      );
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = buf.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) {
        return compressedData.toString("utf8");
      }
      if (method === 8) {
        return inflateRawSync(compressedData).toString("utf8");
      }
      assert.fail(`Metode kompresi ZIP tidak didukung: ${method}`);
    }

    cursor += 46 + fileNameLen + extraLen + commentLen;
  }

  assert.fail(`Entry ${targetPath} tidak ditemukan di dalam arsip DOCX`);
}

function createSampleProject(overrides?: Partial<Project>): Project {
  return {
    id: "prj-001",
    code: "PRJ-2026-001",
    name: "Normalisasi Saluran Drainase Blok A12",
    description:
      "Pengerukan saluran utama sepanjang 1.200 meter dan pemasangan pintu air otomatis.",
    picId: "usr-1",
    picName: "Budi Santoso",
    afceNumber: "AFCE-2026-001",
    afceValue: 250_000_000,
    afceStatus: "Approved",
    sapDocNumber: "SAP-45001928",
    approvalStatus: "Disetujui oleh Regional Head",
    locationId: "loc-1",
    locationName: "Kebun Sei Mangkei",
    locationNames: ["Kebun Sei Mangkei"],
    regionName: "Region Sumatera Utara",
    companyName: "PT Sawit Nusantara Sejahtera",
    blockCode: "A12",
    blockCodes: ["A12", "A13"],
    projectCategoryName: "Water Management & Infrastruktur",
    projectType: "Combined",
    procurementType: "Tender",
    status: "In Progress",
    progress: 35,
    baselineStartDate: "2026-08-01",
    baselineEndDate: "2026-10-30",
    targetEndDate: "2026-10-30",
    durationDays: 90,
    scheduleVarianceDays: 0,
    ewsStatus: "Normal",
    lastUpdated: "2026-09-01",
    workItems: [
      {
        id: "wi-1",
        projectId: "prj-001",
        name: "Galian & Normalisasi Parit",
        type: "Physical",
        weight: 60,
        startDate: "2026-08-01",
        endDate: "2026-09-15",
        procurementType: "Tender",
        progressMode: "Weekly",
        progress: 50,
        status: "In Progress",
        phase: "Physical Execution",
      },
      {
        id: "wi-2",
        projectId: "prj-001",
        name: "Pengadaan Pintu Air Baja",
        type: "Material",
        weight: 40,
        startDate: "2026-08-10",
        endDate: "2026-10-30",
        procurementType: "Purchase",
        progressMode: "Weekly",
        progress: 10,
        status: "In Progress",
        phase: "Supporting Materials",
      },
    ],
    revisions: [],
    surveyAndBoq: [
      {
        id: "boq-1",
        itemCode: "BOQ-01",
        name: "Galian Tanah Mekanis Saluran Primer",
        volume: 1200,
        unit: "m3",
        unitPrice: 125_000,
        totalPrice: 150_000_000,
        weight: 60,
        status: "Approved",
      },
      {
        id: "boq-2",
        itemCode: "BOQ-02",
        name: "Pintu Air Tipe Ulir Baja Galvanis",
        volume: 2,
        unit: "unit",
        unitPrice: 50_000_000,
        totalPrice: 100_000_000,
        weight: 40,
        status: "Approved",
      },
    ],
    ...overrides,
  };
}

function createApprovedAfce(): AFCEDocument {
  return {
    id: "afce-001",
    afceNumber: "AFCE-2026-001",
    projectId: "prj-001",
    projectCode: "PRJ-2026-001",
    projectName: "Normalisasi Saluran Drainase Blok A12",
    value: 250_000_000,
    status: "Approved",
    currentLevel: 4,
    requiredLevels: 4,
    currentApproverRole: "Regional Head",
    submittedAt: "2026-07-20",
    approvedAt: "2026-07-28",
    sapDocNumber: "SAP-45001928",
    history: [],
    approvalMatrixLevels: [
      {
        id: "lvl-1",
        level: 1,
        code: "WM",
        label: "Water Management",
        isRequired: true,
        status: "Approved",
        approverName: "Pejabat WM Rahasia",
        decidedAt: "2026-07-21",
      },
      {
        id: "lvl-2",
        level: 2,
        code: "EM",
        label: "Estate Manager",
        isRequired: true,
        status: "Approved",
        approverName: "Pejabat EM Rahasia",
        decidedAt: "2026-07-23",
      },
      {
        id: "lvl-3",
        level: 3,
        code: "GEM",
        label: "General Estate Manager",
        isRequired: true,
        status: "Approved",
        approverName: "Pejabat GEM Rahasia",
        decidedAt: "2026-07-25",
      },
      {
        id: "lvl-4",
        level: 4,
        code: "RH",
        label: "Regional Head",
        isRequired: true,
        status: "Approved",
        approverName: "Pejabat RH Rahasia",
        decidedAt: "2026-07-28",
      },
    ],
  };
}

describe("approval-sheet-export", () => {
  it("mengonversi nominal Rupiah menjadi ejaan terbilang Bahasa Indonesia dengan benar", () => {
    assert.equal(terbilangRupiah(0), "Nol Rupiah");
    assert.equal(terbilangRupiah(-5000), "Nol Rupiah");
    assert.equal(terbilangRupiah(Number.NaN), "Nol Rupiah");
    assert.equal(terbilangRupiah(11), "Sebelas Rupiah");
    assert.equal(terbilangRupiah(100), "Seratus Rupiah");
    assert.equal(terbilangRupiah(1000), "Seribu Rupiah");
    assert.equal(terbilangRupiah(125_000), "Seratus Dua Puluh Lima Ribu Rupiah");
    assert.equal(
      terbilangRupiah(250_000_000),
      "Dua Ratus Lima Puluh Juta Rupiah"
    );
    assert.equal(
      terbilangRupiah(1_500_000_000),
      "Satu Miliar Lima Ratus Juta Rupiah"
    );
    assert.equal(terbilangRupiah(2_000_000_000_000), "Dua Triliun Rupiah");
  });

  it("membersihkan karakter em-dash, en-dash, dan Unicode non-WinAnsi pada teks dokumen", () => {
    assert.equal(
      sanitizeDocumentText("Tahap I \u2014 Persiapan \u2013 Lapangan"),
      "Tahap I - Persiapan - Lapangan"
    );
    assert.equal(
      sanitizeDocumentText("\u201CKutipan\u201D \u2018tunggal\u2019\u2026 \u2022 Poin \u2264 5 dan \u2265 2\u00A0m"),
      "\"Kutipan\" 'tunggal'... - Poin <= 5 dan >= 2 m"
    );
    assert.equal(sanitizeDocumentText(null), "-");
  });

  it("selalu menghasilkan 4 kolom tanda tangan tetap sampai Regional Head dengan nama dan tanggal kosong", () => {
    const project = createSampleProject();
    const afce = createApprovedAfce();
    const data = buildProjectApprovalSheetData(project, afce, {
      generatedAt: new Date("2026-12-03T09:00:00Z"),
      generatedBy: "Admin Uji",
    });

    assert.equal(data.signatureColumns.length, 4);
    assert.deepEqual(
      data.signatureColumns.map((c) => [c.roleHeader, c.title]),
      [
        ["Diajukan oleh", "Water Management"],
        ["Diperiksa oleh", "Estate Manager"],
        ["Diketahui oleh", "General Estate Manager"],
        ["Disetujui oleh", "Regional Head"],
      ]
    );

    for (const col of data.signatureColumns) {
      assert.equal(col.namePlaceholder, "( .......................... )");
      assert.equal(col.datePlaceholder, "Tgl: .... / .... / 20....");
      assert.ok(!col.namePlaceholder.includes("Rahasia"));
      assert.ok(!col.datePlaceholder.includes("2026-07"));
    }

    assert.equal(data.workItems.length, 2);
    assert.equal(data.boqItems.length, 2);
    assert.equal(data.fileBaseName, "Lembar-Persetujuan-PRJ-2026-001-20261203");
  });

  it("adaptif menyembunyikan tabel WBS/BOQ saat kosong dan aman tanpa dokumen AFCE", () => {
    const minimalProject = createSampleProject({
      afceNumber: "",
      afceValue: 75_000_000,
      afceStatus: "Draft",
      sapDocNumber: "",
      workItems: [],
      surveyAndBoq: [],
    });
    const data = buildProjectApprovalSheetData(minimalProject, undefined, {
      generatedAt: new Date("2026-12-03T09:00:00Z"),
    });

    assert.equal(data.workItems.length, 0);
    assert.equal(data.boqItems.length, 0);
    assert.equal(data.signatureColumns.length, 4);
    assert.equal(data.budgetAmountWords, "Tujuh Puluh Lima Juta Rupiah");
  });

  it("menghasilkan byte PDF valid untuk proyek ringkas maupun multi-halaman", async () => {
    const minimalData = buildProjectApprovalSheetData(
      createSampleProject({ workItems: [], surveyAndBoq: [] }),
      undefined,
      { generatedAt: new Date("2026-12-03T09:00:00Z") }
    );
    const minimalBytes = await generateApprovalSheetPdfBytes(minimalData);
    assert.ok(minimalBytes.byteLength > 1000);
    assert.equal(
      Buffer.from(minimalBytes.subarray(0, 5)).toString("ascii"),
      "%PDF-"
    );

    const manyWorkItems = Array.from({ length: 12 }, (_, idx) => ({
      id: `wi-${idx + 1}`,
      projectId: "prj-001",
      name: `Pekerjaan Sipil Segmen ${idx + 1}`,
      type: "Physical" as const,
      weight: 8,
      startDate: "2026-08-01",
      endDate: "2026-10-30",
      procurementType: "Tender" as const,
      progressMode: "Weekly" as const,
      progress: 20,
      status: "In Progress" as const,
      phase: "Physical Execution" as const,
    }));
    const manyBoqItems = Array.from({ length: 16 }, (_, idx) => ({
      id: `boq-${idx + 1}`,
      itemCode: `BOQ-${String(idx + 1).padStart(2, "0")}`,
      name: `Material Konstruksi Nomor ${idx + 1}`,
      volume: 10,
      unit: "unit",
      unitPrice: 1_500_000,
      totalPrice: 15_000_000,
      weight: 6,
      status: "Approved" as const,
    }));

    const fullData = buildProjectApprovalSheetData(
      createSampleProject({
        workItems: manyWorkItems,
        surveyAndBoq: manyBoqItems,
      }),
      createApprovedAfce(),
      { generatedAt: new Date("2026-12-03T09:00:00Z") }
    );
    const fullBytes = await generateApprovalSheetPdfBytes(fullData);
    assert.ok(fullBytes.byteLength > minimalBytes.byteLength);
    assert.equal(
      Buffer.from(fullBytes.subarray(0, 5)).toString("ascii"),
      "%PDF-"
    );
  });

  it("menghasilkan file DOCX (OOXML ZIP) valid dengan 4 kolom TTD kosong sampai Regional Head", async () => {
    const project = createSampleProject();
    const afce = createApprovedAfce();
    const data = buildProjectApprovalSheetData(project, afce, {
      generatedAt: new Date("2026-12-03T09:00:00Z"),
      generatedBy: "Admin Uji",
    });

    const docxBytes = await generateApprovalSheetDocxBytes(data);
    assert.ok(docxBytes.byteLength > 2000);
    assert.equal(docxBytes[0], 0x50); // 'P'
    assert.equal(docxBytes[1], 0x4b); // 'K'
    assert.equal(docxBytes[2], 0x03);
    assert.equal(docxBytes[3], 0x04);

    const documentXml = extractZipEntryText(docxBytes, "word/document.xml");
    assert.match(documentXml, /LEMBAR PERSETUJUAN PROYEK/);
    assert.match(documentXml, /PRJ-2026-001/);
    assert.match(documentXml, /Dua Ratus Lima Puluh Juta Rupiah/);
    assert.match(documentXml, /Diajukan oleh/);
    assert.match(documentXml, /Water Management/);
    assert.match(documentXml, /Diperiksa oleh/);
    assert.match(documentXml, /Estate Manager/);
    assert.match(documentXml, /Diketahui oleh/);
    assert.match(documentXml, /General Estate Manager/);
    assert.match(documentXml, /Disetujui oleh/);
    assert.match(documentXml, /Regional Head/);
    assert.ok(!documentXml.includes("Pejabat WM Rahasia"));
    assert.ok(!documentXml.includes("Pejabat RH Rahasia"));
  });

  it("mempertahankan line break multi-baris di dalam file DOCX", async () => {
    const project = createSampleProject({
      description: "Baris Pertama Deskripsi\nBaris Kedua Deskripsi",
    });
    const data = buildProjectApprovalSheetData(project, createApprovedAfce(), {
      generatedAt: new Date("2026-12-03T09:00:00Z"),
    });
    const docxBytes = await generateApprovalSheetDocxBytes(data);
    const documentXml = extractZipEntryText(docxBytes, "word/document.xml");
    assert.match(documentXml, /Baris Pertama Deskripsi/);
    assert.match(documentXml, /Baris Kedua Deskripsi/);
    assert.match(documentXml, /<w:br\s*\/>/);
  });
});
