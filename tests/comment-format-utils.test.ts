import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProjectDocumentReferences,
  commentToPlainText,
  filterMentionCandidates,
  filterProjectDocumentReferences,
  getUserInitials,
  parseCommentContent,
  serializeTiptapDocToCommentContent,
  type MentionCandidateUser,
  type TiptapJSONNode,
} from "../src/lib/comment-format-utils";

test("getUserInitials strips academic titles and returns up to two initials", () => {
  assert.equal(getUserInitials("Ir. Adi Nugroho"), "AN");
  assert.equal(getUserInitials("Dr. Rasyid Ahyar Dalimunthe"), "RA");
  assert.equal(getUserInitials("Edward"), "E");
  assert.equal(getUserInitials("   "), "?");
});

test("filterMentionCandidates filters inactive users and ranks matches with PIC priority", () => {
  const users: MentionCandidateUser[] = [
    {
      id: "u1",
      name: "Budi Santoso",
      role: "APPROVER",
      estateName: "Kebun Mahoni",
      status: "Active",
    },
    {
      id: "u2",
      name: "Adi Nugroho",
      role: "PIC",
      estateName: "Kebun Sawit Indah",
      status: "Active",
    },
    {
      id: "u3",
      name: "Rasyid Ahyar Dalimunthe",
      role: "ADMIN",
      estateName: "Head Office",
      status: "Active",
    },
    {
      id: "u4",
      name: "Nonaktif User",
      role: "PIC",
      estateName: "Kebun Mahoni",
      status: "Inactive",
    },
    {
      id: "u5",
      name: "Ahmad Fauzi",
      role: "PIC",
      estateName: "Kebun Mahoni",
      status: "Active",
    },
  ];

  // Empty query puts priorityUserIds first, excludes Inactive
  const emptyQueryResults = filterMentionCandidates(users, "", ["u3"]);
  assert.deepEqual(
    emptyQueryResults.map((u) => u.id),
    ["u3", "u2", "u5", "u1"]
  );

  // Prefix of name ranks above substring / estateName match
  const mahoniMatches = filterMentionCandidates(users, "mahoni");
  assert.deepEqual(
    mahoniMatches.map((u) => u.id),
    ["u5", "u1"]
  );

  const ahmadOrAdi = filterMentionCandidates(users, "ah");
  // "Ahmad Fauzi" starts with "ah" (score 0), "Rasyid Ahyar Dalimunthe" has word "Ahyar" starting with "ah" (score 1),
  // while "Kebun Sawit Indah" / "Kebun Mahoni" match on estateName (score 3)
  assert.deepEqual(
    ahmadOrAdi.map((u) => u.id),
    ["u5", "u3", "u2", "u1"]
  );

  const exactPrefix = filterMentionCandidates(users, "ahm");
  assert.deepEqual(
    exactPrefix.map((u) => u.id),
    ["u5"]
  );
});

test("serializeTiptapDocToCommentContent serializes all marks, lists, hardBreak, and unique mentions", () => {
  const doc: TiptapJSONNode = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Mohon cek " },
          {
            type: "mention",
            attrs: { id: "u-rasyid", label: "Rasyid Ahyar Dalimunthe" },
          },
          { type: "text", text: " untuk " },
          { type: "text", text: "dokumen penting ", marks: [{ type: "bold" }] },
          { type: "text", text: "dan ", marks: [{ type: "italic" }] },
          { type: "text", text: "kode ", marks: [{ type: "underline" }] },
          { type: "text", text: "revisi", marks: [{ type: "strike" }] },
          { type: "text", text: " " },
          { type: "text", text: "AFCE-2026-003", marks: [{ type: "code" }] },
          { type: "hardBreak" },
          {
            type: "text",
            text: "tebal+miring",
            marks: [{ type: "bold" }, { type: "italic" }],
          },
          { type: "text", text: " " },
          {
            type: "mention",
            attrs: { id: "u-rasyid", label: "Rasyid Ahyar Dalimunthe" },
          },
        ],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Poin pertama" }],
              },
            ],
          },
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Poin kedua" }],
              },
            ],
          },
        ],
      },
      {
        type: "orderedList",
        attrs: { start: 1 },
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Langkah satu" }],
              },
            ],
          },
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Langkah dua" }],
              },
            ],
          },
        ],
      },
    ],
  };

  const result = serializeTiptapDocToCommentContent(doc);
  assert.deepEqual(result.mentionedUserIds, ["u-rasyid"]);
  assert.equal(
    result.content,
    [
      "Mohon cek @Rasyid Ahyar Dalimunthe untuk **dokumen penting** *dan* <u>kode</u> ~~revisi~~ `AFCE-2026-003`\n***tebal+miring*** @Rasyid Ahyar Dalimunthe",
      "- Poin pertama\n- Poin kedua",
      "1. Langkah satu\n2. Langkah dua",
    ].join("\n\n")
  );
});

test("serializeTiptapDocToCommentContent returns empty result for empty document", () => {
  assert.deepEqual(
    serializeTiptapDocToCommentContent({
      type: "doc",
      content: [{ type: "paragraph" }],
    }),
    { content: "", mentionedUserIds: [] }
  );
  assert.deepEqual(serializeTiptapDocToCommentContent(null), {
    content: "",
    mentionedUserIds: [],
  });
});

test("parseCommentContent handles round-trip formatting, multi-word mentions, and lists", () => {
  const raw = [
    "**Penting:** *Mohon* <u>verifikasi</u> ~~draft~~ `PRJ-2026-003` bersama @Rasyid Ahyar Dalimunthe.",
    "- Cek STA 0+000 hingga STA 2+100\n- Pastikan `PO-450012` sudah GR",
    "1. Kirim **BAP** ke @Adi Nugroho\n2. Lanjut proses BAST",
  ].join("\n\n");

  const blocks = parseCommentContent(raw, [
    "Adi Nugroho",
    "Rasyid Ahyar Dalimunthe",
  ]);

  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, "paragraph");
  assert.equal(blocks[1].type, "bullet_list");
  assert.equal(blocks[2].type, "ordered_list");

  const firstLine = blocks[0].type === "paragraph" ? blocks[0].lines[0] : [];
  assert.deepEqual(
    firstLine.map((n) => n.type),
    ["bold", "text", "italic", "text", "underline", "text", "strike", "text", "code", "text", "mention", "text"]
  );

  const mentionNode = firstLine.find((n) => n.type === "mention");
  assert.deepEqual(mentionNode, {
    type: "mention",
    label: "Rasyid Ahyar Dalimunthe",
  });
});

test("parseCommentContent preserves operational strings, emails, and prevents HTML injection", () => {
  const operational =
    "STA 0+000, PRJ-2026-003, Rp 1.200.000, rumus 4 * 5 = 20, file_v2.pdf, email pic@perusahaan.com, dan <script>alert(1)</script> serta <img src=x onerror=alert(1)>";

  const blocks = parseCommentContent(operational, ["Adi Nugroho"]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "paragraph");

  const line = blocks[0].type === "paragraph" ? blocks[0].lines[0] : [];
  assert.equal(line.length, 1);
  assert.deepEqual(line[0], {
    type: "text",
    text: operational,
  });
});

test("commentToPlainText strips formatting markers cleanly for notifications and search", () => {
  const formatted =
    "**Segera** proses <u>BAST</u> ~~lama~~ untuk `SPK-09/2026` *bersama* @Adi Nugroho\n\n- Cek blok A12\n- Unggah foto";
  assert.equal(
    commentToPlainText(formatted),
    "Segera proses BAST lama untuk SPK-09/2026 bersama @Adi Nugroho - Cek blok A12 - Unggah foto"
  );
});

test("buildProjectDocumentReferences collects active project documents and maps module routes", () => {
  const docs = buildProjectDocumentReferences("proj-1", {
    project: {
      id: "proj-1",
      code: "PRJ-2026-003",
      name: "Perkerasan Jalan",
      afceNumber: "AFCE-2026-003",
      sapDocNumber: "SAP-AFCE-003",
    },
    afces: [
      {
        id: "afce-1",
        projectId: "proj-1",
        afceNumber: "AFCE-2026-003",
        sapDocNumber: "SAP-AFCE-003",
        status: "Approved",
      },
      {
        id: "afce-deleted",
        projectId: "proj-1",
        afceNumber: "AFCE-DELETED",
        deletedAt: "2026-12-01",
      },
    ],
    spkContracts: [
      {
        id: "spk-1",
        projectId: "proj-1",
        spkNumber: "SPK-2026-009",
        vendorName: "CV Karya Mandiri",
        workItemName: "Pekerjaan Jalan",
        status: "ACTIVE",
      },
      {
        id: "spk-other",
        projectId: "proj-2",
        spkNumber: "SPK-OTHER",
      },
    ],
    uspks: [
      {
        id: "uspk-1",
        projectId: "proj-1",
        uspkNumber: "USPK-2026-009",
        vendorName: "CV Karya Mandiri",
        status: "APPROVED",
      },
    ],
    pos: [
      {
        id: "po-1",
        projectId: "proj-1",
        poNumber: "PO-450012",
        supplierName: "PT Sirtu Abadi",
        status: "Released",
      },
    ],
    prs: [
      {
        id: "pr-1",
        projectId: "proj-1",
        prNumber: "PR-2026-011",
        sapPrNumber: "10004512",
        workItemName: "Pengadaan Geotextile",
        status: "Released",
      },
    ],
    grs: [
      {
        id: "gr-1",
        poId: "po-1",
        grNumber: "GR-2026-001",
        poNumber: "PO-450012",
        materialName: "Geotextile",
      },
      {
        id: "gr-other-po",
        poId: "po-other",
        grNumber: "GR-OTHER",
      },
    ],
    goodsHandovers: [
      {
        id: "gh-1",
        projectId: "proj-1",
        handoverNumber: "BAST-BRG-001",
        poNumber: "PO-450012",
        supplierName: "PT Sirtu Abadi",
        status: "COMPLETED",
      },
    ],
    serviceHandovers: [
      {
        id: "sh-1",
        projectId: "proj-1",
        handoverNumber: "BAST-PHO-001",
        spkNumber: "SPK-2026-009",
        handoverType: "PHO",
        status: "PENDING",
      },
    ],
  });

  const codes = docs.map((d) => d.code);
  assert.deepEqual(codes, [
    "SPK-2026-009",
    "USPK-2026-009",
    "PO-450012",
    "PR-2026-011",
    "GR-2026-001",
    "BAST-BRG-001",
    "BAST-PHO-001",
    "AFCE-2026-003",
    "PRJ-2026-003",
  ]);
  assert.equal(
    docs.find((d) => d.code === "SPK-2026-009")?.href,
    "/workspace/proj-1/procurement?track=jasa&section=spk"
  );
  assert.equal(
    docs.find((d) => d.code === "PO-450012")?.href,
    "/workspace/proj-1/procurement?track=barang&section=po"
  );
  assert.equal(
    docs.find((d) => d.code === "BAST-PHO-001")?.href,
    "/workspace/proj-1/procurement?track=jasa&section=service-handover"
  );
  assert.equal(
    docs.find((d) => d.code === "AFCE-2026-003")?.href,
    "/workspace/proj-1/afce"
  );
});

test("filterProjectDocumentReferences ranks kind/code/vendor matches and docRef serializes cleanly", () => {
  const docs = buildProjectDocumentReferences("proj-1", {
    project: { id: "proj-1", code: "PRJ-2026-003", name: "Jalan" },
    spkContracts: [
      {
        id: "spk-1",
        projectId: "proj-1",
        spkNumber: "SPK-2026-009",
        vendorName: "CV Karya Mandiri",
      },
    ],
    pos: [
      {
        id: "po-1",
        projectId: "proj-1",
        poNumber: "PO-450012",
        supplierName: "PT Sirtu Abadi",
      },
    ],
    prs: [
      {
        id: "pr-1",
        projectId: "proj-1",
        prNumber: "PR-2026-011",
        sapPrNumber: "10004512",
      },
    ],
  });

  assert.deepEqual(
    filterProjectDocumentReferences(docs, "spk").map((d) => d.code),
    ["SPK-2026-009"]
  );
  assert.deepEqual(
    filterProjectDocumentReferences(docs, "10004512").map((d) => d.code),
    ["PR-2026-011"]
  );
  assert.deepEqual(
    filterProjectDocumentReferences(docs, "sirtu").map((d) => d.code),
    ["PO-450012"]
  );

  const docNode: TiptapJSONNode = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Mohon cek " },
          {
            type: "docRef",
            attrs: { id: "SPK-2026-009", label: "SPK-2026-009" },
          },
          { type: "text", text: " bersama " },
          {
            type: "mention",
            attrs: { id: "u-1", label: "Adi Nugroho" },
          },
        ],
      },
    ],
  };

  const serialized = serializeTiptapDocToCommentContent(docNode);
  assert.equal(serialized.content, "Mohon cek `SPK-2026-009` bersama @Adi Nugroho");
  assert.deepEqual(serialized.mentionedUserIds, ["u-1"]);

  const parsed = parseCommentContent(serialized.content, ["Adi Nugroho"]);
  assert.equal(parsed[0].type, "paragraph");
  if (parsed[0].type === "paragraph") {
    assert.deepEqual(
      parsed[0].lines[0].map((n) => n.type),
      ["text", "code", "text", "mention"]
    );
  }
});
