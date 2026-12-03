/** Batas ukuran berkas maksimum yang diterima endpoint /api/upload (15 MB). */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** Batas aman payload Serverless Function Vercel (4,5 MB). */
export const VERCEL_BODY_LIMIT_BYTES = 4.5 * 1024 * 1024;

/** Daftar ekstensi berkas yang diizinkan untuk diunggah ke Google Drive. */
export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "csv",
  "txt",
  "dwg",
]);

/** Daftar tipe MIME yang diizinkan, termasuk variasi umum browser, Windows, dan AutoCAD. */
export const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "application/x-pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "application/csv",
  "text/x-csv",
  "text/comma-separated-values",
  "text/plain",
  "application/acad",
  "application/x-autocad",
  "application/dwg",
  "image/vnd.dwg",
  "image/x-dwg",
  "application/octet-stream",
]);

/** Menormalkan tipe MIME dengan menghapus parameter tambahan (misal "; charset=utf-8"). */
export function normalizeMimeType(mime?: string | null): string {
  if (!mime) return "";
  return mime.split(";")[0]?.trim().toLowerCase() ?? "";
}

/** Mengambil ekstensi berkas dalam huruf kecil tanpa titik. */
export function extractFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return "";
  }
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export type UploadFileValidationResult =
  | { valid: true }
  | { valid: false; error: string };

/** Memvalidasi nama, ekstensi, tipe MIME, dan ukuran berkas sebelum diunggah. */
export function validateUploadFileMeta(input: {
  fileName: string;
  mimeType?: string | null;
  size: number;
}): UploadFileValidationResult {
  const cleanName = input.fileName.trim();
  if (!cleanName) {
    return {
      valid: false,
      error: "Tipe berkas tidak diizinkan. Gunakan PDF, gambar (PNG/JPG/WebP), Word, Excel, CSV, TXT, atau DWG.",
    };
  }

  const ext = extractFileExtension(cleanName);
  const normalizedMime = normalizeMimeType(input.mimeType);
  const mimeAllowed = !normalizedMime || ALLOWED_UPLOAD_MIMES.has(normalizedMime);

  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext) || !mimeAllowed) {
    return {
      valid: false,
      error: "Tipe berkas tidak diizinkan. Gunakan PDF, gambar (PNG/JPG/WebP), Word, Excel, CSV, TXT, atau DWG.",
    };
  }

  if (!Number.isFinite(input.size) || input.size <= 0) {
    return {
      valid: false,
      error: "Berkas kosong tidak dapat diunggah.",
    };
  }

  if (input.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: "Ukuran berkas melebihi batas maksimum 15 MB.",
    };
  }

  return { valid: true };
}
