import "dotenv/config";
import { google } from "googleapis";
import { cleanEnvValue } from "../src/server/env-utils";

const SAFE_DRIVE_FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

async function main() {
  const clientId = cleanEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  const refreshToken = cleanEnvValue(process.env.GOOGLE_REFRESH_TOKEN);
  const folderId = cleanEnvValue(process.env.GOOGLE_DRIVE_FOLDER_ID);

  if (!clientId || !clientSecret || !refreshToken) {
    console.error(
      "Kredensial OAuth Google Drive belum lengkap (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN)."
    );
    process.exitCode = 1;
    return;
  }

  if (!folderId || !SAFE_DRIVE_FOLDER_ID_REGEX.test(folderId)) {
    console.error(
      "Nilai GOOGLE_DRIVE_FOLDER_ID kosong atau tidak valid. Pastikan hanya berisi ID folder Google Drive (huruf, angka, tanda hubung, atau garis bawah)."
    );
    process.exitCode = 1;
    return;
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  const drive = google.drive({ version: "v3", auth: oauth2Client });

  try {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "files(id, name, mimeType, webViewLink, size, createdTime)",
    });

    console.log(`\n[Drive] Berkas di Google Drive Folder [${folderId}]: ${res.data.files?.length || 0} berkas`);
    res.data.files?.forEach((f, idx) => {
      console.log(`${idx + 1}. [${f.name}]`);
      console.log(`   - ID: ${f.id}`);
      console.log(`   - Link: ${f.webViewLink}`);
      console.log(`   - Tipe: ${f.mimeType}`);
      console.log(`   - Waktu Buat: ${f.createdTime}`);
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Gagal memeriksa berkas Drive:", message);
    process.exitCode = 1;
  }
}

void main();
