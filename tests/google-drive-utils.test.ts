import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_UPLOAD_BYTES,
  extractFileExtension,
  normalizeMimeType,
  validateUploadFileMeta,
} from "@/lib/upload-validation";
import { parseUploadResponse } from "@/lib/upload-client";
import {
  cleanEnvValue,
  extractGoogleDriveFileId,
  formatGoogleDriveError,
  isGoogleDriveAuthError,
  normalizeServiceAccountKey,
  resolveGoogleDriveFolderId,
} from "@/server/google-drive";

describe("upload-validation", () => {
  it("menormalkan tipe MIME dengan parameter charset dan huruf besar", () => {
    assert.equal(normalizeMimeType("Text/CSV; charset=utf-8"), "text/csv");
    assert.equal(normalizeMimeType("  APPLICATION/PDF  "), "application/pdf");
    assert.equal(normalizeMimeType(undefined), "");
  });

  it("mengambil ekstensi berkas dalam huruf kecil tanpa titik", () => {
    assert.equal(extractFileExtension("BAST-01.PDF"), "pdf");
    assert.equal(extractFileExtension("site.plan.dwg"), "dwg");
    assert.equal(extractFileExtension("tanpa_ekstensi"), "");
  });

  it("menerima berbagai format proyek yang valid termasuk DWG, CSV charset, dan image/jpg", () => {
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "dokumen.pdf", mimeType: "application/pdf", size: 1024 }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "foto.jpg", mimeType: "image/jpg", size: 2048 }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "foto.jpeg", mimeType: "image/pjpeg", size: 2048 }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({
        fileName: "rab.csv",
        mimeType: "text/csv; charset=utf-8",
        size: 512,
      }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "gambar-ded.dwg", mimeType: "application/acad", size: 4096 }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "gambar-ded.dwg", mimeType: "image/vnd.dwg", size: 4096 }),
      { valid: true }
    );
    assert.deepEqual(
      validateUploadFileMeta({ fileName: "gambar-ded.dwg", mimeType: "", size: 4096 }),
      { valid: true }
    );
  });

  it("menolak ekstensi atau MIME terlarang, berkas kosong, dan berkas di atas 15 MB", () => {
    const exeRes = validateUploadFileMeta({
      fileName: "script.exe",
      mimeType: "application/x-msdownload",
      size: 1000,
    });
    assert.equal(exeRes.valid, false);

    const htmlRes = validateUploadFileMeta({
      fileName: "halaman.html",
      mimeType: "text/html",
      size: 1000,
    });
    assert.equal(htmlRes.valid, false);

    const emptyRes = validateUploadFileMeta({
      fileName: "kosong.pdf",
      mimeType: "application/pdf",
      size: 0,
    });
    assert.equal(emptyRes.valid, false);
    if (!emptyRes.valid) {
      assert.match(emptyRes.error, /kosong/i);
    }

    const oversizedRes = validateUploadFileMeta({
      fileName: "besar.pdf",
      mimeType: "application/pdf",
      size: MAX_UPLOAD_BYTES + 1,
    });
    assert.equal(oversizedRes.valid, false);
    if (!oversizedRes.valid) {
      assert.match(oversizedRes.error, /15 MB/);
    }
  });
});

describe("upload-client: parseUploadResponse", () => {
  it("mem-parsing respons JSON sukses HTTP 200", () => {
    const parsed = parseUploadResponse(
      200,
      JSON.stringify({
        success: true,
        data: {
          fileId: "1AbCdEfGhIjKlMnOpQrStUvWxYz",
          fileName: "bast.pdf",
          webViewLink: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view",
          mimeType: "application/pdf",
        },
      })
    );
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.data.fileId, "1AbCdEfGhIjKlMnOpQrStUvWxYz");
    }
  });

  it("meneruskan pesan galat JSON dari server untuk HTTP 400 dan 503", () => {
    const badReq = parseUploadResponse(
      400,
      JSON.stringify({ success: false, error: "Tipe berkas tidak diizinkan." })
    );
    assert.deepEqual(badReq, { ok: false, error: "Tipe berkas tidak diizinkan." });

    const driveUnavailable = parseUploadResponse(
      503,
      JSON.stringify({ success: false, error: "Token OAuth 2.0 kedaluwarsa." })
    );
    assert.deepEqual(driveUnavailable, { ok: false, error: "Token OAuth 2.0 kedaluwarsa." });
  });

  it("menangani respons non-JSON HTTP 413 dan 502 dengan pesan yang jelas", () => {
    const tooLarge = parseUploadResponse(413, "Request Entity Too Large");
    assert.equal(tooLarge.ok, false);
    if (!tooLarge.ok) {
      assert.match(tooLarge.error, /4,5 MB/);
    }

    const gatewayError = parseUploadResponse(502, "<html><body>Bad Gateway</body></html>");
    assert.equal(gatewayError.ok, false);
    if (!gatewayError.ok) {
      assert.match(gatewayError.error, /batas waktu|terputus/i);
    }
  });
});

describe("google-drive helpers", () => {
  it("membersihkan spasi, kutip pembungkus, dan newline literal pada kredensial", () => {
    assert.equal(cleanEnvValue('  "abc-123"  '), "abc-123");
    assert.equal(cleanEnvValue("  'xyz' "), "xyz");
    assert.equal(cleanEnvValue("   "), undefined);
    assert.equal(
      normalizeServiceAccountKey('"-----BEGIN KEY-----\\nabc\\n-----END KEY-----"'),
      "-----BEGIN KEY-----\nabc\n-----END KEY-----"
    );
  });

  it("mengekstrak dan menormalkan folder ID dari ID mentah maupun URL Google Drive", () => {
    const sampleId = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";
    assert.equal(extractGoogleDriveFileId(sampleId), sampleId);
    assert.equal(
      extractGoogleDriveFileId(`https://drive.google.com/drive/folders/${sampleId}?usp=sharing`),
      sampleId
    );
    assert.equal(
      extractGoogleDriveFileId(`https://drive.google.com/file/d/${sampleId}/view`),
      sampleId
    );

    const prevFolderEnv = process.env.GOOGLE_DRIVE_FOLDER_ID;
    try {
      process.env.GOOGLE_DRIVE_FOLDER_ID = `  "https://drive.google.com/drive/folders/${sampleId}"  `;
      assert.equal(resolveGoogleDriveFolderId(), sampleId);
      assert.equal(resolveGoogleDriveFolderId(`  ${sampleId}  `), sampleId);
    } finally {
      if (prevFolderEnv === undefined) {
        delete process.env.GOOGLE_DRIVE_FOLDER_ID;
      } else {
        process.env.GOOGLE_DRIVE_FOLDER_ID = prevFolderEnv;
      }
    }
  });

  it("mendeteksi dan menerjemahkan galat Google Drive API ke pesan Bahasa Indonesia", () => {
    const invalidGrantErr = {
      message: "invalid_grant",
      code: 400,
      response: { status: 400, data: { error: "invalid_grant", error_description: "Bad Request" } },
    };
    assert.equal(isGoogleDriveAuthError(invalidGrantErr), true);
    assert.match(formatGoogleDriveError(invalidGrantErr), /In production/);
    assert.match(formatGoogleDriveError(invalidGrantErr), /GOOGLE_REFRESH_TOKEN/);

    const invalidClientErr = {
      message: "unauthorized_client",
      response: { status: 401, data: { error: "unauthorized_client" } },
    };
    assert.equal(isGoogleDriveAuthError(invalidClientErr), true);
    assert.match(formatGoogleDriveError(invalidClientErr), /GOOGLE_CLIENT_ID/);

    const quotaErr = new Error("Service Accounts do not have storage quota.");
    assert.match(formatGoogleDriveError(quotaErr), /Service Account/);

    const notFoundErr = { message: "File not found: 123", code: 404 };
    assert.match(formatGoogleDriveError(notFoundErr), /GOOGLE_DRIVE_FOLDER_ID/);

    const forbiddenErr = { message: "Forbidden", code: 403 };
    assert.match(formatGoogleDriveError(forbiddenErr), /403/);
  });
});
