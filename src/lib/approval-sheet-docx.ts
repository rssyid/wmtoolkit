import {
  buildProjectApprovalSheetData,
  type ApprovalSheetMeta,
  type ProjectApprovalSheetData,
} from "@/lib/approval-sheet-data";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import type { AFCEDocument, Project } from "@/types";

const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const MARGIN_X_TWIPS = 1020; // ~18mm
const MARGIN_TOP_TWIPS = 907; // ~16mm
const MARGIN_BOTTOM_TWIPS = 1134; // ~20mm
const CONTENT_WIDTH_TWIPS = A4_WIDTH_TWIPS - MARGIN_X_TWIPS * 2; // 9866 twips

const COLOR_DARK = "111827";
const COLOR_MUTED = "374151";
const COLOR_FOOTER = "6B7280";
const COLOR_BORDER = "9CA3AF";
const COLOR_BORDER_DARK = "374151";
const COLOR_HEADER_FILL = "F3F4F6";
const COLOR_LABEL_FILL = "F9FAFB";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * Merender dokumen Word (.docx) Lembar Persetujuan Proyek A4 Portrait formal korporat dan mengembalikan byte OOXML.
 */
export async function generateApprovalSheetDocxBytes(
  data: ProjectApprovalSheetData
): Promise<Uint8Array> {
  const docx = await import("docx");
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    HeightRule,
    Packer,
    PageNumber,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableLayoutType,
    TableRow,
    TextRun,
    VerticalAlignTable,
    WidthType,
  } = docx;

  const gridBorders = {
    top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  };

  const signatureBorders = {
    top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
    bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
    left: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
    right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
    insideVertical: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER_DARK },
  };

  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };

  const defaultCellMargins = {
    top: 70,
    bottom: 70,
    left: 100,
    right: 100,
  };

  const makeParagraph = (
    text: string,
    opts?: {
      bold?: boolean;
      italics?: boolean;
      sizeHalfPt?: number;
      color?: string;
      alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
      spaceBefore?: number;
      spaceAfter?: number;
      keepNext?: boolean;
    }
  ) => {
    const lines = String(text ?? "").split(/\r?\n/);
    return new Paragraph({
      alignment: opts?.alignment ?? AlignmentType.LEFT,
      keepNext: opts?.keepNext ?? false,
      spacing: {
        before: opts?.spaceBefore ?? 0,
        after: opts?.spaceAfter ?? 0,
        line: 260,
      },
      children: lines.map(
        (line, idx) =>
          new TextRun({
            text: line,
            break: idx > 0 ? 1 : undefined,
            bold: opts?.bold ?? false,
            italics: opts?.italics ?? false,
            size: opts?.sizeHalfPt ?? 17, // 8.5pt
            color: opts?.color ?? COLOR_DARK,
            font: "Calibri",
          })
      ),
    });
  };

  const makeSectionHeading = (title: string, keepNext = true) =>
    new Paragraph({
      keepNext,
      spacing: { before: 180, after: 80 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 19, // 9.5pt
          color: COLOR_DARK,
          font: "Calibri",
        }),
      ],
    });

  const makeCell = (
    content: string | InstanceType<typeof Paragraph>[],
    widthTwips: number,
    opts?: {
      bold?: boolean;
      italics?: boolean;
      sizeHalfPt?: number;
      fill?: string;
      alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
      columnSpan?: number;
    }
  ) => {
    const children = Array.isArray(content)
      ? content
      : [
          makeParagraph(content, {
            bold: opts?.bold,
            italics: opts?.italics,
            sizeHalfPt: opts?.sizeHalfPt ?? 17,
            alignment: opts?.alignment ?? AlignmentType.LEFT,
          }),
        ];

    return new TableCell({
      width: { size: widthTwips, type: WidthType.DXA },
      columnSpan: opts?.columnSpan,
      verticalAlign: VerticalAlignTable.CENTER,
      margins: defaultCellMargins,
      shading: opts?.fill
        ? { type: ShadingType.CLEAR, fill: opts.fill, color: "auto" }
        : undefined,
      children,
    });
  };

  // Lebar 4 kolom pasangan key-value: 1750 + 3183 + 1750 + 3183 = 9866 twips
  const kvWidths = [1750, 3183, 1750, 3183];

  const makeKeyValueTable = (
    pairs: ProjectApprovalSheetData["identityPairs"],
    fullRowLabel: string,
    fullRowValue: string,
    fullRowItalics = false
  ) =>
    new Table({
      width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: kvWidths,
      borders: gridBorders,
      rows: [
        ...pairs.map(
          ([left, right]) =>
            new TableRow({
              cantSplit: true,
              children: [
                makeCell(left.label, kvWidths[0], {
                  bold: true,
                  fill: COLOR_LABEL_FILL,
                }),
                makeCell(left.value, kvWidths[1]),
                makeCell(right.label, kvWidths[2], {
                  bold: true,
                  fill: COLOR_LABEL_FILL,
                }),
                makeCell(right.value, kvWidths[3]),
              ],
            })
        ),
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(fullRowLabel, kvWidths[0], {
              bold: true,
              fill: COLOR_LABEL_FILL,
            }),
            makeCell(fullRowValue, kvWidths[1] + kvWidths[2] + kvWidths[3], {
              columnSpan: 3,
              bold: fullRowItalics,
              italics: fullRowItalics,
            }),
          ],
        }),
      ],
    });

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  // Kop Surat Teks dengan Garis Ganda Bawah
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: [
        new TextRun({
          text: data.companyTitle.toUpperCase(),
          bold: true,
          size: 25, // 12.5pt
          color: COLOR_DARK,
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 140 },
      border: {
        bottom: {
          style: BorderStyle.DOUBLE,
          size: 8,
          space: 6,
          color: COLOR_DARK,
        },
      },
      children: [
        new TextRun({
          text: data.regionLocationSubtitle,
          size: 17, // 8.5pt
          color: COLOR_MUTED,
          font: "Calibri",
        }),
      ],
    })
  );

  // Judul Dokumen
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 40 },
      children: [
        new TextRun({
          text: data.documentTitle,
          bold: true,
          size: 23, // 11.5pt
          color: COLOR_DARK,
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      children: [
        new TextRun({
          text: data.documentSubtitle,
          size: 17,
          color: COLOR_MUTED,
          font: "Calibri",
        }),
      ],
    })
  );

  // Bagian I: Identitas dan Lingkup Proyek
  children.push(
    makeSectionHeading("I. IDENTITAS DAN LINGKUP PROYEK"),
    makeKeyValueTable(
      data.identityPairs,
      "Uraian Teknis",
      data.technicalDescription
    )
  );

  // Bagian II: Ringkasan Anggaran (AFCE) dan Jadwal Rencana
  children.push(
    makeSectionHeading("II. RINGKASAN ANGGARAN (AFCE) DAN JADWAL RENCANA"),
    makeKeyValueTable(
      data.budgetSchedulePairs,
      "Terbilang",
      data.budgetAmountWords,
      true
    )
  );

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

  // Bagian III (Adaptif): WBS
  if (data.workItems.length > 0) {
    const wbsWidths = [600, 4166, 1250, 2700, 1150]; // 9866 twips
    children.push(
      makeSectionHeading(
        `${romanSection(sectionIndex)}. RINCIAN ITEM PEKERJAAN (WBS)`
      ),
      new Table({
        width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: wbsWidths,
        borders: gridBorders,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeCell("No", wbsWidths[0], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
              }),
              makeCell("Item Pekerjaan", wbsWidths[1], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
              }),
              makeCell("Jenis", wbsWidths[2], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
              }),
              makeCell("Jadwal Rencana", wbsWidths[3], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
              }),
              makeCell("Bobot", wbsWidths[4], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
              }),
            ],
          }),
          ...data.workItems.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeCell(String(row.no), wbsWidths[0], {
                    alignment: AlignmentType.CENTER,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.name, wbsWidths[1], { sizeHalfPt: 16 }),
                  makeCell(row.typeLabel, wbsWidths[2], {
                    alignment: AlignmentType.CENTER,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.periodLabel, wbsWidths[3], {
                    alignment: AlignmentType.CENTER,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.weightLabel, wbsWidths[4], {
                    alignment: AlignmentType.RIGHT,
                    sizeHalfPt: 16,
                  }),
                ],
              })
          ),
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(
                "Total Bobot Item Pekerjaan",
                wbsWidths[0] + wbsWidths[1] + wbsWidths[2] + wbsWidths[3],
                {
                  columnSpan: 4,
                  bold: true,
                  fill: COLOR_LABEL_FILL,
                  alignment: AlignmentType.RIGHT,
                  sizeHalfPt: 16,
                }
              ),
              makeCell(data.workItemsTotalWeightLabel, wbsWidths[4], {
                bold: true,
                fill: COLOR_LABEL_FILL,
                alignment: AlignmentType.RIGHT,
                sizeHalfPt: 16,
              }),
            ],
          }),
        ],
      })
    );
    sectionIndex += 1;
  }

  // Bagian IV (Adaptif): BOQ / RAB
  if (data.boqItems.length > 0) {
    const boqWidths = [520, 1346, 3100, 1350, 1750, 1800]; // 9866 twips
    children.push(
      makeSectionHeading(
        `${romanSection(sectionIndex)}. RINCIAN ANGGARAN BIAYA (BOQ / RAB)`
      ),
      new Table({
        width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: boqWidths,
        borders: gridBorders,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeCell("No", boqWidths[0], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
              makeCell("Kode", boqWidths[1], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
              makeCell("Uraian Pekerjaan / Material", boqWidths[2], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
              makeCell("Volume", boqWidths[3], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
              makeCell("Harga Satuan", boqWidths[4], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
              makeCell("Jumlah Harga", boqWidths[5], {
                bold: true,
                fill: COLOR_HEADER_FILL,
                alignment: AlignmentType.CENTER,
                sizeHalfPt: 16,
              }),
            ],
          }),
          ...data.boqItems.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeCell(String(row.no), boqWidths[0], {
                    alignment: AlignmentType.CENTER,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.itemCode, boqWidths[1], { sizeHalfPt: 16 }),
                  makeCell(row.name, boqWidths[2], { sizeHalfPt: 16 }),
                  makeCell(row.volumeUnit, boqWidths[3], {
                    alignment: AlignmentType.RIGHT,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.unitPriceLabel, boqWidths[4], {
                    alignment: AlignmentType.RIGHT,
                    sizeHalfPt: 16,
                  }),
                  makeCell(row.totalPriceLabel, boqWidths[5], {
                    alignment: AlignmentType.RIGHT,
                    sizeHalfPt: 16,
                  }),
                ],
              })
          ),
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(
                "Total Rencana Anggaran Biaya (BOQ / RAB)",
                boqWidths[0] +
                  boqWidths[1] +
                  boqWidths[2] +
                  boqWidths[3] +
                  boqWidths[4],
                {
                  columnSpan: 5,
                  bold: true,
                  fill: COLOR_LABEL_FILL,
                  alignment: AlignmentType.RIGHT,
                  sizeHalfPt: 16,
                }
              ),
              makeCell(data.boqTotalLabel, boqWidths[5], {
                bold: true,
                fill: COLOR_LABEL_FILL,
                alignment: AlignmentType.RIGHT,
                sizeHalfPt: 16,
              }),
            ],
          }),
        ],
      })
    );
    sectionIndex += 1;
  }

  // Bagian Pengesahan: 4 kolom tetap sampai Regional Head (nama dan tanggal kosong)
  const sigWidths = [2466, 2466, 2467, 2467]; // 9866 twips
  children.push(
    makeSectionHeading(
      `${romanSection(sectionIndex)}. LEMBAR PENGESAHAN DAN PERSETUJUAN`,
      true
    ),
    makeParagraph(data.approvalStatement, {
      sizeHalfPt: 17,
      color: COLOR_MUTED,
      spaceAfter: 100,
      keepNext: true,
    }),
    new Table({
      width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: sigWidths,
      borders: signatureBorders,
      rows: [
        new TableRow({
          cantSplit: true,
          children: data.signatureColumns.map((col, idx) =>
            makeCell(col.roleHeader, sigWidths[idx], {
              bold: true,
              fill: COLOR_HEADER_FILL,
              alignment: AlignmentType.CENTER,
              sizeHalfPt: 16,
            })
          ),
        }),
        new TableRow({
          cantSplit: true,
          height: { value: 1200, rule: HeightRule.ATLEAST },
          children: data.signatureColumns.map((_, idx) =>
            makeCell("", sigWidths[idx], {
              alignment: AlignmentType.CENTER,
            })
          ),
        }),
        new TableRow({
          cantSplit: true,
          children: data.signatureColumns.map((col, idx) =>
            makeCell(
              [
                makeParagraph(col.namePlaceholder, {
                  alignment: AlignmentType.CENTER,
                  sizeHalfPt: 16,
                  spaceAfter: 30,
                }),
                makeParagraph(col.title, {
                  alignment: AlignmentType.CENTER,
                  bold: true,
                  sizeHalfPt: 16,
                  spaceAfter: 30,
                }),
                makeParagraph(col.datePlaceholder, {
                  alignment: AlignmentType.CENTER,
                  sizeHalfPt: 15,
                  color: COLOR_MUTED,
                }),
              ],
              sigWidths[idx]
            )
          ),
        }),
      ],
    })
  );

  const footerTable = new Table({
    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [7400, 2466],
    borders: {
      ...noBorders,
      top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 7400, type: WidthType.DXA },
            margins: { top: 60, bottom: 0, left: 0, right: 60 },
            children: [
              makeParagraph(data.footerLeft, {
                sizeHalfPt: 15,
                color: COLOR_FOOTER,
              }),
            ],
          }),
          new TableCell({
            width: { size: 2466, type: WidthType.DXA },
            margins: { top: 60, bottom: 0, left: 60, right: 0 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: "Halaman ",
                    size: 15,
                    color: COLOR_FOOTER,
                    font: "Calibri",
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 15,
                    color: COLOR_FOOTER,
                    font: "Calibri",
                  }),
                  new TextRun({
                    text: " dari ",
                    size: 15,
                    color: COLOR_FOOTER,
                    font: "Calibri",
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 15,
                    color: COLOR_FOOTER,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    creator: "WM-Toolkit",
    title: `${data.documentTitle} - ${data.documentSubtitle}`,
    description: "Lembar Persetujuan Proyek WM-Toolkit",
    sections: [
      {
        properties: {
          page: {
            size: {
              width: A4_WIDTH_TWIPS,
              height: A4_HEIGHT_TWIPS,
            },
            margin: {
              top: MARGIN_TOP_TWIPS,
              right: MARGIN_X_TWIPS,
              bottom: MARGIN_BOTTOM_TWIPS,
              left: MARGIN_X_TWIPS,
              footer: 480,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [footerTable],
          }),
        },
        children,
      },
    ],
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(arrayBuffer);
}

/**
 * Membuat dan mengunduh file Word (.docx) Lembar Persetujuan Proyek.
 */
export async function exportProjectApprovalSheetDocx(
  project: Project,
  afce?: AFCEDocument,
  meta?: ApprovalSheetMeta
): Promise<string> {
  const data = buildProjectApprovalSheetData(project, afce, meta);
  const bytes = await generateApprovalSheetDocxBytes(data);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: DOCX_MIME });
  const fileName = `${data.fileBaseName}.docx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}
