import "dotenv/config";
import {
  checkR2Connection,
  createR2PresignedUpload,
  deleteFileFromR2,
  downloadFileFromR2,
  isR2Configured,
} from "../src/server/cloudflare-r2";
import { cleanEnvValue } from "../src/server/google-drive";

async function main() {
  console.log("[CHECK] Memeriksa konfigurasi Cloudflare R2...");

  const accountId = cleanEnvValue(process.env.R2_ACCOUNT_ID);
  const accessKeyId = cleanEnvValue(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnvValue(process.env.R2_SECRET_ACCESS_KEY);
  const bucketName = cleanEnvValue(process.env.R2_BUCKET_NAME);

  console.log(`[ENV] R2_ACCOUNT_ID: ${accountId ? "SET" : "MISSING"}`);
  console.log(`[ENV] R2_ACCESS_KEY_ID: ${accessKeyId ? "SET" : "MISSING"}`);
  console.log(`[ENV] R2_SECRET_ACCESS_KEY: ${secretAccessKey ? "SET" : "MISSING"}`);
  console.log(`[ENV] R2_BUCKET_NAME: ${bucketName || "<MISSING>"}`);

  if (!isR2Configured()) {
    console.log(
      "\n[INFO] Kredensial Cloudflare R2 belum lengkap di file .env."
    );
    console.log(
      "[DOC] Ikuti panduan lengkap di: docs/CLOUDFLARE-R2-SETUP.md untuk mengaktifkan Cloudflare R2."
    );
    process.exitCode = 1;
    return;
  }

  let uploadedFileId: string | null = null;

  try {
    console.log("\n[STEP 1/4] Memeriksa koneksi ke bucket Cloudflare R2...");
    const diag = await checkR2Connection();
    console.log(
      `[PASS] Terhubung ke bucket "${diag.bucketName}" (${diag.endpoint}).`
    );

    console.log("\n[STEP 2/4] Membuat Presigned PUT URL & mengunggah berkas uji...");
    const payloadText = `Uji coba koneksi Cloudflare R2 WM-Toolkit pada ${new Date().toISOString()}`;
    const payloadBuffer = Buffer.from(payloadText, "utf8");
    const presigned = await createR2PresignedUpload({
      fileName: `test-r2-${Date.now()}.txt`,
      mimeType: "text/plain",
      size: payloadBuffer.length,
      projectCode: "TEST-R2",
    });

    const putRes = await fetch(presigned.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": presigned.mimeType,
      },
      body: payloadBuffer,
    });

    if (!putRes.ok) {
      const errBody = await putRes.text().catch(() => "");
      throw new Error(
        `Unggah Presigned PUT gagal (HTTP ${putRes.status}): ${errBody || putRes.statusText}`
      );
    }

    uploadedFileId = presigned.fileId;
    console.log(`[PASS] Unggah Presigned PUT berhasil! Object Key: ${presigned.objectKey}`);

    console.log("\n[STEP 3/4] Mengunduh kembali berkas uji untuk verifikasi isi...");
    const downloaded = await downloadFileFromR2(presigned.fileId);
    if (!downloaded) {
      throw new Error("Berkas tidak ditemukan saat diunduh kembali dari R2.");
    }

    const chunks: Buffer[] = [];
    for await (const chunk of downloaded.stream as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    const downloadedText = Buffer.concat(chunks).toString("utf8");
    if (downloadedText !== payloadText) {
      throw new Error("Isi berkas yang diunduh tidak cocok dengan berkas yang diunggah.");
    }
    console.log("[PASS] Verifikasi baca/unduh berkas R2 cocok 100%.");

    console.log("\n[STEP 4/4] Menghapus berkas uji sementara...");
    await deleteFileFromR2(presigned.fileId);
    uploadedFileId = null;
    console.log("[PASS] SEMUA PENGUJIAN CLOUDFLARE R2 BERHASIL.");
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error ?? "Galat tidak diketahui");
    console.error("\n[FAIL] Pengujian Cloudflare R2 gagal:", msg);
    if (uploadedFileId) {
      await deleteFileFromR2(uploadedFileId);
    }
    process.exitCode = 1;
  }
}

main();
