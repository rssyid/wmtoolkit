import { extractStorageFileId, isR2FileId } from "@/lib/storage-utils";
import {
  deleteFileFromR2,
  downloadFileFromR2,
  isR2Configured,
} from "@/server/cloudflare-r2";
import { cleanEnvValue, isGoogleDriveEnvConfigured } from "@/server/env-utils";

export type StorageProvider = "r2" | "google_drive";

export { extractStorageFileId, isR2FileId };

/** Menentukan penyedia penyimpanan aktif dengan prioritas Cloudflare R2 lalu Google Drive. */
export function getActiveStorageProvider(): StorageProvider | null {
  const override = cleanEnvValue(process.env.STORAGE_PROVIDER)?.toLowerCase();
  if (override === "r2" && isR2Configured()) return "r2";
  if (override === "google_drive" && isGoogleDriveEnvConfigured()) return "google_drive";

  if (isR2Configured()) return "r2";
  if (isGoogleDriveEnvConfigured()) return "google_drive";
  return null;
}

export function isStorageConfigured(): boolean {
  return Boolean(getActiveStorageProvider());
}

/** Mengunduh stream berkas dari Cloudflare R2 atau Google Drive berdasarkan ID berkas. */
export async function downloadFileFromStorage(fileId: string): Promise<{
  stream: NodeJS.ReadableStream;
  name: string;
  mimeType: string;
  size?: number;
  etag?: string;
} | null> {
  if (isR2FileId(fileId)) {
    return downloadFileFromR2(fileId);
  }
  const { downloadFileFromGoogleDrive } = await import("@/server/google-drive");
  return downloadFileFromGoogleDrive(fileId);
}

/** Menghapus berkas dari Cloudflare R2 atau Google Drive berdasarkan ID berkas. */
export async function deleteFileFromStorage(fileId: string): Promise<void> {
  if (isR2FileId(fileId)) {
    await deleteFileFromR2(fileId);
    return;
  }
  const { deleteFileFromGoogleDrive } = await import("@/server/google-drive");
  await deleteFileFromGoogleDrive(fileId);
}
