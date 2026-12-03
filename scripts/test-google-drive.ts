import "dotenv/config";
import {
  checkGoogleDriveConnection,
  cleanEnvValue,
  deleteFileFromGoogleDrive,
  getActiveGoogleDriveAuthMode,
  isGoogleDriveAuthError,
  resolveGoogleDriveFolderId,
  uploadFileToGoogleDrive,
} from "../src/server/google-drive";

async function main() {
  console.log("[CHECK] Memeriksa konfigurasi Google Drive API...");

  const email = cleanEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const key = cleanEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
  const clientId = cleanEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  const refreshToken = cleanEnvValue(process.env.GOOGLE_REFRESH_TOKEN);
  const folderId = resolveGoogleDriveFolderId();
  const activeMode = getActiveGoogleDriveAuthMode();

  console.log(`[ENV] GOOGLE_CLIENT_ID: ${clientId ? "SET" : "MISSING"}`);
  console.log(`[ENV] GOOGLE_CLIENT_SECRET: ${clientSecret ? "SET" : "MISSING"}`);
  console.log(`[ENV] GOOGLE_REFRESH_TOKEN: ${refreshToken ? "SET" : "MISSING"}`);
  console.log(`[ENV] GOOGLE_SERVICE_ACCOUNT_EMAIL: ${email ? "SET" : "MISSING"}`);
  console.log(`[ENV] GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: ${key ? "SET" : "MISSING"}`);
  console.log(`[ENV] GOOGLE_DRIVE_FOLDER_ID: ${folderId || "(Root Folder)"}`);

  if (!activeMode) {
    console.log("[INFO] Kredensial Google Drive belum diatur di .env (OAuth 2.0 atau Service Account).");
    console.log("[DOC] Ikuti panduan lengkap di: docs/GOOGLE-DRIVE-SETUP.md untuk mengaktifkan koneksi riil.");
    process.exitCode = 1;
    return;
  }

  console.log(
    `-> Mode aktif: ${
      activeMode === "oauth2"
        ? "OAuth 2.0 User Delegation (Kuota Akun Google Drive)"
        : "Service Account Server-to-Server (Shared Drive)"
    }`
  );

  try {
    console.log("\n[STEP 1/3] Memeriksa autentikasi akun & akses folder target...");
    const diag = await checkGoogleDriveConnection(folderId);
    console.log(`[PASS] Terautentikasi sebagai: ${diag.accountEmail || diag.accountName || "-"}`);
    if (diag.targetFolderId) {
      console.log(
        `[PASS] Folder target terbaca: "${diag.targetFolderName || diag.targetFolderId}" (trashed=${String(
          diag.targetFolderTrashed
        )}, canAddChildren=${String(diag.canAddChildren)})`
      );
      if (diag.targetFolderTrashed) {
        throw new Error("Folder target berada di Sampah (Trash) Google Drive.");
      }
      if (diag.canAddChildren === false) {
        throw new Error("Akun Google Drive tidak memiliki izin menambahkan berkas ke folder target.");
      }
    }

    console.log("\n[STEP 2/3] Menguji unggah berkas sementara...");
    const dummyContent = Buffer.from(
      "File uji coba koneksi Google Drive API dari WM-Toolkit pada " + new Date().toISOString()
    );
    const result = await uploadFileToGoogleDrive({
      buffer: dummyContent,
      fileName: `test_wm_toolkit_${Date.now()}.txt`,
      mimeType: "text/plain",
      folderId,
    });

    if (!result.fileId) {
      throw new Error("Google Drive tidak mengembalikan File ID setelah unggah.");
    }

    console.log(`[PASS] Unggah uji berhasil! File ID: ${result.fileId}`);
    console.log(`Link Berkas: ${result.webViewLink}`);

    console.log("\n[STEP 3/3] Membersihkan berkas uji sementara...");
    await deleteFileFromGoogleDrive(result.fileId);
    console.log("[PASS] SEMUA PEMERIKSAAN KONEKSI & UPLOAD GOOGLE DRIVE BERHASIL.");
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error ?? "Kesalahan tidak diketahui");
    console.error("\n[FAIL] Pemeriksaan Google Drive gagal:", msg);

    if (isGoogleDriveAuthError(error) || msg.includes("invalid_grant")) {
      console.error("\n[DIAGNOSIS] Refresh token OAuth 2.0 tidak berlaku (kedaluwarsa atau dicabut).");
      console.error("Langkah perbaikan:");
      console.error("1. Buka Google Cloud Console > APIs & Services > OAuth consent screen.");
      console.error("2. Klik PUBLISH APP agar status menjadi 'In production' (mencegah token hangus tiap 7 hari).");
      console.error("3. Jalankan: pnpm exec tsx scripts/get-google-refresh-token.ts");
      console.error("4. Perbarui GOOGLE_REFRESH_TOKEN di .env lokal dan di Environment Variables Vercel, lalu redeploy.");
    }

    process.exitCode = 1;
  }
}

main();
