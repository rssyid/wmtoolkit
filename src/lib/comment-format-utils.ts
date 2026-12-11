export interface TiptapMarkJSON {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapJSONNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: TiptapMarkJSON[];
  content?: TiptapJSONNode[];
}

export type CommentInlineNode =
  | { type: "text"; text: string }
  | { type: "bold"; children: CommentInlineNode[] }
  | { type: "italic"; children: CommentInlineNode[] }
  | { type: "underline"; children: CommentInlineNode[] }
  | { type: "strike"; children: CommentInlineNode[] }
  | { type: "code"; text: string }
  | { type: "mention"; label: string };

export type CommentBlock =
  | { type: "paragraph"; lines: CommentInlineNode[][] }
  | { type: "bullet_list"; items: CommentInlineNode[][] }
  | {
      type: "ordered_list";
      items: Array<{ index: number; nodes: CommentInlineNode[] }>;
    };

export interface MentionCandidateUser {
  id: string;
  name: string;
  role?: string;
  jabatan?: string;
  estateName?: string;
  status?: string;
}

export type ProjectDocumentRefKind =
  | "SPK"
  | "USPK"
  | "PO"
  | "PR"
  | "GR"
  | "BAST_BARANG"
  | "BAST_JASA"
  | "AFCE"
  | "PROYEK";

export interface ProjectDocumentReference {
  id: string;
  kind: ProjectDocumentRefKind;
  kindLabel: string;
  code: string;
  secondaryCode?: string;
  subtitle: string;
  status?: string;
  href: string;
}

export interface ProjectDocumentSources {
  project?: {
    id: string;
    code: string;
    name: string;
    afceNumber?: string;
    sapDocNumber?: string;
  } | null;
  afces?: Array<{
    id: string;
    projectId: string;
    afceNumber: string;
    sapDocNumber?: string;
    status?: string;
    deletedAt?: string | null;
  }>;
  prs?: Array<{
    id: string;
    projectId: string;
    prNumber: string;
    sapPrNumber?: string;
    workItemName?: string;
    description?: string;
    status?: string;
    deletedAt?: string | null;
  }>;
  pos?: Array<{
    id: string;
    projectId: string;
    poNumber: string;
    supplierName?: string;
    status?: string;
    deletedAt?: string | null;
  }>;
  grs?: Array<{
    id: string;
    poId: string;
    grNumber: string;
    poNumber?: string;
    materialName?: string;
  }>;
  goodsHandovers?: Array<{
    id: string;
    projectId: string;
    handoverNumber: string;
    poNumber?: string;
    supplierName?: string;
    status?: string;
  }>;
  uspks?: Array<{
    id: string;
    projectId: string;
    uspkNumber: string;
    vendorName?: string;
    scope?: string;
    status?: string;
    deletedAt?: string | null;
  }>;
  spkContracts?: Array<{
    id: string;
    projectId: string;
    spkNumber: string;
    vendorName?: string;
    workItemName?: string;
    status?: string;
    deletedAt?: string | null;
  }>;
  serviceHandovers?: Array<{
    id: string;
    projectId: string;
    handoverNumber: string;
    spkNumber?: string;
    handoverType?: string;
    status?: string;
  }>;
}

const MARK_WRAP_ORDER = ["code", "underline", "strike", "italic", "bold"] as const;
const MAX_INLINE_PARSE_DEPTH = 6;

/**
 * Menghasilkan maksimal dua huruf inisial dari nama pengguna (mengabaikan gelar akademik).
 */
export function getUserInitials(name: string): string {
  const cleaned = name
    .replace(/^(Ir\.|Dr\.|Drs\.|Dra\.)\s*/i, "")
    .trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Menyaring dan mengurutkan kandidat mention dari pengguna berstatus Active.
 */
export function filterMentionCandidates<T extends MentionCandidateUser>(
  users: T[],
  query: string,
  priorityUserIds: string[] = []
): T[] {
  const activeUsers = users.filter((user) => user.status === "Active");
  const prioritySet = new Set(priorityUserIds.filter(Boolean));
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return [...activeUsers].sort((a, b) => {
      const aPriority = prioritySet.has(a.id) ? 0 : 1;
      const bPriority = prioritySet.has(b.id) ? 0 : 1;
      if (aPriority !== bPriority) return aPriority - bPriority;
      return a.name.localeCompare(b.name, "id");
    });
  }

  const scored: Array<{ user: T; score: number }> = [];

  for (const user of activeUsers) {
    const nameLower = user.name.toLowerCase();
    const words = nameLower.split(/\s+/).filter(Boolean);
    const secondary = [user.role, user.jabatan, user.estateName]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    let score = -1;
    if (nameLower.startsWith(normalizedQuery)) {
      score = 0;
    } else if (words.some((word) => word.startsWith(normalizedQuery))) {
      score = 1;
    } else if (nameLower.includes(normalizedQuery)) {
      score = 2;
    } else if (secondary.includes(normalizedQuery)) {
      score = 3;
    }

    if (score >= 0) {
      scored.push({ user, score });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const aPriority = prioritySet.has(a.user.id) ? 0 : 1;
    const bPriority = prioritySet.has(b.user.id) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.user.name.localeCompare(b.user.name, "id");
  });

  return scored.map((entry) => entry.user);
}

function wrapTextWithMarks(text: string, marks?: TiptapMarkJSON[]): string {
  if (!text || !marks || marks.length === 0) return text;

  const leadingMatch = text.match(/^\s*/);
  const trailingMatch = text.match(/\s*$/);
  const leading = leadingMatch ? leadingMatch[0] : "";
  const trailing = trailingMatch ? trailingMatch[0] : "";
  const coreEnd = text.length - trailing.length;
  const core = text.slice(leading.length, coreEnd);

  if (!core) return text;

  const markTypes = new Set(marks.map((mark) => mark.type));
  let wrapped = core;

  for (const markType of MARK_WRAP_ORDER) {
    if (!markTypes.has(markType)) continue;
    switch (markType) {
      case "code":
        wrapped = `\`${wrapped}\``;
        break;
      case "underline":
        wrapped = `<u>${wrapped}</u>`;
        break;
      case "strike":
        wrapped = `~~${wrapped}~~`;
        break;
      case "italic":
        wrapped = `*${wrapped}*`;
        break;
      case "bold":
        wrapped = `**${wrapped}**`;
        break;
    }
  }

  return `${leading}${wrapped}${trailing}`;
}

function serializeInlineNodes(
  nodes: TiptapJSONNode[] | undefined,
  mentionedIds: string[],
  seenMentionIds: Set<string>
): string {
  if (!nodes || nodes.length === 0) return "";

  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += wrapTextWithMarks(node.text ?? "", node.marks);
    } else if (node.type === "hardBreak") {
      out += "\n";
    } else if (node.type === "mention") {
      const id = typeof node.attrs?.id === "string" ? node.attrs.id : "";
      const label =
        typeof node.attrs?.label === "string" && node.attrs.label.trim()
          ? node.attrs.label.trim()
          : id;
      if (id && !seenMentionIds.has(id)) {
        seenMentionIds.add(id);
        mentionedIds.push(id);
      }
      if (label) {
        out += `@${label}`;
      }
    } else if (node.type === "docRef") {
      const id = typeof node.attrs?.id === "string" ? node.attrs.id : "";
      const label =
        typeof node.attrs?.label === "string" && node.attrs.label.trim()
          ? node.attrs.label.trim()
          : id.trim();
      if (label) {
        out += `\`${label}\``;
      }
    } else if (node.content) {
      out += serializeInlineNodes(node.content, mentionedIds, seenMentionIds);
    }
  }
  return out;
}

function serializeListItem(
  itemNode: TiptapJSONNode,
  mentionedIds: string[],
  seenMentionIds: Set<string>
): string {
  const children = itemNode.content ?? [];
  const parts: string[] = [];

  for (const child of children) {
    if (child.type === "paragraph") {
      const text = serializeInlineNodes(
        child.content,
        mentionedIds,
        seenMentionIds
      )
        .replace(/\n+/g, " ")
        .trim();
      if (text) parts.push(text);
    } else if (child.type === "bulletList" || child.type === "orderedList") {
      const nested = serializeTopLevelBlock(child, mentionedIds, seenMentionIds);
      if (nested) parts.push(nested.replace(/\n+/g, " "));
    } else if (child.content) {
      const text = serializeInlineNodes(
        child.content,
        mentionedIds,
        seenMentionIds
      ).trim();
      if (text) parts.push(text);
    }
  }

  return parts.join(" ").trim();
}

function serializeTopLevelBlock(
  node: TiptapJSONNode,
  mentionedIds: string[],
  seenMentionIds: Set<string>
): string {
  if (node.type === "paragraph") {
    const raw = serializeInlineNodes(node.content, mentionedIds, seenMentionIds);
    const cleanedLines = raw
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/g, ""));
    return cleanedLines.join("\n").trim();
  }

  if (node.type === "bulletList") {
    const lines: string[] = [];
    for (const item of node.content ?? []) {
      const itemText = serializeListItem(item, mentionedIds, seenMentionIds);
      if (itemText) {
        lines.push(`- ${itemText}`);
      }
    }
    return lines.join("\n");
  }

  if (node.type === "orderedList") {
    const startAttr =
      typeof node.attrs?.start === "number" && Number.isFinite(node.attrs.start)
        ? node.attrs.start
        : 1;
    const lines: string[] = [];
    let currentIndex = startAttr;
    for (const item of node.content ?? []) {
      const itemText = serializeListItem(item, mentionedIds, seenMentionIds);
      if (itemText) {
        lines.push(`${currentIndex}. ${itemText}`);
        currentIndex += 1;
      }
    }
    return lines.join("\n");
  }

  if (node.content) {
    return serializeInlineNodes(
      node.content,
      mentionedIds,
      seenMentionIds
    ).trim();
  }

  return "";
}

/**
 * Mengonversi dokumen JSON Tiptap ke teks komentar kanonik dan daftar ID user yang di-mention.
 */
export function serializeTiptapDocToCommentContent(
  doc: TiptapJSONNode | null | undefined
): { content: string; mentionedUserIds: string[] } {
  if (!doc || !Array.isArray(doc.content) || doc.content.length === 0) {
    return { content: "", mentionedUserIds: [] };
  }

  const mentionedUserIds: string[] = [];
  const seenMentionIds = new Set<string>();
  const blocks: string[] = [];

  for (const child of doc.content) {
    const serialized = serializeTopLevelBlock(
      child,
      mentionedUserIds,
      seenMentionIds
    );
    if (serialized.trim()) {
      blocks.push(serialized);
    }
  }

  return {
    content: blocks.join("\n\n").trim(),
    mentionedUserIds,
  };
}

function isValidMentionPrefix(segment: string, atIndex: number): boolean {
  if (atIndex === 0) return true;
  const prevChar = segment[atIndex - 1];
  return /[\s(\[]/.test(prevChar);
}

function isWordBoundaryChar(char: string | undefined): boolean {
  if (!char) return true;
  return !/[\p{L}\p{N}_]/u.test(char);
}

function tokenizeMentions(
  segment: string,
  knownNamesSorted: string[]
): CommentInlineNode[] {
  if (!segment) return [];

  const nodes: CommentInlineNode[] = [];
  let cursor = 0;
  let plainStart = 0;

  while (cursor < segment.length) {
    const atIndex = segment.indexOf("@", cursor);
    if (atIndex === -1) break;

    if (!isValidMentionPrefix(segment, atIndex)) {
      cursor = atIndex + 1;
      continue;
    }

    const afterAt = segment.slice(atIndex + 1);
    let matchedLabel: string | null = null;
    let consumedLength = 0;

    // 1. Cek kecocokan nama user dikenal (diurutkan dari terpanjang agar nama multi-kata utuh)
    const afterAtLower = afterAt.toLowerCase();
    for (const knownName of knownNamesSorted) {
      const knownLower = knownName.toLowerCase();
      if (afterAtLower.startsWith(knownLower)) {
        const nextChar = afterAt[knownName.length];
        if (isWordBoundaryChar(nextChar)) {
          matchedLabel = knownName;
          consumedLength = 1 + knownName.length;
          break;
        }
      }
    }

    // 2. Fallback token @tanpa-spasi dengan pemangkasan tanda baca akhir
    if (!matchedLabel) {
      const tokenMatch = afterAt.match(/^([^\s]+)/);
      if (tokenMatch) {
        const cleaned = tokenMatch[1].replace(/[.,:;!?)\]]+$/, "");
        if (cleaned.length > 0 && !cleaned.includes("@")) {
          matchedLabel = cleaned;
          consumedLength = 1 + cleaned.length;
        }
      }
    }

    if (matchedLabel && consumedLength > 1) {
      if (atIndex > plainStart) {
        nodes.push({
          type: "text",
          text: segment.slice(plainStart, atIndex),
        });
      }
      nodes.push({
        type: "mention",
        label: matchedLabel,
      });
      cursor = atIndex + consumedLength;
      plainStart = cursor;
    } else {
      cursor = atIndex + 1;
    }
  }

  if (plainStart < segment.length) {
    nodes.push({
      type: "text",
      text: segment.slice(plainStart),
    });
  }

  return nodes;
}

function hasValidInnerEdge(inner: string): boolean {
  return inner.length > 0 && !/^\s/.test(inner) && !/\s$/.test(inner);
}

function findClosingDelimiter(
  text: string,
  fromIndex: number,
  delimiter: string
): number {
  let searchFrom = fromIndex;
  while (searchFrom < text.length) {
    const idx = text.indexOf(delimiter, searchFrom);
    if (idx === -1) return -1;
    const inner = text.slice(fromIndex, idx);
    if (hasValidInnerEdge(inner)) {
      if (delimiter === "*") {
        // Pastikan bukan bagian dari penanda ganda "**" kecuali menutup "***"
        const prevIsStar = text[idx - 1] === "*";
        const nextIsStar = text[idx + 1] === "*";
        if (prevIsStar && !nextIsStar) {
          searchFrom = idx + 1;
          continue;
        }
      }
      return idx;
    }
    searchFrom = idx + 1;
  }
  return -1;
}

function parseInlineNodes(
  text: string,
  knownNamesSorted: string[],
  depth = 0
): CommentInlineNode[] {
  if (!text) return [];
  if (depth >= MAX_INLINE_PARSE_DEPTH) {
    return tokenizeMentions(text, knownNamesSorted);
  }

  const nodes: CommentInlineNode[] = [];
  let plainStart = 0;
  let i = 0;

  const flushPlain = (endIdx: number) => {
    if (endIdx > plainStart) {
      nodes.push(
        ...tokenizeMentions(text.slice(plainStart, endIdx), knownNamesSorted)
      );
    }
  };

  while (i < text.length) {
    // 1. Inline code: `kode`
    if (text[i] === "`") {
      const closeIdx = text.indexOf("`", i + 1);
      if (closeIdx > i + 1) {
        const inner = text.slice(i + 1, closeIdx);
        flushPlain(i);
        nodes.push({ type: "code", text: inner });
        i = closeIdx + 1;
        plainStart = i;
        continue;
      }
    }

    // 2. Underline eksplisit: <u>...</u> (hanya tag <u> literal, selain itu tetap teks biasa)
    if (text.startsWith("<u>", i)) {
      const closeIdx = text.indexOf("</u>", i + 3);
      if (closeIdx > i + 3) {
        const inner = text.slice(i + 3, closeIdx);
        flushPlain(i);
        nodes.push({
          type: "underline",
          children: parseInlineNodes(inner, knownNamesSorted, depth + 1),
        });
        i = closeIdx + 4;
        plainStart = i;
        continue;
      }
    }

    // 3. Bold: **teks**
    if (text.startsWith("**", i)) {
      const closeIdx = findClosingDelimiter(text, i + 2, "**");
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        flushPlain(i);
        nodes.push({
          type: "bold",
          children: parseInlineNodes(inner, knownNamesSorted, depth + 1),
        });
        i = closeIdx + 2;
        plainStart = i;
        continue;
      }
    }

    // 4. Strikethrough: ~~teks~~
    if (text.startsWith("~~", i)) {
      const closeIdx = findClosingDelimiter(text, i + 2, "~~");
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        flushPlain(i);
        nodes.push({
          type: "strike",
          children: parseInlineNodes(inner, knownNamesSorted, depth + 1),
        });
        i = closeIdx + 2;
        plainStart = i;
        continue;
      }
    }

    // 5. Italic: *teks* (bukan "**", dan tidak diikuti spasi agar "4 * 5 = 20" aman)
    if (text[i] === "*" && !text.startsWith("**", i)) {
      const nextChar = text[i + 1];
      if (nextChar && !/\s/.test(nextChar) && nextChar !== "*") {
        const closeIdx = findClosingDelimiter(text, i + 1, "*");
        if (closeIdx !== -1) {
          const inner = text.slice(i + 1, closeIdx);
          flushPlain(i);
          nodes.push({
            type: "italic",
            children: parseInlineNodes(inner, knownNamesSorted, depth + 1),
          });
          i = closeIdx + 1;
          plainStart = i;
          continue;
        }
      }
    }

    i += 1;
  }

  flushPlain(text.length);
  return nodes;
}

/**
 * Mem-parse konten komentar menjadi AST blok & inline aman tanpa dangerouslySetInnerHTML.
 */
export function parseCommentContent(
  content: string,
  knownUserNames: string[] = []
): CommentBlock[] {
  const normalized = content.replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return [];

  const knownNamesSorted = Array.from(
    new Set(knownUserNames.map((name) => name.trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  const lines = normalized.split("\n");
  const blocks: CommentBlock[] = [];
  let paragraphBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) return;
    blocks.push({
      type: "paragraph",
      lines: paragraphBuffer.map((line) =>
        parseInlineNodes(line, knownNamesSorted)
      ),
    });
    paragraphBuffer = [];
  };

  let idx = 0;
  while (idx < lines.length) {
    const line = lines[idx];
    const bulletMatch = line.match(/^-\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      const items: CommentInlineNode[][] = [];
      while (idx < lines.length) {
        const m = lines[idx].match(/^-\s+(.+)$/);
        if (!m) break;
        items.push(parseInlineNodes(m[1], knownNamesSorted));
        idx += 1;
      }
      blocks.push({ type: "bullet_list", items });
      continue;
    }

    const orderedMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      const items: Array<{ index: number; nodes: CommentInlineNode[] }> = [];
      while (idx < lines.length) {
        const m = lines[idx].match(/^(\d+)\.\s+(.+)$/);
        if (!m) break;
        items.push({
          index: Number(m[1]),
          nodes: parseInlineNodes(m[2], knownNamesSorted),
        });
        idx += 1;
      }
      blocks.push({ type: "ordered_list", items });
      continue;
    }

    if (line.trim() === "") {
      flushParagraph();
      idx += 1;
      continue;
    }

    paragraphBuffer.push(line);
    idx += 1;
  }

  flushParagraph();
  return blocks;
}

function flattenInlineNodesToText(nodes: CommentInlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text;
        case "mention":
          return `@${node.label}`;
        case "bold":
        case "italic":
        case "underline":
        case "strike":
          return flattenInlineNodesToText(node.children);
      }
    })
    .join("");
}

/**
 * Menghasilkan teks polos bersih tanpa penanda markup untuk notifikasi & pencarian.
 */
export function commentToPlainText(
  content: string,
  knownUserNames: string[] = []
): string {
  const blocks = parseCommentContent(content, knownUserNames);
  if (blocks.length === 0) return content.trim();

  const parts: string[] = [];
  for (const block of blocks) {
    if (block.type === "paragraph") {
      const text = block.lines
        .map((line) => flattenInlineNodesToText(line))
        .join(" ");
      if (text.trim()) parts.push(text);
    } else if (block.type === "bullet_list") {
      for (const item of block.items) {
        const text = flattenInlineNodesToText(item);
        if (text.trim()) parts.push(`- ${text}`);
      }
    } else if (block.type === "ordered_list") {
      for (const item of block.items) {
        const text = flattenInlineNodesToText(item.nodes);
        if (text.trim()) parts.push(`${item.index}. ${text}`);
      }
    }
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Mengumpulkan seluruh referensi nomor dokumen aktif (SPK, USPK, PO, PR, GR, BAST, AFCE, Kode Proyek)
 * milik suatu proyek untuk fitur # type-ahead dan tautan chip komentar.
 */
export function buildProjectDocumentReferences(
  projectId: string,
  sources: ProjectDocumentSources
): ProjectDocumentReference[] {
  if (!projectId) return [];

  const refs: ProjectDocumentReference[] = [];
  const seenCodes = new Set<string>();

  const pushRef = (entry: Omit<ProjectDocumentReference, "code"> & { code?: string | null }) => {
    const cleanCode = (entry.code ?? "").trim();
    if (!cleanCode) return;
    const key = cleanCode.toLowerCase();
    if (seenCodes.has(key)) return;
    seenCodes.add(key);
    refs.push({
      ...entry,
      code: cleanCode,
      secondaryCode: entry.secondaryCode?.trim() || undefined,
    });
  };

  for (const spk of sources.spkContracts ?? []) {
    if (spk.projectId !== projectId || spk.deletedAt) continue;
    pushRef({
      id: `spk-${spk.id}`,
      kind: "SPK",
      kindLabel: "SPK",
      code: spk.spkNumber,
      subtitle:
        [spk.vendorName, spk.workItemName].filter(Boolean).join(" - ") ||
        "Kontrak Jasa SPK",
      status: spk.status,
      href: `/workspace/${projectId}/procurement?track=jasa&section=spk`,
    });
  }

  for (const uspk of sources.uspks ?? []) {
    if (uspk.projectId !== projectId || uspk.deletedAt) continue;
    pushRef({
      id: `uspk-${uspk.id}`,
      kind: "USPK",
      kindLabel: "USPK",
      code: uspk.uspkNumber,
      subtitle:
        [uspk.vendorName, uspk.scope].filter(Boolean).join(" - ") ||
        "Usulan Surat Perintah Kerja",
      status: uspk.status,
      href: `/workspace/${projectId}/procurement?track=jasa`,
    });
  }

  const activeProjectPos = (sources.pos ?? []).filter(
    (po) => po.projectId === projectId && !po.deletedAt
  );
  const activePoIds = new Set(activeProjectPos.map((po) => po.id));

  for (const po of activeProjectPos) {
    pushRef({
      id: `po-${po.id}`,
      kind: "PO",
      kindLabel: "PO",
      code: po.poNumber,
      subtitle: po.supplierName || "Purchase Order Material",
      status: po.status,
      href: `/workspace/${projectId}/procurement?track=barang&section=po`,
    });
  }

  for (const pr of sources.prs ?? []) {
    if (pr.projectId !== projectId || pr.deletedAt) continue;
    const secondary =
      pr.sapPrNumber && pr.sapPrNumber !== pr.prNumber
        ? pr.sapPrNumber
        : undefined;
    pushRef({
      id: `pr-${pr.id}`,
      kind: "PR",
      kindLabel: "PR",
      code: pr.prNumber,
      secondaryCode: secondary,
      subtitle:
        [pr.workItemName, pr.description].filter(Boolean).join(" - ") ||
        "Purchase Requisition",
      status: pr.status,
      href: `/workspace/${projectId}/procurement?track=barang`,
    });
  }

  for (const gr of sources.grs ?? []) {
    if (!activePoIds.has(gr.poId)) continue;
    pushRef({
      id: `gr-${gr.id}`,
      kind: "GR",
      kindLabel: "GR",
      code: gr.grNumber,
      secondaryCode: gr.poNumber || undefined,
      subtitle:
        [gr.materialName, gr.poNumber ? `PO ${gr.poNumber}` : ""]
          .filter(Boolean)
          .join(" - ") || "Goods Receipt",
      href: `/workspace/${projectId}/procurement?track=barang&section=gr`,
    });
  }

  for (const gh of sources.goodsHandovers ?? []) {
    if (gh.projectId !== projectId) continue;
    pushRef({
      id: `bast-barang-${gh.id}`,
      kind: "BAST_BARANG",
      kindLabel: "BAST Barang",
      code: gh.handoverNumber,
      secondaryCode: gh.poNumber || undefined,
      subtitle:
        [gh.supplierName, gh.poNumber ? `PO ${gh.poNumber}` : ""]
          .filter(Boolean)
          .join(" - ") || "Serah Terima Barang",
      status: gh.status,
      href: `/workspace/${projectId}/procurement?track=barang&section=bast`,
    });
  }

  for (const sh of sources.serviceHandovers ?? []) {
    if (sh.projectId !== projectId) continue;
    const typeLabel = sh.handoverType ? ` (${sh.handoverType})` : "";
    pushRef({
      id: `bast-jasa-${sh.id}`,
      kind: "BAST_JASA",
      kindLabel: `BAST Jasa${typeLabel}`,
      code: sh.handoverNumber,
      secondaryCode: sh.spkNumber || undefined,
      subtitle: sh.spkNumber
        ? `SPK ${sh.spkNumber}`
        : `Serah Terima Jasa${typeLabel}`,
      status: sh.status,
      href: `/workspace/${projectId}/procurement?track=jasa&section=service-handover`,
    });
  }

  for (const afce of sources.afces ?? []) {
    if (afce.projectId !== projectId || afce.deletedAt) continue;
    const mainCode = afce.afceNumber || afce.sapDocNumber || "";
    const secondary =
      afce.afceNumber &&
      afce.sapDocNumber &&
      afce.sapDocNumber !== afce.afceNumber
        ? afce.sapDocNumber
        : undefined;
    pushRef({
      id: `afce-${afce.id}`,
      kind: "AFCE",
      kindLabel: "AFCE",
      code: mainCode,
      secondaryCode: secondary,
      subtitle: secondary ? `SAP: ${secondary}` : "Otorisasi AFCE",
      status: afce.status,
      href: `/workspace/${projectId}/afce`,
    });
  }

  if (sources.project && sources.project.id === projectId) {
    if (sources.project.afceNumber) {
      pushRef({
        id: `afce-proj-${sources.project.id}`,
        kind: "AFCE",
        kindLabel: "AFCE",
        code: sources.project.afceNumber,
        secondaryCode: sources.project.sapDocNumber || undefined,
        subtitle: sources.project.sapDocNumber
          ? `SAP: ${sources.project.sapDocNumber}`
          : "Otorisasi AFCE",
        href: `/workspace/${projectId}/afce`,
      });
    }
    pushRef({
      id: `proj-${sources.project.id}`,
      kind: "PROYEK",
      kindLabel: "Proyek",
      code: sources.project.code,
      subtitle: sources.project.name || "Ringkasan Proyek",
      href: `/workspace/${projectId}`,
    });
  }

  return refs;
}

/**
 * Menyaring dan mengurutkan daftar nomor dokumen proyek berdasarkan kueri ketikan "#".
 */
export function filterProjectDocumentReferences(
  docs: ProjectDocumentReference[],
  query: string
): ProjectDocumentReference[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return docs;

  const scored: Array<{ doc: ProjectDocumentReference; score: number; idx: number }> = [];

  docs.forEach((doc, idx) => {
    const codeLower = doc.code.toLowerCase();
    const secondaryLower = (doc.secondaryCode ?? "").toLowerCase();
    const kindLower = doc.kindLabel.toLowerCase();
    const kindKeyLower = doc.kind.toLowerCase();
    const subtitleLower = doc.subtitle.toLowerCase();
    const statusLower = (doc.status ?? "").toLowerCase();

    let score = -1;
    if (codeLower.startsWith(normalizedQuery)) {
      score = 0;
    } else if (
      kindLower.startsWith(normalizedQuery) ||
      kindKeyLower.startsWith(normalizedQuery)
    ) {
      score = 1;
    } else if (
      codeLower.includes(normalizedQuery) ||
      secondaryLower.includes(normalizedQuery)
    ) {
      score = 2;
    } else if (
      kindLower.includes(normalizedQuery) ||
      subtitleLower.includes(normalizedQuery) ||
      statusLower.includes(normalizedQuery)
    ) {
      score = 3;
    }

    if (score >= 0) {
      scored.push({ doc, score, idx });
    }
  });

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.idx - b.idx;
  });

  return scored.map((entry) => entry.doc);
}
