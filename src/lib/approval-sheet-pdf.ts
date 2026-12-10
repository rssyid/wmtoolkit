import type { jsPDF as JsPDFInstance } from "jspdf";
import {
  buildProjectApprovalSheetData,
  type ApprovalSheetMeta,
  type ProjectApprovalSheetData,
} from "@/lib/approval-sheet-data";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import type { AFCEDocument, Project } from "@/types";

const PAGE_WIDTH_MM = 210;
const PAGE_HEIGHT_MM = 297;
const MARGIN_X = 18;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 20;
const CONTENT_WIDTH = PAGE_WIDTH_MM - MARGIN_X * 2; // 174mm

const COLOR_DARK_TEXT: [number, number, number] = [17, 24, 39]; // #111827
const COLOR_MUTED_TEXT: [number, number, number] = [55, 65, 81]; // #374151
const COLOR_FOOTER_TEXT: [number, number, number] = [107, 114, 128]; // #6B7280
const COLOR_BORDER: [number, number, number] = [156, 163, 175]; // #9CA3AF
const COLOR_BORDER_DARK: [number, number, number] = [55, 65, 81]; // #374151
const COLOR_HEADER_FILL: [number, number, number] = [243, 244, 246]; // #F3F4F6
const COLOR_LABEL_FILL: [number, number, number] = [249, 250, 251]; // #F9FAFB

function getLastFinalY(doc: JsPDFInstance, fallbackY: number): number {
  const withTable = doc as JsPDFInstance & {
    lastAutoTable?: { finalY?: number };
  };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

function drawSectionHeading(
  doc: JsPDFInstance,
  title: string,
  y: number
): number {
  const maxBodyBottom = PAGE_HEIGHT_MM - MARGIN_BOTTOM - 16;
  let nextY = y;
  if (nextY > maxBodyBottom) {
    doc.addPage();
    nextY = MARGIN_TOP;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR_DARK_TEXT);
  doc.text(title, MARGIN_X, nextY);
  return nextY + 2.5;
}

/**
 * Merender PDF Lembar Persetujuan Proyek berformat A4 Portrait formal korporat dan mengembalikan byte PDF.
 */
export async function generateApprovalSheetPdfBytes(
  data: ProjectApprovalSheetData
): Promise<Uint8Array> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  let cursorY = MARGIN_TOP;

  // Kop Surat Teks Formal
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(...COLOR_DARK_TEXT);
  const companyLines = doc.splitTextToSize(
    data.companyTitle.toUpperCase(),
    CONTENT_WIDTH
  ) as string[];
  for (const line of companyLines) {
    doc.text(line, PAGE_WIDTH_MM / 2, cursorY, { align: "center" });
    cursorY += 5;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_MUTED_TEXT);
  const subtitleLines = doc.splitTextToSize(
    data.regionLocationSubtitle,
    CONTENT_WIDTH
  ) as string[];
  for (const line of subtitleLines) {
    doc.text(line, PAGE_WIDTH_MM / 2, cursorY, { align: "center" });
    cursorY += 3.8;
  }

  // Garis Pemisah Ganda Kop Surat
  cursorY += 0.8;
  doc.setDrawColor(...COLOR_DARK_TEXT);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_X, cursorY, PAGE_WIDTH_MM - MARGIN_X, cursorY);
  cursorY += 1.1;
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, cursorY, PAGE_WIDTH_MM - MARGIN_X, cursorY);
  cursorY += 6.5;

  // Judul Dokumen
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(...COLOR_DARK_TEXT);
  doc.text(data.documentTitle, PAGE_WIDTH_MM / 2, cursorY, { align: "center" });
  cursorY += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_MUTED_TEXT);
  doc.text(data.documentSubtitle, PAGE_WIDTH_MM / 2, cursorY, {
    align: "center",
  });
  cursorY += 6.5;

  // Bagian I: Identitas dan Lingkup Proyek
  cursorY = drawSectionHeading(doc, "I. IDENTITAS DAN LINGKUP PROYEK", cursorY);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_BOTTOM },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.2,
      textColor: COLOR_DARK_TEXT,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      valign: "top",
    },
    columnStyles: {
      0: { cellWidth: 31, fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
      1: { cellWidth: 56 },
      2: { cellWidth: 31, fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
      3: { cellWidth: 56 },
    },
    body: [
      ...data.identityPairs.map(([left, right]) => [
        left.label,
        left.value,
        right.label,
        right.value,
      ]),
      [
        {
          content: "Uraian Teknis",
          styles: { fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
        },
        {
          content: data.technicalDescription,
          colSpan: 3,
        },
      ],
    ],
  });

  cursorY = getLastFinalY(doc, cursorY) + 5.5;

  // Bagian II: Ringkasan Anggaran (AFCE) dan Jadwal Rencana
  cursorY = drawSectionHeading(
    doc,
    "II. RINGKASAN ANGGARAN (AFCE) DAN JADWAL RENCANA",
    cursorY
  );

  autoTable(doc, {
    startY: cursorY,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_BOTTOM },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.2,
      textColor: COLOR_DARK_TEXT,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      valign: "top",
    },
    columnStyles: {
      0: { cellWidth: 31, fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
      1: { cellWidth: 56 },
      2: { cellWidth: 31, fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
      3: { cellWidth: 56 },
    },
    body: [
      ...data.budgetSchedulePairs.map(([left, right]) => [
        left.label,
        left.value,
        right.label,
        right.value,
      ]),
      [
        {
          content: "Terbilang",
          styles: { fillColor: COLOR_LABEL_FILL, fontStyle: "bold" },
        },
        {
          content: data.budgetAmountWords,
          colSpan: 3,
          styles: { fontStyle: "bolditalic" },
        },
      ],
    ],
  });

  cursorY = getLastFinalY(doc, cursorY) + 5.5;

  let sectionIndex = 3;
  const romanSection = (idx: number): string => {
    switch (idx) {
      case 3:
        return "III";
      case 4:
        return "IV";
      case 5:
        return "V";
      default:
        return String(idx);
    }
  };

  // Bagian III (Adaptif): Rincian Item Pekerjaan (WBS)
  if (data.workItems.length > 0) {
    cursorY = drawSectionHeading(
      doc,
      `${romanSection(sectionIndex)}. RINCIAN ITEM PEKERJAAN (WBS)`,
      cursorY
    );
    sectionIndex += 1;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_BOTTOM },
      theme: "grid",
      showHead: "everyPage",
      styles: {
        font: "helvetica",
        fontSize: 8,
        textColor: COLOR_DARK_TEXT,
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
        cellPadding: { top: 1.8, right: 2.2, bottom: 1.8, left: 2.2 },
        valign: "middle",
      },
      headStyles: {
        fillColor: COLOR_HEADER_FILL,
        textColor: COLOR_DARK_TEXT,
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 74, halign: "left" },
        2: { cellWidth: 22, halign: "center" },
        3: { cellWidth: 48, halign: "center" },
        4: { cellWidth: 20, halign: "right" },
      },
      head: [["No", "Item Pekerjaan", "Jenis", "Jadwal Rencana", "Bobot"]],
      body: [
        ...data.workItems.map((row) => [
          row.no,
          row.name,
          row.typeLabel,
          row.periodLabel,
          row.weightLabel,
        ]),
        [
          {
            content: "Total Bobot Item Pekerjaan",
            colSpan: 4,
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: COLOR_LABEL_FILL,
            },
          },
          {
            content: data.workItemsTotalWeightLabel,
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: COLOR_LABEL_FILL,
            },
          },
        ],
      ],
    });

    cursorY = getLastFinalY(doc, cursorY) + 5.5;
  }

  // Bagian IV (Adaptif): Rincian BOQ / RAB
  if (data.boqItems.length > 0) {
    cursorY = drawSectionHeading(
      doc,
      `${romanSection(sectionIndex)}. RINCIAN ANGGARAN BIAYA (BOQ / RAB)`,
      cursorY
    );
    sectionIndex += 1;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_BOTTOM },
      theme: "grid",
      showHead: "everyPage",
      styles: {
        font: "helvetica",
        fontSize: 7.8,
        textColor: COLOR_DARK_TEXT,
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
        cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
        valign: "middle",
      },
      headStyles: {
        fillColor: COLOR_HEADER_FILL,
        textColor: COLOR_DARK_TEXT,
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 24, halign: "left" },
        2: { cellWidth: 55, halign: "left" },
        3: { cellWidth: 24, halign: "right" },
        4: { cellWidth: 30, halign: "right" },
        5: { cellWidth: 32, halign: "right" },
      },
      head: [["No", "Kode", "Uraian Pekerjaan / Material", "Volume", "Harga Satuan", "Jumlah Harga"]],
      body: [
        ...data.boqItems.map((row) => [
          row.no,
          row.itemCode,
          row.name,
          row.volumeUnit,
          row.unitPriceLabel,
          row.totalPriceLabel,
        ]),
        [
          {
            content: "Total Rencana Anggaran Biaya (BOQ / RAB)",
            colSpan: 5,
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: COLOR_LABEL_FILL,
            },
          },
          {
            content: data.boqTotalLabel,
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: COLOR_LABEL_FILL,
            },
          },
        ],
      ],
    });

    cursorY = getLastFinalY(doc, cursorY) + 5.5;
  }

  // Bagian Pengesahan: pastikan seluruh blok tanda tangan utuh dalam 1 halaman
  const remainingHeight = PAGE_HEIGHT_MM - MARGIN_BOTTOM - cursorY;
  if (remainingHeight < 74) {
    doc.addPage();
    cursorY = MARGIN_TOP;
  }

  cursorY = drawSectionHeading(
    doc,
    `${romanSection(sectionIndex)}. LEMBAR PENGESAHAN DAN PERSETUJUAN`,
    cursorY
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR_MUTED_TEXT);
  const statementLines = doc.splitTextToSize(
    data.approvalStatement,
    CONTENT_WIDTH
  ) as string[];
  for (const line of statementLines) {
    doc.text(line, MARGIN_X, cursorY);
    cursorY += 3.8;
  }
  cursorY += 1.5;

  const colWidth = CONTENT_WIDTH / 4; // 43.5mm
  autoTable(doc, {
    startY: cursorY,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_BOTTOM },
    theme: "grid",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: COLOR_DARK_TEXT,
      lineColor: COLOR_BORDER_DARK,
      lineWidth: 0.25,
      halign: "center",
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: colWidth },
      1: { cellWidth: colWidth },
      2: { cellWidth: colWidth },
      3: { cellWidth: colWidth },
    },
    body: [
      data.signatureColumns.map((col) => ({
        content: col.roleHeader,
        styles: {
          fillColor: COLOR_HEADER_FILL,
          fontStyle: "bold" as const,
          cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
        },
      })),
      data.signatureColumns.map(() => ({
        content: "",
        styles: {
          minCellHeight: 22,
          cellPadding: 1,
        },
      })),
      data.signatureColumns.map((col) => ({
        content: `${col.namePlaceholder}\n${col.title}\n${col.datePlaceholder}`,
        styles: {
          fontSize: 7.8,
          cellPadding: { top: 2.2, right: 1.5, bottom: 2.4, left: 1.5 },
        },
      })),
    ],
  });

  // Footer Halaman di Seluruh Halaman
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    const footerLineY = PAGE_HEIGHT_MM - 13;
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, footerLineY, PAGE_WIDTH_MM - MARGIN_X, footerLineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_FOOTER_TEXT);
    doc.text(data.footerLeft, MARGIN_X, footerLineY + 4, {
      maxWidth: CONTENT_WIDTH - 36,
    });
    doc.text(
      `Halaman ${page} dari ${totalPages}`,
      PAGE_WIDTH_MM - MARGIN_X,
      footerLineY + 4,
      { align: "right" }
    );
  }

  return new Uint8Array(doc.output("arraybuffer"));
}

/**
 * Membuat dan mengunduh file PDF Lembar Persetujuan Proyek.
 */
export async function exportProjectApprovalSheetPdf(
  project: Project,
  afce?: AFCEDocument,
  meta?: ApprovalSheetMeta
): Promise<string> {
  const data = buildProjectApprovalSheetData(project, afce, meta);
  const bytes = await generateApprovalSheetPdfBytes(data);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: "application/pdf" });
  const fileName = `${data.fileBaseName}.pdf`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}
