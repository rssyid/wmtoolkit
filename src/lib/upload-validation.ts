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

/** Pemetaan ketat ekstensi ke daftar tipe MIME yang sah. */
export const EXTENSION_MIME_MAP: Record<string, Set<string>> = {
  pdf: new Set(["application/pdf", "application/x-pdf"]),
  png: new Set(["image/png"]),
  jpg: new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
  jpeg: new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
  webp: new Set(["image/webp"]),
  doc: new Set(["application/msword"]),
  docx: new Set(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
  xls: new Set(["application/vnd.ms-excel"]),
  xlsx: new Set(["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
  csv: new Set(["text/csv", "application/csv", "text/x-csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel"]),
  txt: new Set(["text/plain"]),
  dwg: new Set(["application/acad", "application/x-autocad", "application/dwg", "image/vnd.dwg", "image/x-dwg", "application/octet-stream"]),
};

export const CANONICAL_MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  dwg: "application/acad",
};

/** Menormalkan tipe MIME berdasarkan ekstensi agar selalu kanonik dan aman untuk presigned URL. */
export function resolveCanonicalUploadMimeType(fileName: string, rawMimeType?: string | null): string {
  const ext = extractFileExtension(fileName);
  const canonical = CANONICAL_MIME_BY_EXTENSION[ext];
  if (canonical) return canonical;
  const normalized = normalizeMimeType(rawMimeType);
  return normalized || "application/octet-stream";
}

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
  const allowedMimesForExt = EXTENSION_MIME_MAP[ext];
  const mimeAllowed =
    !normalizedMime ||
    (Boolean(allowedMimesForExt) && allowedMimesForExt.has(normalizedMime));

  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext) || !mimeAllowed) {
    return {
      valid: false,
      error: "Tipe berkas tidak diizinkan atau tidak cocok dengan ekstensinya. Gunakan PDF, gambar (PNG/JPG/WebP), Word, Excel, CSV, TXT, atau DWG.",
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

/**
 * Memeriksa magic bytes berkas pada server upload untuk mencegah spoofing tipe berkas berbahaya
 * (seperti HTML/SVG/EXE yang menyamar sebagai PDF atau gambar).
 */
export function validateUploadMagicBytes(
  fileName: string,
  buffer: Uint8Array
): UploadFileValidationResult {
  const ext = extractFileExtension(fileName);
  if (buffer.length === 0) {
    return { valid: false, error: "Berkas kosong tidak dapat diunggah." };
  }

  if (ext === "pdf") {
    const head = Buffer.from(buffer.subarray(0, 16)).toString("latin1");
    if (!head.includes("%PDF-")) {
      return { valid: false, error: "Konten berkas PDF tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "png") {
    if (
      buffer.length < 8 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      return { valid: false, error: "Konten gambar PNG tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "jpg" || ext === "jpeg") {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return { valid: false, error: "Konten gambar JPEG tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "webp") {
    const riff = Buffer.from(buffer.subarray(0, 4)).toString("latin1");
    const webp = Buffer.from(buffer.subarray(8, 12)).toString("latin1");
    if (buffer.length < 12 || riff !== "RIFF" || webp !== "WEBP") {
      return { valid: false, error: "Konten gambar WebP tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "docx" || ext === "xlsx") {
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06);
    if (!isZip) {
      return { valid: false, error: "Konten dokumen Office OpenXML tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "doc" || ext === "xls") {
    const isOle2 =
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;
    const isZip =
      buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isOle2 && !isZip) {
      return { valid: false, error: "Konten dokumen Office lama tidak valid." };
    }
    return { valid: true };
  }

  if (ext === "csv" || ext === "txt") {
    const sample = buffer.subarray(0, Math.min(512, buffer.length));
    for (let i = 0; i < sample.length; i += 1) {
      if (sample[i] === 0x00) {
        return { valid: false, error: "Konten berkas teks tidak valid." };
      }
    }
    return { valid: true };
  }

  if (ext === "dwg") {
    if (buffer.length < 6) {
      return { valid: false, error: "Konten berkas gambar teknik DWG tidak valid." };
    }
    const signature = Buffer.from(buffer.subarray(0, 4)).toString("latin1");
    if (signature !== "AC10") {
      return { valid: false, error: "Konten berkas gambar teknik DWG tidak valid." };
    }
    return { valid: true };
  }

  return { valid: true };
}
