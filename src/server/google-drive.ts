import { google, drive_v3 } from "googleapis";
import { Readable } from "stream";

export interface UploadResult {
  fileId: string;
  fileName: string;
  webViewLink: string;
  webContentLink?: string;
  mimeType: string;
  fileSize?: string;
}

export class GoogleDriveError extends Error {
  statusCode: 503 | 500;
  code?: string;

  constructor(message: string, statusCode: 503 | 500 = 500, code?: string) {
    super(message);
    this.name = "GoogleDriveError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function cleanEnvValue(value?: string | null): string | undefined {
  if (!value) return undefined;
  let cleaned = value.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || undefined;
}

export function normalizeServiceAccountKey(rawKey?: string | null): string | undefined {
  const cleaned = cleanEnvValue(rawKey);
  if (!cleaned) return undefined;
  return cleaned.replace(/\\n/g, "\n");
}

export function extractGoogleDriveFileId(input?: string | null): string | null {
  if (!input) return null;
  const str = input.trim();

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

export function resolveGoogleDriveFolderId(folderId?: string | null): string | undefined {
  const raw = cleanEnvValue(folderId) ?? cleanEnvValue(process.env.GOOGLE_DRIVE_FOLDER_ID);
  if (!raw) return undefined;
  return extractGoogleDriveFileId(raw) || raw;
}

function getOAuthCredentials() {
  const clientId = cleanEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  const refreshToken = cleanEnvValue(process.env.GOOGLE_REFRESH_TOKEN);
  return {
    clientId,
    clientSecret,
    refreshToken,
    configured: Boolean(clientId && clientSecret && refreshToken),
  };
}

function getServiceAccountCredentials() {
  const serviceAccountEmail = cleanEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const privateKey = normalizeServiceAccountKey(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
  return {
    serviceAccountEmail,
    privateKey,
    configured: Boolean(serviceAccountEmail && privateKey),
  };
}

function createOAuth2Client(): drive_v3.Drive | null {
  const { clientId, clientSecret, refreshToken, configured } = getOAuthCredentials();
  if (configured && clientId && clientSecret && refreshToken) {
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    return google.drive({ version: "v3", auth: oauth2Client });
  }
  return null;
}

function createServiceAccountClient(): drive_v3.Drive | null {
  const { serviceAccountEmail, privateKey, configured } = getServiceAccountCredentials();
  if (configured && serviceAccountEmail && privateKey) {
    const auth = new google.auth.JWT({
      email: serviceAccountEmail,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/drive"],
    });
    return google.drive({ version: "v3", auth });
  }
  return null;
}

export function isGoogleDriveConfigured(): boolean {
  return getOAuthCredentials().configured || getServiceAccountCredentials().configured;
}

export function getActiveGoogleDriveAuthMode(
  preferredMode?: "oauth2" | "service_account"
): "oauth2" | "service_account" | null {
  const hasOAuth = getOAuthCredentials().configured;
  const hasServiceAccount = getServiceAccountCredentials().configured;

  if (preferredMode === "oauth2" && hasOAuth) return "oauth2";
  if (preferredMode === "service_account" && hasServiceAccount) return "service_account";

  const authModeEnv = cleanEnvValue(process.env.GOOGLE_DRIVE_AUTH_MODE)?.toLowerCase();
  if (authModeEnv === "service_account" && hasServiceAccount) return "service_account";
  if (authModeEnv === "oauth2" && hasOAuth) return "oauth2";

  if (hasOAuth) return "oauth2";
  if (hasServiceAccount) return "service_account";

  return null;
}

/** Memprioritaskan OAuth2 untuk akun Drive pribadi karena Service Account tidak memiliki kuota di "Drive Saya". */
export function getGoogleDriveClient(preferredMode?: "oauth2" | "service_account"): drive_v3.Drive | null {
  const mode = getActiveGoogleDriveAuthMode(preferredMode);
  if (mode === "oauth2") return createOAuth2Client();
  if (mode === "service_account") return createServiceAccountClient();
  return null;
}

export interface DriveFolderInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

const FOLDER_CACHE_TTL_MS = 10 * 60 * 1000;
const folderCache = new Map<string, { info: DriveFolderInfo; expiresAt: number }>();
const pendingFolderCreations = new Map<string, Promise<DriveFolderInfo>>();

export interface GoogleApiErrorDetails {
  message: string;
  code?: number;
  apiError?: string;
  reason?: string;
}

export function extractGoogleApiErrorDetails(error: unknown): GoogleApiErrorDetails {
  const errObj = (error && typeof error === "object" ? error : {}) as {
    message?: unknown;
    code?: unknown;
    status?: unknown;
    response?: {
      status?: unknown;
      data?: {
        error?: unknown;
        error_description?: unknown;
      };
    };
    errors?: Array<{ reason?: unknown; message?: unknown }>;
  };

  const rawMessage =
    typeof errObj.message === "string" ? errObj.message : String(error ?? "");
  const numericCode =
    typeof errObj.response?.status === "number"
      ? errObj.response.status
      : typeof errObj.status === "number"
        ? errObj.status
        : typeof errObj.code === "number"
          ? errObj.code
          : undefined;
  const responseError = errObj.response?.data?.error;
  const apiError =
    typeof responseError === "string"
      ? responseError
      : responseError &&
          typeof responseError === "object" &&
          "message" in responseError &&
          typeof (responseError as { message?: unknown }).message === "string"
        ? (responseError as { message: string }).message
        : undefined;
  const reason =
    typeof errObj.errors?.[0]?.reason === "string" ? errObj.errors[0].reason : undefined;

  return {
    message: rawMessage,
    code: numericCode,
    apiError,
    reason,
  };
}

function isServiceAccountQuotaError(error: unknown): boolean {
  const { message, reason } = extractGoogleApiErrorDetails(error);
  return (
    message.includes("storage quota") ||
    message.includes("Service Accounts do not have storage quota") ||
    reason === "storageQuotaExceeded"
  );
}

export function isGoogleDriveAuthError(error: unknown): boolean {
  const { message, code, apiError, reason } = extractGoogleApiErrorDetails(error);
  const combined = `${message} ${apiError ?? ""} ${reason ?? ""}`.toLowerCase();
  return (
    code === 401 ||
    combined.includes("invalid_grant") ||
    combined.includes("invalid_client") ||
    combined.includes("unauthorized_client") ||
    combined.includes("invalid_rapt") ||
    combined.includes("autherror")
  );
}

export function formatGoogleDriveError(
  error: unknown,
  actionContext = "mengakses Google Drive"
): string {
  const details = extractGoogleApiErrorDetails(error);
  const combined = `${details.message} ${details.apiError ?? ""} ${details.reason ?? ""}`.toLowerCase();

  if (combined.includes("invalid_grant") || combined.includes("invalid_rapt")) {
    return "Token OAuth 2.0 Google Drive telah kedaluwarsa atau dicabut (invalid_grant). Pastikan status OAuth Consent Screen di Google Cloud Console sudah 'In production' (bukan Testing 7 hari), lalu perbarui GOOGLE_REFRESH_TOKEN.";
  }

  if (combined.includes("invalid_client") || combined.includes("unauthorized_client")) {
    return "Kredensial OAuth 2.0 Google Drive (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) tidak valid. Periksa kembali konfigurasi server.";
  }

  if (isServiceAccountQuotaError(error)) {
    return "Google Drive menolak unggahan karena Service Account tidak memiliki kuota penyimpanan di Drive pribadi. Gunakan Shared Drive atau OAuth 2.0.";
  }

  if (details.code === 404 || combined.includes("file not found") || details.reason === "notFound") {
    return "Folder tujuan Google Drive tidak ditemukan atau belum dibagikan ke akun Google Drive yang terkonfigurasi. Periksa GOOGLE_DRIVE_FOLDER_ID.";
  }

  if (
    details.code === 403 ||
    combined.includes("accessnotconfigured") ||
    combined.includes("insufficientfilepermissions") ||
    combined.includes("forbidden")
  ) {
    return "Akses ke Google Drive API ditolak (403). Pastikan Google Drive API aktif di Google Cloud Console dan akun memiliki izin Editor pada folder tujuan.";
  }

  const msg = details.message || "Kesalahan API Google Drive";
  return `Gagal ${actionContext}: ${msg}`;
}

function classifyGoogleDriveStatus(error: unknown): 503 | 500 {
  const details = extractGoogleApiErrorDetails(error);
  if (
    isGoogleDriveAuthError(error) ||
    isServiceAccountQuotaError(error) ||
    details.code === 403 ||
    details.code === 404
  ) {
    return 503;
  }
  return 500;
}

async function runWithDriveFallback<T>(
  operation: (driveClient: drive_v3.Drive) => Promise<T>,
  actionContext: string
): Promise<T> {
  const activeMode = getActiveGoogleDriveAuthMode();
  const primaryClient = getGoogleDriveClient();
  if (!primaryClient || !activeMode) {
    throw new GoogleDriveError(
      "Integrasi Google Drive belum dikonfigurasi pada server. Hubungi administrator untuk melengkapi kredensial.",
      503
    );
  }

  try {
    return await operation(primaryClient);
  } catch (error: unknown) {
    const hasOAuth = getOAuthCredentials().configured;
    const hasServiceAccount = getServiceAccountCredentials().configured;

    if (activeMode === "service_account" && isServiceAccountQuotaError(error) && hasOAuth) {
      const oauthDrive = createOAuth2Client();
      if (oauthDrive) {
        try {
          return await operation(oauthDrive);
        } catch (fallbackErr: unknown) {
          throw new GoogleDriveError(
            formatGoogleDriveError(fallbackErr, actionContext),
            classifyGoogleDriveStatus(fallbackErr)
          );
        }
      }
    }

    if (activeMode === "oauth2" && isGoogleDriveAuthError(error) && hasServiceAccount) {
      const saDrive = createServiceAccountClient();
      if (saDrive) {
        try {
          return await operation(saDrive);
        } catch (fallbackErr: unknown) {
          throw new GoogleDriveError(
            formatGoogleDriveError(fallbackErr, actionContext),
            classifyGoogleDriveStatus(fallbackErr)
          );
        }
      }
    }

    if (error instanceof GoogleDriveError) {
      throw error;
    }

    throw new GoogleDriveError(
      formatGoogleDriveError(error, actionContext),
      classifyGoogleDriveStatus(error),
      extractGoogleApiErrorDetails(error).apiError
    );
  }
}

export async function getOrCreateGoogleDriveFolder({
  folderName,
  parentFolderId,
}: {
  folderName: string;
  parentFolderId?: string;
}): Promise<DriveFolderInfo> {
  if (!isGoogleDriveConfigured()) {
    throw new GoogleDriveError(
      "Integrasi Google Drive belum dikonfigurasi pada server. Hubungi administrator untuk melengkapi kredensial.",
      503
    );
  }

  const targetParentId = resolveGoogleDriveFolderId(parentFolderId);
  const cacheKey = `${targetParentId || "root"}:${folderName.trim()}`;

  const cached = folderCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.info;
  }
  if (cached) {
    folderCache.delete(cacheKey);
  }

  const existingPending = pendingFolderCreations.get(cacheKey);
  if (existingPending) {
    return await existingPending;
  }

  const creationPromise = runWithDriveFallback(async (driveClient): Promise<DriveFolderInfo> => {
    const escapedName = folderName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    let query = `mimeType = 'application/vnd.google-apps.folder' and name = '${escapedName}' and trashed = false`;
    if (targetParentId) {
      query += ` and '${targetParentId}' in parents`;
    }

    const listRes = await driveClient.files.list({
      q: query,
      fields: "files(id, name, webViewLink)",
      spaces: "drive",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    const existingFolder = listRes.data.files?.[0];
    if (existingFolder?.id) {
      return {
        id: existingFolder.id,
        name: existingFolder.name || folderName,
        webViewLink:
          existingFolder.webViewLink ||
          `https://drive.google.com/drive/folders/${existingFolder.id}`,
      };
    }

    const createRes = await driveClient.files.create({
      requestBody: {
        name: folderName,
        mimeType: "application/vnd.google-apps.folder",
        parents: targetParentId ? [targetParentId] : undefined,
      },
      fields: "id, name, webViewLink",
      supportsAllDrives: true,
    });

    const newFolder = createRes.data;
    if (!newFolder.id) {
      throw new GoogleDriveError(
        `Google Drive gagal mengembalikan ID folder baru: "${folderName}".`,
        500
      );
    }

    return {
      id: newFolder.id,
      name: newFolder.name || folderName,
      webViewLink:
        newFolder.webViewLink || `https://drive.google.com/drive/folders/${newFolder.id}`,
    };
  }, "mengakses atau membuat folder Google Drive");

  pendingFolderCreations.set(cacheKey, creationPromise);

  try {
    const result = await creationPromise;
    folderCache.set(cacheKey, {
      info: result,
      expiresAt: Date.now() + FOLDER_CACHE_TTL_MS,
    });
    return result;
  } finally {
    pendingFolderCreations.delete(cacheKey);
  }
}

export async function uploadFileToGoogleDrive({
  buffer,
  fileName,
  mimeType,
  folderId,
}: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folderId?: string;
}): Promise<UploadResult> {
  if (!isGoogleDriveConfigured()) {
    throw new GoogleDriveError(
      "Integrasi Google Drive belum dikonfigurasi pada server. Berkas tidak dapat diunggah.",
      503
    );
  }

  const targetFolderId = resolveGoogleDriveFolderId(folderId);

  return runWithDriveFallback(async (driveClient): Promise<UploadResult> => {
    const stream = Readable.from(buffer);
    const res = await driveClient.files.create({
      requestBody: {
        name: fileName,
        parents: targetFolderId ? [targetFolderId] : undefined,
      },
      media: {
        mimeType: mimeType || "application/octet-stream",
        body: stream,
      },
      fields: "id, name, webViewLink, webContentLink, size, mimeType",
      supportsAllDrives: true,
    });

    const file = res.data;
    if (!file.id) {
      throw new GoogleDriveError("Google Drive tidak mengembalikan ID berkas.", 500);
    }

    const sizeKb = file.size
      ? Math.max(1, Math.round(Number(file.size) / 1024))
      : Math.max(1, Math.round(buffer.length / 1024));

    return {
      fileId: file.id,
      fileName: file.name || fileName,
      webViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
      webContentLink:
        file.webContentLink || `https://drive.google.com/uc?id=${file.id}&export=download`,
      mimeType: file.mimeType || mimeType,
      fileSize: sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
    };
  }, "mengunggah berkas ke Google Drive");
}

export interface DriveConnectionDiagnostic {
  authMode: "oauth2" | "service_account";
  accountEmail?: string;
  accountName?: string;
  storageLimitBytes?: string;
  storageUsageBytes?: string;
  targetFolderId?: string;
  targetFolderName?: string;
  targetFolderTrashed?: boolean;
  canAddChildren?: boolean;
  isSharedDrive?: boolean;
}

/** Memeriksa autentikasi akun dan akses folder target Google Drive secara read-only. */
export async function checkGoogleDriveConnection(
  folderId?: string
): Promise<DriveConnectionDiagnostic> {
  const authMode = getActiveGoogleDriveAuthMode();
  if (!authMode) {
    throw new GoogleDriveError(
      "Integrasi Google Drive belum dikonfigurasi pada server.",
      503
    );
  }

  const targetFolderId = resolveGoogleDriveFolderId(folderId);

  return runWithDriveFallback(async (driveClient): Promise<DriveConnectionDiagnostic> => {
    const aboutRes = await driveClient.about.get({
      fields: "user(emailAddress,displayName),storageQuota(limit,usage)",
    });

    const diag: DriveConnectionDiagnostic = {
      authMode,
      accountEmail: aboutRes.data.user?.emailAddress || undefined,
      accountName: aboutRes.data.user?.displayName || undefined,
      storageLimitBytes: aboutRes.data.storageQuota?.limit || undefined,
      storageUsageBytes: aboutRes.data.storageQuota?.usage || undefined,
      targetFolderId,
    };

    if (targetFolderId) {
      const folderRes = await driveClient.files.get({
        fileId: targetFolderId,
        fields: "id,name,mimeType,trashed,driveId,capabilities(canAddChildren,canListChildren)",
        supportsAllDrives: true,
      });

      diag.targetFolderName = folderRes.data.name || undefined;
      diag.targetFolderTrashed = Boolean(folderRes.data.trashed);
      diag.canAddChildren = folderRes.data.capabilities?.canAddChildren ?? undefined;
      diag.isSharedDrive = Boolean(folderRes.data.driveId);
    }

    return diag;
  }, "memeriksa koneksi Google Drive");
}

export async function getGoogleDriveFileMetadata(fileId: string) {
  const drive = getGoogleDriveClient();
  if (!drive) return null;

  try {
    const res = await drive.files.get({
      fileId,
      fields: "id, name, mimeType, size, webViewLink, webContentLink, iconLink, thumbnailLink",
      supportsAllDrives: true,
    });
    return res.data;
  } catch {
    return null;
  }
}

export async function downloadFileFromGoogleDrive(fileId: string): Promise<{
  stream: NodeJS.ReadableStream;
  name: string;
  mimeType: string;
  size?: number;
} | null> {
  const drive = getGoogleDriveClient();
  if (!drive) return null;

  try {
    const meta = await drive.files.get({
      fileId,
      fields: "id, name, mimeType, size",
      supportsAllDrives: true,
    });

    const fileName = meta.data.name || `dokumen-${fileId}`;
    const mimeType = meta.data.mimeType || "application/octet-stream";
    const size = meta.data.size ? Number(meta.data.size) : undefined;

    const mediaRes = await drive.files.get(
      {
        fileId,
        alt: "media",
        supportsAllDrives: true,
      },
      { responseType: "stream" }
    );

    return {
      stream: mediaRes.data as NodeJS.ReadableStream,
      name: fileName,
      mimeType,
      size,
    };
  } catch {
    return null;
  }
}

export async function deleteFileFromGoogleDrive(fileId: string): Promise<void> {
  const drive = getGoogleDriveClient();
  if (!drive) return;

  try {
    await drive.files.delete({
      fileId,
      supportsAllDrives: true,
    });
  } catch (err: unknown) {
    console.warn(`Gagal menghapus berkas Google Drive [${fileId}]:`, err);
  }
}
