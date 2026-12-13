import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash, randomUUID } from "crypto";
import { Readable } from "stream";
import { R2_FILE_ID_PREFIX, isR2FileId } from "@/lib/storage-utils";
import { cleanEnvValue } from "@/server/env-utils";

export class CloudflareR2Error extends Error {
  statusCode: 503 | 500;
  code?: string;

  constructor(message: string, statusCode: 503 | 500 = 500, code?: string) {
    super(message);
    this.name = "CloudflareR2Error";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getR2Credentials() {
  const accountId = cleanEnvValue(process.env.R2_ACCOUNT_ID);
  const explicitEndpoint = cleanEnvValue(process.env.R2_ENDPOINT);
  const accessKeyId = cleanEnvValue(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnvValue(process.env.R2_SECRET_ACCESS_KEY);
  const bucketName = cleanEnvValue(process.env.R2_BUCKET_NAME);
  const endpoint =
    explicitEndpoint ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

  return {
    accountId,
    endpoint,
    accessKeyId,
    secretAccessKey,
    bucketName,
    configured: Boolean(endpoint && accessKeyId && secretAccessKey && bucketName),
  };
}

export function getR2Endpoint(): string | undefined {
  return getR2Credentials().endpoint;
}

export function isR2Configured(): boolean {
  return getR2Credentials().configured;
}

export function encodeR2FileId(objectKey: string): string {
  return `${R2_FILE_ID_PREFIX}${Buffer.from(objectKey, "utf8").toString("base64url")}`;
}

export function decodeR2FileId(fileId: string): string | null {
  if (!isR2FileId(fileId)) return null;
  const encoded = fileId.trim().slice(R2_FILE_ID_PREFIX.length);
  if (!encoded) return null;

  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8").trim();
    if (!decoded) return null;
    if (decoded.startsWith("/") || decoded.includes("\\") || decoded.includes("\0")) {
      return null;
    }
    if (!decoded.startsWith("projects/")) {
      return null;
    }
    const segments = decoded.split("/");
    if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeR2Segment(value: string, fallback = "umum"): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned || fallback;
}

function sanitizeFileNameForKey(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot > 0 && lastDot < trimmed.length - 1) {
    const base = sanitizeR2Segment(trimmed.slice(0, lastDot), "dokumen").slice(0, 80);
    const ext = sanitizeR2Segment(trimmed.slice(lastDot + 1).toLowerCase(), "bin").slice(0, 12);
    return `${base}.${ext}`;
  }
  return sanitizeR2Segment(trimmed, "dokumen").slice(0, 96);
}

export function buildR2ObjectKey(params: {
  fileName: string;
  projectCode?: string;
  timestamp?: number;
  nonce?: string;
}): string {
  const projectFolder = params.projectCode
    ? sanitizeR2Segment(params.projectCode, "umum")
    : "umum";
  const ts = params.timestamp ?? Date.now();
  const nonce = (params.nonce ?? randomUUID().split("-")[0] ?? "00000000").slice(0, 12);
  const safeFile = sanitizeFileNameForKey(params.fileName);
  return `projects/${projectFolder}/${ts}-${nonce}-${safeFile}`;
}

export function formatFileSizeLabel(bytes: number): string {
  const sizeKb = Math.max(1, Math.round(bytes / 1024));
  return sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
}

function extractR2ErrorDetails(error: unknown): {
  message: string;
  name?: string;
  code?: string;
  statusCode?: number;
} {
  const errObj = (error && typeof error === "object" ? error : {}) as {
    message?: unknown;
    name?: unknown;
    Code?: unknown;
    code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  const message =
    typeof errObj.message === "string" ? errObj.message : String(error ?? "");
  const name = typeof errObj.name === "string" ? errObj.name : undefined;
  const code =
    typeof errObj.Code === "string"
      ? errObj.Code
      : typeof errObj.code === "string"
        ? errObj.code
        : undefined;
  const statusCode =
    typeof errObj.$metadata?.httpStatusCode === "number"
      ? errObj.$metadata.httpStatusCode
      : undefined;

  return { message, name, code, statusCode };
}

export function formatR2Error(
  error: unknown,
  actionContext = "mengakses Cloudflare R2"
): string {
  const details = extractR2ErrorDetails(error);
  const combined = `${details.name ?? ""} ${details.code ?? ""} ${details.message}`.toLowerCase();

  if (combined.includes("nosuchbucket")) {
    return "Bucket Cloudflare R2 tidak ditemukan. Hubungi Admin untuk memeriksa nilai R2_BUCKET_NAME pada server.";
  }

  if (
    details.statusCode === 401 ||
    details.statusCode === 403 ||
    combined.includes("invalidaccesskeyid") ||
    combined.includes("signaturedoesnotmatch") ||
    combined.includes("accessdenied")
  ) {
    return "Kredensial API Cloudflare R2 ditolak (AccessDenied atau InvalidKey). Hubungi Admin untuk memeriksa R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, serta izin Object Read dan Write.";
  }

  if (details.statusCode === 404 || combined.includes("nosuchkey")) {
    return "Berkas tidak ditemukan pada bucket Cloudflare R2. Periksa kembali tautan berkas atau hubungi Admin.";
  }

  if (
    combined.includes("enotfound") ||
    combined.includes("econnrefused") ||
    combined.includes("etimedout") ||
    combined.includes("fetch failed")
  ) {
    return "Tidak dapat terhubung ke endpoint Cloudflare R2. Hubungi Admin untuk memeriksa R2_ACCOUNT_ID atau koneksi jaringan server.";
  }

  return `Gagal ${actionContext}: ${details.message || "Kesalahan API Cloudflare R2"}.`;
}

function classifyR2Status(error: unknown): 503 | 500 {
  const details = extractR2ErrorDetails(error);
  const combined = `${details.name ?? ""} ${details.code ?? ""} ${details.message}`.toLowerCase();
  if (
    details.statusCode === 401 ||
    details.statusCode === 403 ||
    details.statusCode === 404 ||
    combined.includes("nosuchbucket") ||
    combined.includes("invalidaccesskeyid") ||
    combined.includes("signaturedoesnotmatch") ||
    combined.includes("accessdenied") ||
    combined.includes("enotfound") ||
    combined.includes("econnrefused") ||
    combined.includes("etimedout")
  ) {
    return 503;
  }
  return 500;
}

const globalForR2 = globalThis as unknown as {
  r2ClientCache?: {
    fingerprint: string;
    client: S3Client;
  };
};

function createR2Client(): { client: S3Client; bucketName: string; endpoint: string } {
  const { endpoint, accessKeyId, secretAccessKey, bucketName, configured } =
    getR2Credentials();

  if (!configured || !endpoint || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new CloudflareR2Error(
      "Integrasi Cloudflare R2 belum dikonfigurasi pada server. Hubungi Admin untuk melengkapi kredensial R2.",
      503
    );
  }

  const secretDigest = createHash("sha256")
    .update(secretAccessKey)
    .digest("hex")
    .slice(0, 12);
  const fingerprint = `${endpoint}|${accessKeyId}|${bucketName}|${secretDigest}`;

  if (globalForR2.r2ClientCache?.fingerprint === fingerprint) {
    return {
      client: globalForR2.r2ClientCache.client,
      bucketName,
      endpoint,
    };
  }

  // Nonaktifkan CRC32 checksum otomatis AWS SDK v3 agar Presigned PUT URL dari browser diterima Cloudflare R2.
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  globalForR2.r2ClientCache = { fingerprint, client };
  return { client, bucketName, endpoint };
}

export function buildAttachmentContentDisposition(fileName: string): string {
  const normalized = fileName.replace(/[\x00-\x1F\x7F]/g, "").trim() || "dokumen";
  const safeAscii =
    normalized
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\;]/g, "_")
      .trim() || "dokumen";
  return `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(normalized)}`;
}

export function isMatchingEtag(
  ifNoneMatchHeader: string | null | undefined,
  etag: string | null | undefined
): boolean {
  if (!ifNoneMatchHeader || !etag) return false;
  const normalize = (val: string) => val.trim().replace(/^W\//i, "");
  const target = normalize(etag);
  if (!target) return false;
  return ifNoneMatchHeader
    .split(",")
    .map((part) => normalize(part))
    .some((part) => part === "*" || part === target);
}

export interface R2PresignedUploadResult {
  uploadUrl: string;
  objectKey: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSize: string;
  webViewLink: string;
  webContentLink: string;
  folderName: string;
}

export async function createR2PresignedUpload(params: {
  fileName: string;
  mimeType: string;
  size: number;
  projectCode?: string;
}): Promise<R2PresignedUploadResult> {
  try {
    const { client, bucketName } = createR2Client();
    const objectKey = buildR2ObjectKey({
      fileName: params.fileName,
      projectCode: params.projectCode,
    });
    const fileId = encodeR2FileId(objectKey);
    const mimeType = params.mimeType || "application/octet-stream";

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ContentType: mimeType,
      ContentLength: params.size,
    });

    const uploadUrl = await getSignedUrl(client, command, {
      expiresIn: 300,
      signableHeaders: new Set(["content-type"]),
    });
    const encodedId = encodeURIComponent(fileId);
    const encodedName = encodeURIComponent(params.fileName);

    return {
      uploadUrl,
      objectKey,
      fileId,
      fileName: params.fileName,
      mimeType,
      fileSize: formatFileSizeLabel(params.size),
      webViewLink: `/api/files/${encodedId}/preview?name=${encodedName}`,
      webContentLink: `/api/files/${encodedId}/download?name=${encodedName}`,
      folderName: params.projectCode
        ? `projects/${sanitizeR2Segment(params.projectCode)}`
        : "projects/umum",
    };
  } catch (error: unknown) {
    if (error instanceof CloudflareR2Error) throw error;
    throw new CloudflareR2Error(
      formatR2Error(error, "membuat tautan unggah Cloudflare R2"),
      classifyR2Status(error),
      extractR2ErrorDetails(error).code
    );
  }
}

export interface R2DirectUploadResult {
  objectKey: string;
  fileId: string;
  fileName: string;
  webViewLink: string;
  webContentLink: string;
  mimeType: string;
  fileSize: string;
  folderName: string;
}

export async function uploadBufferToR2(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  projectCode?: string;
}): Promise<R2DirectUploadResult> {
  try {
    const { client, bucketName } = createR2Client();
    const objectKey = buildR2ObjectKey({
      fileName: params.fileName,
      projectCode: params.projectCode,
    });
    const fileId = encodeR2FileId(objectKey);
    const mimeType = params.mimeType || "application/octet-stream";

    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: params.buffer,
        ContentType: mimeType,
        ContentLength: params.buffer.length,
      })
    );

    const encodedId = encodeURIComponent(fileId);
    const encodedName = encodeURIComponent(params.fileName);

    return {
      objectKey,
      fileId,
      fileName: params.fileName,
      webViewLink: `/api/files/${encodedId}/preview?name=${encodedName}`,
      webContentLink: `/api/files/${encodedId}/download?name=${encodedName}`,
      mimeType,
      fileSize: formatFileSizeLabel(params.buffer.length),
      folderName: params.projectCode
        ? `projects/${sanitizeR2Segment(params.projectCode)}`
        : "projects/umum",
    };
  } catch (error: unknown) {
    if (error instanceof CloudflareR2Error) throw error;
    throw new CloudflareR2Error(
      formatR2Error(error, "mengunggah berkas ke Cloudflare R2"),
      classifyR2Status(error),
      extractR2ErrorDetails(error).code
    );
  }
}

function extractNameFromObjectKey(objectKey: string, fallback: string): string {
  const lastSegment = objectKey.split("/").pop() || "";
  const stripped = lastSegment.replace(/^\d+-[a-zA-Z0-9]+-/, "");
  return stripped || lastSegment || fallback;
}

export async function createR2PresignedDownloadUrl(params: {
  fileId: string;
  fileName: string;
  expiresInSeconds?: number;
}): Promise<string | null> {
  if (!isR2Configured()) return null;
  const objectKey = decodeR2FileId(params.fileId);
  if (!objectKey) return null;

  try {
    const { client, bucketName } = createR2Client();
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ResponseContentDisposition: buildAttachmentContentDisposition(params.fileName),
    });
    return await getSignedUrl(client, command, {
      expiresIn: params.expiresInSeconds ?? 60,
    });
  } catch (error: unknown) {
    console.warn(`Gagal membuat presigned download URL R2 [${params.fileId}]:`, error);
    return null;
  }
}

export interface R2ObjectHeadInfo {
  contentLength?: number;
  contentType?: string;
  etag?: string;
  size?: number;
}

export async function headR2Object(fileId: string): Promise<R2ObjectHeadInfo | null> {
  if (!isR2Configured()) return null;
  const objectKey = decodeR2FileId(fileId);
  if (!objectKey) return null;

  try {
    const { client, bucketName } = createR2Client();
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      })
    );
    const size = typeof res.ContentLength === "number" ? res.ContentLength : undefined;
    return {
      contentLength: size,
      size,
      contentType: res.ContentType || undefined,
      etag: res.ETag || undefined,
    };
  } catch (error: unknown) {
    const details = extractR2ErrorDetails(error);
    if (details.statusCode === 404 || details.code === "NoSuchKey" || details.name === "NoSuchKey") {
      return null;
    }
    throw new CloudflareR2Error(
      formatR2Error(error, "memeriksa metadata berkas Cloudflare R2"),
      classifyR2Status(error),
      details.code
    );
  }
}

export async function getR2ObjectHead(fileId: string): Promise<{
  name: string;
  mimeType: string;
  size?: number;
  etag?: string;
} | null> {
  if (!isR2Configured()) return null;
  const objectKey = decodeR2FileId(fileId);
  if (!objectKey) return null;

  try {
    const { client, bucketName } = createR2Client();
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      })
    );
    return {
      name: extractNameFromObjectKey(objectKey, `dokumen-${fileId}`),
      mimeType: res.ContentType || "application/octet-stream",
      size: typeof res.ContentLength === "number" ? res.ContentLength : undefined,
      etag: res.ETag || undefined,
    };
  } catch (error: unknown) {
    const details = extractR2ErrorDetails(error);
    if (details.statusCode === 404 || details.code === "NoSuchKey" || details.name === "NoSuchKey") {
      return null;
    }
    return null;
  }
}

export async function readR2ObjectHeadBytes(
  fileId: string,
  maxBytes = 512
): Promise<Buffer | null> {
  if (!isR2Configured()) return null;
  const objectKey = decodeR2FileId(fileId);
  if (!objectKey) return null;

  const limit = Math.max(1, Math.min(4096, Math.floor(maxBytes)));

  try {
    const { client, bucketName } = createR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Range: `bytes=0-${limit - 1}`,
      })
    );

    if (!res.Body) return Buffer.alloc(0);

    if (typeof res.Body.transformToByteArray === "function") {
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes.subarray(0, limit));
    }

    const chunks: Buffer[] = [];
    let collected = 0;
    const iterable =
      res.Body instanceof Readable
        ? res.Body
        : (res.Body as unknown as AsyncIterable<Uint8Array>);

    for await (const chunk of iterable) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buf);
      collected += buf.length;
      if (collected >= limit) break;
    }

    return Buffer.concat(chunks).subarray(0, limit);
  } catch (error: unknown) {
    const details = extractR2ErrorDetails(error);
    if (
      details.statusCode === 416 ||
      details.code === "InvalidRange" ||
      details.name === "InvalidRange"
    ) {
      // Objek berukuran 0 byte menghasilkan HTTP 416 saat diminta byte range.
      return Buffer.alloc(0);
    }
    if (
      details.statusCode === 404 ||
      details.code === "NoSuchKey" ||
      details.name === "NoSuchKey"
    ) {
      return null;
    }
    throw new CloudflareR2Error(
      formatR2Error(error, "membaca header berkas Cloudflare R2"),
      classifyR2Status(error),
      details.code
    );
  }
}

export async function downloadFileFromR2(fileId: string): Promise<{
  stream: NodeJS.ReadableStream;
  name: string;
  mimeType: string;
  size?: number;
  etag?: string;
} | null> {
  if (!isR2Configured()) return null;
  const objectKey = decodeR2FileId(fileId);
  if (!objectKey) return null;

  try {
    const { client, bucketName } = createR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      })
    );

    if (!res.Body) return null;

    let stream: NodeJS.ReadableStream;
    if (res.Body instanceof Readable) {
      stream = res.Body;
    } else if (typeof res.Body.transformToWebStream === "function") {
      const webStream = res.Body.transformToWebStream();
      stream = Readable.fromWeb(
        webStream as unknown as Parameters<typeof Readable.fromWeb>[0]
      );
    } else {
      stream = Readable.from(res.Body as unknown as AsyncIterable<Uint8Array>);
    }

    return {
      stream,
      name: extractNameFromObjectKey(objectKey, `dokumen-${fileId}`),
      mimeType: res.ContentType || "application/octet-stream",
      size: typeof res.ContentLength === "number" ? res.ContentLength : undefined,
      etag: res.ETag || undefined,
    };
  } catch (error: unknown) {
    const details = extractR2ErrorDetails(error);
    if (details.statusCode === 404 || details.code === "NoSuchKey" || details.name === "NoSuchKey") {
      return null;
    }
    console.warn(`Gagal mengunduh berkas Cloudflare R2 [${fileId}]:`, details.message);
    return null;
  }
}

export async function deleteFileFromR2(fileId: string): Promise<void> {
  if (!isR2Configured()) return;
  const objectKey = decodeR2FileId(fileId);
  if (!objectKey) return;

  try {
    const { client, bucketName } = createR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      })
    );
  } catch (err: unknown) {
    console.warn(`Gagal menghapus berkas Cloudflare R2 [${fileId}]:`, err);
  }
}

export interface R2ConnectionDiagnostic {
  bucketName: string;
  endpoint: string;
  objectSampleCount: number;
}

/** Memeriksa akses baca/tulis bucket Cloudflare R2 secara read-only. */
export async function checkR2Connection(): Promise<R2ConnectionDiagnostic> {
  try {
    const { client, bucketName, endpoint } = createR2Client();
    await client.send(new HeadBucketCommand({ Bucket: bucketName }));
    const listRes = await client.send(
      new ListObjectsV2Command({ Bucket: bucketName, MaxKeys: 1 })
    );
    return {
      bucketName,
      endpoint,
      objectSampleCount: listRes.KeyCount ?? 0,
    };
  } catch (error: unknown) {
    if (error instanceof CloudflareR2Error) throw error;
    throw new CloudflareR2Error(
      formatR2Error(error, "memeriksa koneksi bucket Cloudflare R2"),
      classifyR2Status(error),
      extractR2ErrorDetails(error).code
    );
  }
}
