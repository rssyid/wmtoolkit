import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { UserFacingError, formatActionError } from "@/server/errors";
import {
  AddAttachmentSchema,
  AddCommentSchema,
  ChangePasswordSchema,
  CreateAfceSchema,
  CreateUserSchema,
  SaveWeeklyOutlookRowSchema,
  SaveWmSummaryRowSchema,
  isSafeAvatarUrl,
  isSafeHttpOrInternalUrl,
  isSafeInternalPath,
} from "@/server/schemas";
import {
  canApproveProject,
  canManageProject,
  canViewProject,
} from "@/lib/access-control";

describe("server error sanitization: UserFacingError & formatActionError", () => {
  it("memformat ZodError dan meneruskan UserFacingError dengan aman", () => {
    const schema = z.object({ afceNumber: z.string().min(3, "Nomor minimal 3 karakter") });
    const parsed = schema.safeParse({ afceNumber: "A" });
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.equal(
        formatActionError(parsed.error),
        "afceNumber: Nomor minimal 3 karakter"
      );
    }

    const bizError = new UserFacingError("Dokumen AFCE harus berstatus Approved.");
    assert.equal(
      formatActionError(bizError, "Fallback tidak dipakai"),
      "Dokumen AFCE harus berstatus Approved."
    );
  });

  it("membersihkan prefix UNAUTHORIZED/FORBIDDEN serta kode Prisma dan menyembunyikan detail internal", () => {
    assert.equal(
      formatActionError(new Error("UNAUTHORIZED: Sesi berakhir.")),
      "Sesi berakhir."
    );
    assert.equal(
      formatActionError(new Error("FORBIDDEN: Akses PT ditolak.")),
      "Akses PT ditolak."
    );

    const p2002 = Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
    assert.equal(
      formatActionError(p2002),
      "Data dengan kode atau nilai yang sama sudah ada. Gunakan nilai lain lalu coba lagi."
    );

    const p2003Delete = Object.assign(new Error("tx.project.delete() FK error"), {
      code: "P2003",
    });
    assert.equal(
      formatActionError(p2003Delete, "Gagal menghapus data."),
      "Data masih dipakai oleh data lain sehingga belum bisa diubah atau dihapus. Lepas atau arsipkan data yang terhubung terlebih dahulu."
    );

    const p2003Create = Object.assign(new Error("tx.po.create() FK error"), {
      code: "P2003",
    });
    assert.equal(
      formatActionError(p2003Create, "Gagal menyimpan PO."),
      "Data rujukan tidak ditemukan atau tidak valid. Periksa pilihan data Anda lalu coba lagi."
    );

    const p2025 = Object.assign(new Error("Record not found"), { code: "P2025" });
    assert.equal(
      formatActionError(p2025),
      "Data tidak ditemukan. Muat ulang halaman lalu coba lagi."
    );

    const rawSqlLeak = new Error('SELECT * FROM "users" WHERE password_hash = $1');
    assert.equal(
      formatActionError(rawSqlLeak, "Terjadi gangguan sistem."),
      "Terjadi gangguan sistem."
    );
  });
});

describe("server validation schemas & safe URL guards", () => {
  it("memvalidasi isSafeHttpOrInternalUrl, isSafeAvatarUrl, dan isSafeInternalPath", () => {
    assert.equal(isSafeHttpOrInternalUrl("https://drive.google.com/file/d/123"), true);
    assert.equal(isSafeHttpOrInternalUrl("/api/files/r2_abc/download"), true);
    assert.equal(isSafeHttpOrInternalUrl("http://insecure.example.com/file.pdf"), false);
    assert.equal(isSafeHttpOrInternalUrl("javascript:alert(1)"), false);
    assert.equal(isSafeHttpOrInternalUrl("data:text/html,<script>alert(1)</script>"), false);

    assert.equal(isSafeAvatarUrl("https://api.dicebear.com/9.x/initials/svg?seed=WM"), true);
    assert.equal(isSafeAvatarUrl("data:image/png;base64,iVBORw0KGgo="), true);
    assert.equal(isSafeAvatarUrl("https://evil.example.com/avatar.png"), false);
    assert.equal(isSafeAvatarUrl("data:image/svg+xml;base64,PHN2Zz4="), false);

    assert.equal(isSafeInternalPath("/workspace/prj-1/afce"), true);
    assert.equal(isSafeInternalPath("//evil.example.com"), false);
    assert.equal(isSafeInternalPath("https://evil.example.com"), false);
  });

  it("membatasi komentar, status AFCE awal, dan payload SaveWmSummaryRowSchema", () => {
    const emptyComment = AddCommentSchema.safeParse({ projectId: "prj-1", content: "   " });
    assert.equal(emptyComment.success, false);

    const tooManyMentions = AddCommentSchema.safeParse({
      projectId: "prj-1",
      content: "Tinjau progres mingguan",
      mentionedUserIds: Array.from({ length: 21 }, (_, idx) => `u-${idx}`),
    });
    assert.equal(tooManyMentions.success, false);

    const validComment = AddCommentSchema.safeParse({
      projectId: "prj-1",
      content: "Progress drainase sudah 50%",
      mentionedUserIds: ["u-1", "u-2"],
    });
    assert.equal(validComment.success, true);

    const directApprovedAfce = CreateAfceSchema.safeParse({
      projectId: "prj-1",
      afceNumber: "AFCE-2026-001",
      value: 100_000_000,
      status: "Approved",
    });
    assert.equal(directApprovedAfce.success, false);

    const negativeUnitSummary = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-1",
      workItemId: "wi-1",
      workItemUpdates: { unitCount: -1 },
    });
    assert.equal(negativeUnitSummary.success, false);

    const validSummary = SaveWmSummaryRowSchema.safeParse({
      projectId: "prj-1",
      workItemId: "wi-1",
      workItemUpdates: {
        unitCount: 12.5,
        unitLabel: "m3",
        monthlyRiskStatus: "On Track",
        reportNotes: "Material dalam pengiriman",
      },
      prId: "pr-1",
      prUpdates: { poDeadlineDate: "2026-12-20" },
      poId: "po-1",
      poUpdates: { materialDeadlineDate: "2026-12-28" },
    });
    assert.equal(validSummary.success, true);

    const invalidWeeklyVol = SaveWeeklyOutlookRowSchema.safeParse({
      projectId: "prj-1",
      reportVolume: -5,
    });
    assert.equal(invalidWeeklyVol.success, false);

    const validWeekly = SaveWeeklyOutlookRowSchema.safeParse({
      projectId: "prj-1",
      weeklyOutlook: "Potensi Carry Forward",
      reportUom: "Meter",
      reportVolume: 1200,
      needsAttention: true,
      weeklyIssue: "Muka air sungai masih tinggi",
      correctiveAction: "Reschedule pemasangan W1 Desember\nMonitor ketinggian air harian",
      reportNotes: "Sisa 2 unit belum terpasang",
    });
    assert.equal(validWeekly.success, true);

    // Validasi domain eksak Google Drive untuk GOOGLE_DRIVE_LINK
    const spoofedDriveAttachment = AddAttachmentSchema.safeParse({
      projectId: "prj-1",
      source: "GOOGLE_DRIVE_LINK",
      fileName: "dokumen.pdf",
      fileUrl: "https://evil.example/drive.google.com/file/d/123",
    });
    assert.equal(spoofedDriveAttachment.success, false);

    const validDriveAttachment = AddAttachmentSchema.safeParse({
      projectId: "prj-1",
      source: "GOOGLE_DRIVE_LINK",
      fileName: "dokumen.pdf",
      fileUrl: "https://drive.google.com/file/d/1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW/view",
    });
    assert.equal(validDriveAttachment.success, true);

    const spoofedCommentDriveAtt = AddCommentSchema.safeParse({
      projectId: "prj-1",
      content: "Lampiran tautan",
      attachments: [
        {
          source: "GOOGLE_DRIVE_LINK",
          fileName: "dok.pdf",
          fileUrl: "https://phishing.example.com/file",
        },
      ],
    });
    assert.equal(spoofedCommentDriveAtt.success, false);

    // Validasi panjang kata sandi min(8).max(72)
    const shortPassUser = CreateUserSchema.safeParse({
      name: "Budi Santoso",
      email: "budi@sawit.co.id",
      password: "1234567",
    });
    assert.equal(shortPassUser.success, false);

    const tooLongPass = "a".repeat(73);
    const longPassChange = ChangePasswordSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: tooLongPass,
      confirmPassword: tooLongPass,
    });
    assert.equal(longPassChange.success, false);

    const validPassChange = ChangePasswordSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: "PasswordBaru123!",
      confirmPassword: "PasswordBaru123!",
    });
    assert.equal(validPassChange.success, true);
  });
});

describe("rbac matrix edge cases: multi-location company fallback & PIC owner fallback", () => {
  const locMap = new Map<string, string>([
    ["loc-a1", "comp-a"],
    ["loc-b1", "comp-b"],
  ]);

  const picA = { id: "u-pic-a", role: "PIC", assignedCompanyIds: ["comp-a"] };
  const approverA = { id: "u-app-a", role: "APPROVER", assignedCompanyIds: ["comp-a"] };
  const viewerA = { id: "u-view-a", role: "VIEWER", assignedCompanyIds: ["comp-a"] };
  const projectMultiLoc = {
    picId: null,
    createdById: "u-pic-a",
    locationIds: ["loc-a1"],
  };

  it("mengenali createdById sebagai pemilik cadangan saat picId kosong pada proyek multi-lokasi", () => {
    assert.equal(canViewProject(picA, projectMultiLoc, locMap), true);
    assert.equal(canManageProject(picA, projectMultiLoc, locMap), true);
    assert.equal(canApproveProject(picA, projectMultiLoc, locMap), true);

    assert.equal(canViewProject(approverA, projectMultiLoc, locMap), true);
    assert.equal(canManageProject(approverA, projectMultiLoc, locMap), false);
    assert.equal(canApproveProject(approverA, projectMultiLoc, locMap), true);

    assert.equal(canViewProject(viewerA, projectMultiLoc, locMap), true);
    assert.equal(canManageProject(viewerA, projectMultiLoc, locMap), false);
    assert.equal(canApproveProject(viewerA, projectMultiLoc, locMap), false);

    assert.equal(canViewProject(picA, { picId: "u-pic-a", locationIds: ["loc-b1"] }, locMap), false);
  });
});
