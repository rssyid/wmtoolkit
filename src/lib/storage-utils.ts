/** Prefiks pengenal berkas yang tersimpan di Cloudflare R2. */
export const R2_FILE_ID_PREFIX = "r2_";

/** Memeriksa apakah ID berkas merupakan pengenal Cloudflare R2 berprefiks r2_. */
export function isR2FileId(value?: string | null): boolean {
  if (!value) return false;
  return /^r2_[A-Za-z0-9_-]{8,}$/.test(value.trim());
}

const ALLOWED_GOOGLE_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);

/** Memeriksa apakah string merupakan URL HTTPS valid milik Google Drive atau Google Docs. */
export function isGoogleDriveUrl(input?: string | null): boolean {
  if (!input) return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    return ALLOWED_GOOGLE_DRIVE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Mengekstrak ID berkas penyimpanan (Cloudflare R2 `r2_...` atau Google Drive ID)
 * dari ID mentah, jalur internal `/api/files/...`, maupun URL Google Drive.
 */
export function extractStorageFileId(input?: string | null): string | null {
  if (!input) return null;
  const str = input.trim();
  if (!str) return null;

  if (isR2FileId(str)) {
    return str;
  }

  const internalApiMatch = str.match(
    /\/api\/files\/([a-zA-Z0-9_-]+)(?:\/(?:preview|download))?/
  );
  if (internalApiMatch?.[1]) {
    return internalApiMatch[1];
  }

  if (/^[a-zA-Z0-9_-]{25,50}$/.test(str)) {
    return str;
  }

  const fileDMatch = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch?.[1]) {
    return fileDMatch[1];
  }

  const idParamMatch = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1]) {
    return idParamMatch[1];
  }

  const folderMatch = str.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) {
    return folderMatch[1];
  }

  return null;
}
