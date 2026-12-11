import type {
  WeeklyOutlookGroup,
  WeeklyOutlookReport,
  WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;

export const SLIDE_PADDING_X = 48;
export const SLIDE_HEADER_HEIGHT = 88;
export const SLIDE_FOOTER_HEIGHT = 48;
export const SLIDE_CONTENT_TOP = 108;
export const SLIDE_CONTENT_BOTTOM = 1016;
export const SLIDE_CONTENT_WIDTH = SLIDE_WIDTH - SLIDE_PADDING_X * 2; // 1824
export const SLIDE_CONTENT_HEIGHT = SLIDE_CONTENT_BOTTOM - SLIDE_CONTENT_TOP; // 908

export type WeeklySlideKind =
  | "executive-one-pager"
  | "summary-and-detail"
  | "detail-continuation"
  | "attention";

export interface WeeklySlideSpec {
  index: number;
  total: number;
  kind: WeeklySlideKind;
  title: string;
  subtitle: string;
  includeSummary: boolean;
  detailGroups: WeeklyOutlookGroup[];
  includeAttention: boolean;
  attentionRows: WeeklyOutlookRow[];
}

interface PendingDetailGroup {
  categoryName: string;
  projectCount: number;
  rows: WeeklyOutlookRow[];
}

const ONE_PAGER_MAX_DETAIL_ROWS = 6;
const ONE_PAGER_MAX_ATTENTION_ROWS = 2;
const SUMMARY_DETAIL_MAX_ROWS = 6;
const CONTINUATION_DETAIL_MAX_ROWS = 12;
const ATTENTION_SLIDE_MAX_ROWS = 7;

const DETAIL_ROW_BASE_HEIGHT = 42;
const DETAIL_LINE_HEIGHT = 17;
const DETAIL_ROW_PAD_Y = 16;

const ATTENTION_ROW_BASE_HEIGHT = 46;
const ATTENTION_LINE_HEIGHT = 17;
const ATTENTION_ROW_PAD_Y = 16;

/**
 * Memperkirakan jumlah baris teks setelah pembungkusan kata (word wrap) tanpa DOM/Canvas.
 */
function estimateWrappedLineCount(text: string, charsPerLine: number): number {
  const clean = (text || "").trim();
  if (!clean) return 1;

  const paragraphs = clean.split(/\r?\n/);
  let totalLines = 0;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      totalLines += 1;
      continue;
    }

    let currentLen = 0;
    let paraLines = 1;

    for (const word of words) {
      if (word.length > charsPerLine) {
        if (currentLen > 0) {
          paraLines += 1;
          currentLen = 0;
        }
        const extra = Math.ceil(word.length / charsPerLine);
        paraLines += Math.max(0, extra - 1);
        currentLen = word.length % charsPerLine || charsPerLine;
        continue;
      }

      const nextLen = currentLen === 0 ? word.length : currentLen + 1 + word.length;
      if (nextLen <= charsPerLine) {
        currentLen = nextLen;
      } else {
        paraLines += 1;
        currentLen = word.length;
      }
    }

    totalLines += paraLines;
  }

  return Math.max(1, totalLines);
}

/**
 * Memperkirakan tinggi visual baris tabel detail (px logis 1920x1080).
 */
export function estimateDetailRowHeight(row: WeeklyOutlookRow): number {
  const projLines = estimateWrappedLineCount(row.projectName, 34);
  const remLines = estimateWrappedLineCount(row.shortRemarks || "-", 54);
  const maxLines = Math.max(projLines, remLines, 1);
  return Math.max(
    DETAIL_ROW_BASE_HEIGHT,
    maxLines * DETAIL_LINE_HEIGHT + DETAIL_ROW_PAD_Y
  );
}

/**
 * Memperkirakan tinggi visual baris tabel perhatian khusus (px logis 1920x1080).
 */
export function estimateAttentionRowHeight(row: WeeklyOutlookRow): number {
  const projLines = estimateWrappedLineCount(
    `${row.projectName} (${row.projectCode})`,
    36
  );
  const issueLines = estimateWrappedLineCount(row.issueText || "-", 66);
  const caLines =
    row.correctiveActionItems.length > 0
      ? row.correctiveActionItems.reduce(
          (sum, item) => sum + estimateWrappedLineCount(`- ${item}`, 74),
          0
        )
      : 1;
  const maxLines = Math.max(projLines, issueLines, caLines, 1);
  return Math.max(
    ATTENTION_ROW_BASE_HEIGHT,
    maxLines * ATTENTION_LINE_HEIGHT + ATTENTION_ROW_PAD_Y
  );
}

function formatDetailGroupsSubtitle(
  groups: WeeklyOutlookGroup[],
  totalRowsAll: number
): string {
  const slideRows = groups.reduce((s, g) => s + g.rows.length, 0);
  if (groups.length === 0) {
    return "Tidak ada baris detail proyek yang sesuai filter";
  }
  const catNames = groups.map((g) => g.categoryName);
  const catSummary =
    catNames.length === 1
      ? catNames[0]
      : catNames.length <= 2
      ? catNames.join(", ")
      : `${catNames[0]} s.d. ${catNames[catNames.length - 1]} (${catNames.length} kategori)`;

  return `${catSummary} | ${slideRows} dari ${totalRowsAll} proyek`;
}

/**
 * Mengambil kelompok/baris detail dari antrean untuk dimuat pada satu slide
 * tanpa memotong header kategori sendirian atau membuat orphan 1 baris yang canggung.
 */
function allocateDetailGroupsForSlide(
  queue: PendingDetailGroup[],
  maxRows: number,
  maxHeight: number
): WeeklyOutlookGroup[] {
  const allocated: WeeklyOutlookGroup[] = [];
  let usedRows = 0;
  let usedHeight = 0;

  while (queue.length > 0) {
    const front = queue[0];
    if (front.rows.length === 0) {
      queue.shift();
      continue;
    }

    const remainingRows = maxRows - usedRows;
    const remainingHeight = maxHeight - usedHeight;
    if (remainingRows <= 0 || remainingHeight < DETAIL_ROW_BASE_HEIGHT) {
      if (allocated.length === 0) {
        // Pastikan selalu maju minimal 1 baris pada slide kosong
        const firstRow = front.rows[0];
        allocated.push({
          categoryName: front.categoryName,
          projectCount: front.projectCount,
          rows: [firstRow],
        });
        const rest = front.rows.slice(1);
        if (rest.length > 0) {
          queue[0] = { ...front, rows: rest };
        } else {
          queue.shift();
        }
      }
      break;
    }

    let fitCount = 0;
    let fitHeight = 0;
    for (let i = 0; i < front.rows.length; i++) {
      if (fitCount + 1 > remainingRows) break;
      const rh = estimateDetailRowHeight(front.rows[i]);
      if (fitHeight + rh > remainingHeight) break;
      fitCount += 1;
      fitHeight += rh;
    }

    if (fitCount === 0) {
      if (allocated.length === 0) {
        // Baris pertama lebih tinggi dari sisa tinggi; tetap ambil 1 baris agar tidak loop
        fitCount = 1;
        fitHeight = estimateDetailRowHeight(front.rows[0]);
      } else {
        break;
      }
    }

    // Hindari memecah kategori kecil (<= 3 baris) jika sudah ada kategori lain di slide ini
    if (
      fitCount < front.rows.length &&
      allocated.length > 0 &&
      front.rows.length <= 3
    ) {
      break;
    }

    // Hindari menyisakan hanya 1 baris pembuka untuk kategori baru yang memiliki >= 2 baris
    if (
      fitCount === 1 &&
      front.rows.length >= 2 &&
      allocated.length > 0
    ) {
      break;
    }

    const taken = front.rows.slice(0, fitCount);
    const leftover = front.rows.slice(fitCount);

    allocated.push({
      categoryName: front.categoryName,
      projectCount: front.projectCount,
      rows: taken,
    });

    usedRows += taken.length;
    usedHeight += fitHeight;

    if (leftover.length > 0) {
      queue[0] = { ...front, rows: leftover };
      break;
    } else {
      queue.shift();
    }
  }

  return allocated;
}

/**
 * Memecah daftar proyek perhatian khusus ke dalam beberapa chunk slide bila sangat banyak.
 */
function chunkAttentionRows(rows: WeeklyOutlookRow[]): WeeklyOutlookRow[][] {
  if (rows.length === 0) return [];

  const chunks: WeeklyOutlookRow[][] = [];
  const maxHeightPerSlide = 740;
  let current: WeeklyOutlookRow[] = [];
  let currentHeight = 0;

  for (const row of rows) {
    const rh = estimateAttentionRowHeight(row);
    const exceedsCount = current.length >= ATTENTION_SLIDE_MAX_ROWS;
    const exceedsHeight =
      current.length > 0 && currentHeight + rh > maxHeightPerSlide;

    if (exceedsCount || exceedsHeight) {
      chunks.push(current);
      current = [row];
      currentHeight = rh;
    } else {
      current.push(row);
      currentHeight += rh;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Menyusun rencana pagination slide 16:9 dari data WeeklyOutlookReport secara deterministik.
 * - Selalu mengembalikan minimal 1 slide (termasuk kondisi kosong).
 * - Mengembalikan 1 slide "executive-one-pager" bila detail <= 6 baris dan attention <= 2 baris serta muat rapi.
 * - Memecah menjadi "summary-and-detail", "detail-continuation", dan "attention" bila proyek lebih banyak.
 */
export function buildWeeklySlideDeckPlan(
  report: WeeklyOutlookReport
): WeeklySlideSpec[] {
  const nonEmptyGroups: PendingDetailGroup[] = (report.filteredGroups || [])
    .filter((g) => g.rows.length > 0)
    .map((g) => ({
      categoryName: g.categoryName,
      projectCount: g.projectCount,
      rows: [...g.rows],
    }));

  const totalDetailRows = nonEmptyGroups.reduce((s, g) => s + g.rows.length, 0);
  const attentionRows = [...(report.attentionRows || [])];

  // Kondisi kosong (0 proyek setelah filter atau totalProjects === 0)
  if (totalDetailRows === 0 && attentionRows.length === 0) {
    return [
      {
        index: 1,
        total: 1,
        kind: "executive-one-pager",
        title: "Ringkasan Eksekutif Outlook Proyek",
        subtitle: `${report.scopeCompanyLabel} | Tahun Target ${report.targetYearLabel} | Belum ada proyek pada cakupan filter`,
        includeSummary: true,
        detailGroups: [],
        includeAttention: false,
        attentionRows: [],
      },
    ];
  }

  const totalDetailHeight = nonEmptyGroups.reduce(
    (s, g) => s + g.rows.reduce((rs, r) => rs + estimateDetailRowHeight(r), 0),
    0
  );
  const totalAttentionHeight = attentionRows.reduce(
    (s, r) => s + estimateAttentionRowHeight(r),
    0
  );

  // Cek apakah muat rapi pada 1 slide eksekutif ("executive-one-pager")
  const hasAttention = attentionRows.length > 0;
  const onePagerBudget = hasAttention ? 540 : 620;
  const fitsOnePager =
    totalDetailRows <= ONE_PAGER_MAX_DETAIL_ROWS &&
    attentionRows.length <= ONE_PAGER_MAX_ATTENTION_ROWS &&
    totalDetailHeight + totalAttentionHeight <= onePagerBudget;

  if (fitsOnePager) {
    const subtitle =
      totalDetailRows === 0
        ? `Ringkasan ${report.summary.totalProjects} proyek | ${attentionRows.length} perlu perhatian khusus`
        : `${nonEmptyGroups.length} kategori | ${totalDetailRows} proyek${
            hasAttention ? ` | ${attentionRows.length} perlu perhatian` : ""
          }`;

    return [
      {
        index: 1,
        total: 1,
        kind: "executive-one-pager",
        title: "Ringkasan Eksekutif Outlook Proyek",
        subtitle,
        includeSummary: true,
        detailGroups: nonEmptyGroups,
        includeAttention: hasAttention,
        attentionRows,
      },
    ];
  }

  // Multi-slide: Slide 1 ("summary-and-detail"), Slide 2..N ("detail-continuation"), terakhir ("attention")
  const rawSlides: Array<Omit<WeeklySlideSpec, "index" | "total">> = [];
  const queue: PendingDetailGroup[] = nonEmptyGroups.map((g) => ({
    ...g,
    rows: [...g.rows],
  }));

  // Slide 1: Ringkasan & Detail awal
  // Jika detail > 6 baris, batasi maksimal 6 baris / 520px pada Slide 1 agar tetap lega dan pasti lanjut ke Slide 2.
  const slide1Budget = totalDetailRows > ONE_PAGER_MAX_DETAIL_ROWS ? 520 : 600;
  const slide1Groups =
    queue.length > 0
      ? allocateDetailGroupsForSlide(queue, SUMMARY_DETAIL_MAX_ROWS, slide1Budget)
      : [];

  rawSlides.push({
    kind: "summary-and-detail",
    title: "Ringkasan & Detail Outlook",
    subtitle:
      slide1Groups.length > 0
        ? formatDetailGroupsSubtitle(slide1Groups, totalDetailRows)
        : `Ringkasan ${report.summary.totalProjects} proyek | Tahun Target ${report.targetYearLabel}`,
    includeSummary: true,
    detailGroups: slide1Groups,
    includeAttention: false,
    attentionRows: [],
  });

  // Slide 2..N: Detail lanjutan
  while (queue.length > 0) {
    const contGroups = allocateDetailGroupsForSlide(
      queue,
      CONTINUATION_DETAIL_MAX_ROWS,
      740
    );
    if (contGroups.length === 0) break;

    rawSlides.push({
      kind: "detail-continuation",
      title: "Detail Outlook Proyek (Lanjutan)",
      subtitle: formatDetailGroupsSubtitle(contGroups, totalDetailRows),
      includeSummary: false,
      detailGroups: contGroups,
      includeAttention: false,
      attentionRows: [],
    });
  }

  // Slide Terakhir: Proyek Perlu Perhatian Khusus (jika ada)
  const attentionChunks = chunkAttentionRows(attentionRows);
  attentionChunks.forEach((chunk, chunkIdx) => {
    rawSlides.push({
      kind: "attention",
      title:
        chunkIdx === 0
          ? "Proyek Perlu Perhatian Khusus"
          : "Proyek Perlu Perhatian Khusus (Lanjutan)",
      subtitle: `Menampilkan ${chunk.length} dari ${attentionRows.length} proyek yang memerlukan tindakan perbaikan`,
      includeSummary: false,
      detailGroups: [],
      includeAttention: true,
      attentionRows: chunk,
    });
  });

  const total = rawSlides.length;
  return rawSlides.map((slide, idx) => ({
    ...slide,
    index: idx + 1,
    total,
  }));
}
