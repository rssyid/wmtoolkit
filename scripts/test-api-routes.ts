/**
 * Skrip diagnostik manual untuk memverifikasi integrasi metadata dan streaming
 * download Google Drive API (getGoogleDriveFileMetadata dan downloadFileFromGoogleDrive).
 *
 * Catatan: skrip ini tidak menguji Next.js HTTP API routes secara langsung;
 * pengujian integrasi handler route API berada di tests/api-routes-integration.test.ts.
 */
import "dotenv/config";
import { downloadFileFromGoogleDrive, getGoogleDriveFileMetadata } from "../src/server/google-drive";

async function main() {
  console.log("[TEST] Menguji fungsi Google Drive dan download...");

  const testFileId = (process.argv[2] || process.env.TEST_GDRIVE_FILE_ID || "").trim();
  if (!testFileId) {
    console.error(
      "[INFO] ID berkas Google Drive belum diisi. Jalankan dengan salah satu cara berikut:\n" +
        "  1) Env var: $env:TEST_GDRIVE_FILE_ID=\"<GOOGLE_DRIVE_FILE_ID>\"; npx tsx scripts/test-api-routes.ts\n" +
        "  2) Argumen CLI: npx tsx scripts/test-api-routes.ts <GOOGLE_DRIVE_FILE_ID>"
    );
    process.exit(1);
  }

  console.log(`\n1. Menguji metadata berkas [${testFileId}]...`);
  const meta = await getGoogleDriveFileMetadata(testFileId);
  console.log("-> Metadata hasil:", {
    id: meta?.id,
    name: meta?.name,
    mimeType: meta?.mimeType,
    size: meta?.size,
    webViewLink: meta?.webViewLink,
  });

  console.log(`\n2. Menguji streaming download berkas [${testFileId}]...`);
  const download = await downloadFileFromGoogleDrive(testFileId);
  if (!download) {
    throw new Error("Gagal menginisialisasi streaming download dari Google Drive");
  }

  console.log("-> Download stream siap:", {
    name: download.name,
    mimeType: download.mimeType,
    size: download.size,
  });

  // Baca stream menjadi buffer untuk membuktikan data riil
  const chunks: Buffer[] = [];
  for await (const chunk of download.stream as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  const totalBuffer = Buffer.concat(chunks);
  console.log(`[PASS] Berhasil mengunduh media dari Google Drive: ${totalBuffer.length} bytes!`);
  console.log(`Header PDF awal: ${totalBuffer.slice(0, 8).toString("utf-8")}`);
}

main().catch((err) => {
  console.error("[FAIL] Test gagal:", err);
  process.exit(1);
});
