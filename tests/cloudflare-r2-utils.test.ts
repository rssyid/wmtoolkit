import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractStorageFileId, isR2FileId } from "@/lib/storage-utils";
import {
  buildR2ObjectKey,
  decodeR2FileId,
  encodeR2FileId,
  formatFileSizeLabel,
  formatR2Error,
} from "@/server/cloudflare-r2";

describe("storage-utils: R2 & Google Drive ID extraction", () => {
  it("mengenali ID berprefiks r2_ dan membedakannya dari Google Drive ID", () => {
    const encoded = encodeR2FileId("projects/PRJ-2026-001/1700000000-abc123-bast.pdf");
    assert.equal(isR2FileId(encoded), true);
    assert.equal(isR2FileId("1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW"), false);
    assert.equal(isR2FileId("r2_abc"), false);
  });

  it("mengekstrak ID penyimpanan dari ID R2, jalur /api/files, dan URL Google Drive", () => {
    const r2Id = encodeR2FileId("projects/PRJ-01/123-abc-foto.webp");
    assert.equal(extractStorageFileId(r2Id), r2Id);
    assert.equal(
      extractStorageFileId(`/api/files/${r2Id}/preview?name=foto.webp`),
      r2Id
    );
    assert.equal(
      extractStorageFileId(`/api/files/${r2Id}/download?name=foto.webp`),
      r2Id
    );

    const driveId = "1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW";
    assert.equal(extractStorageFileId(driveId), driveId);
    assert.equal(
      extractStorageFileId(`https://drive.google.com/file/d/${driveId}/view`),
      driveId
    );
    assert.equal(
      extractStorageFileId(`https://drive.google.com/drive/folders/${driveId}`),
      driveId
    );
    assert.equal(extractStorageFileId(""), null);
  });
});

describe("cloudflare-r2 helpers", () => {
  it("melakukan encode/decode objectKey R2 dan menolak path traversal", () => {
    const key = "projects/PRJ-2026-002/1733190000000-12ab34cd-BAST_Final.pdf";
    const fileId = encodeR2FileId(key);
    assert.equal(decodeR2FileId(fileId), key);

    const traversalId = `r2_${Buffer.from("projects/../secret.txt", "utf8").toString("base64url")}`;
    assert.equal(decodeR2FileId(traversalId), null);

    const rootSlashId = `r2_${Buffer.from("/etc/passwd", "utf8").toString("base64url")}`;
    assert.equal(decodeR2FileId(rootSlashId), null);

    assert.equal(decodeR2FileId("1A2b3C4d5E6f7G8h9I0jKLMNOPQRSTUVW"), null);
  });

  it("membentuk objectKey rapi dengan sanitasi karakter dan prefiks proyek", () => {
    const key = buildR2ObjectKey({
      fileName: "Berita Acara (BAST) #01/2026.pdf",
      projectCode: "PRJ/2026 001",
      timestamp: 1733190000000,
      nonce: "deadbeef",
    });
    assert.equal(
      key,
      "projects/PRJ-2026-001/1733190000000-deadbeef-Berita-Acara-BAST-01-2026.pdf"
    );

    const fallbackKey = buildR2ObjectKey({
      fileName: "lampiran.dwg",
      timestamp: 1733190000000,
      nonce: "cafe0001",
    });
    assert.equal(fallbackKey, "projects/umum/1733190000000-cafe0001-lampiran.dwg");
  });

  it("memformat label ukuran berkas dan menerjemahkan galat Cloudflare R2", () => {
    assert.equal(formatFileSizeLabel(512), "1 KB");
    assert.equal(formatFileSizeLabel(2 * 1024 * 1024), "2.0 MB");

    assert.match(
      formatR2Error({ name: "NoSuchBucket", message: "The specified bucket does not exist" }),
      /R2_BUCKET_NAME/
    );
    assert.match(
      formatR2Error({
        name: "AccessDenied",
        $metadata: { httpStatusCode: 403 },
        message: "Access Denied",
      }),
      /R2_ACCESS_KEY_ID/
    );
    assert.match(
      formatR2Error({ name: "NoSuchKey", $metadata: { httpStatusCode: 404 }, message: "Not Found" }),
      /tidak ditemukan/i
    );
    assert.match(
      formatR2Error(new Error("getaddrinfo ENOTFOUND abc.r2.cloudflarestorage.com")),
      /endpoint Cloudflare R2/i
    );
  });
});
