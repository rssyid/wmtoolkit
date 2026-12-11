import { NextRequest, NextResponse } from "next/server";
import {
  downloadFileFromStorage,
  extractStorageFileId,
  isR2FileId,
  isStorageConfigured,
} from "@/server/storage";
import {
  decodeR2FileId,
  getR2ObjectHead,
  isMatchingEtag,
  isR2Configured,
} from "@/server/cloudflare-r2";
import type { SessionUser } from "@/server/auth-guard";
import { authorizeStorageFileAccess } from "@/server/document-attachments";
import { checkRateLimit } from "@/server/rate-limit";
import { normalizeMimeType } from "@/lib/upload-validation";
import { measureServerTiming } from "@/server/perf-logger";
import { Readable } from "stream";

const INLINE_PREVIEW_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);

export interface FilePreviewHandlerDeps {
  getCurrentUser?: () => Promise<SessionUser | null>;
  isStorageConfigured?: typeof isStorageConfigured;
  checkRateLimit?: typeof checkRateLimit;
  authorizeStorageFileAccess?: typeof authorizeStorageFileAccess;
  isR2Configured?: typeof isR2Configured;
  getR2ObjectHead?: typeof getR2ObjectHead;
  downloadFileFromStorage?: typeof downloadFileFromStorage;
}

async function defaultGetCurrentUser(): Promise<SessionUser | null> {
  const { getCurrentUser } = await import("@/server/auth-guard");
  return getCurrentUser();
}

export async function handleFilePreviewGet(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> },
  deps: FilePreviewHandlerDeps = {}
): Promise<Response> {
  const getCurrentUserFn = deps.getCurrentUser ?? defaultGetCurrentUser;
  const isStorageConfiguredFn = deps.isStorageConfigured ?? isStorageConfigured;
  const checkRateLimitFn = deps.checkRateLimit ?? checkRateLimit;
  const authorizeStorageFileAccessFn =
    deps.authorizeStorageFileAccess ?? authorizeStorageFileAccess;
  const isR2ConfiguredFn = deps.isR2Configured ?? isR2Configured;
  const getR2ObjectHeadFn = deps.getR2ObjectHead ?? getR2ObjectHead;
  const downloadFileFromStorageFn = deps.downloadFileFromStorage ?? downloadFileFromStorage;

  try {
    const user = await getCurrentUserFn();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan." },
        { status: 401 }
      );
    }

    const accessLimit = await checkRateLimitFn(`file-access:user:${user.id}`, {
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!accessLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Terlalu banyak permintaan akses berkas. Tunggu sebentar lalu coba lagi.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(accessLimit.retryAfterSeconds),
          },
        }
      );
    }

    if (!isStorageConfiguredFn()) {
      return NextResponse.json(
        {
          success: false,
          error: "Penyimpanan berkas cloud belum dikonfigurasi pada server. Hubungi Admin.",
        },
        { status: 503 }
      );
    }

    const { fileId: rawFileId } = await context.params;
    const cleanFileId = extractStorageFileId(rawFileId);
    if (!cleanFileId || (isR2FileId(cleanFileId) && !decodeR2FileId(cleanFileId))) {
      return NextResponse.json(
        {
          success: false,
          error: "ID berkas tidak valid. Periksa kembali tautan berkas yang Anda buka.",
        },
        { status: 400 }
      );
    }

    const access = await authorizeStorageFileAccessFn(user, cleanFileId);
    if (!access.allowed) {
      if (access.reason === "RATE_LIMITED") {
        return NextResponse.json(
          {
            success: false,
            error: "Terlalu banyak pencarian berkas tidak dikenal. Tunggu sebentar lalu coba lagi.",
          },
          { status: 429 }
        );
      }
      if (access.reason === "PENDING_VERIFICATION") {
        return NextResponse.json(
          {
            success: false,
            error:
              "Berkas ini belum selesai diverifikasi. Simpan berkas pada dokumen proyek terlebih dahulu sebelum membukanya.",
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error:
            "Berkas tidak terdaftar pada dokumen proyek yang dapat Anda akses. Periksa izin proyek Anda atau hubungi Admin.",
        },
        { status: 403 }
      );
    }

    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch && isR2FileId(cleanFileId) && isR2ConfiguredFn()) {
      const { result: head, headerValue } = await measureServerTiming(
        "r2_head_etag",
        () => getR2ObjectHeadFn(cleanFileId)
      );
      if (head?.etag && isMatchingEtag(ifNoneMatch, head.etag)) {
        return new Response(null, {
          status: 304,
          headers: {
            ETag: head.etag,
            "Cache-Control": "private, max-age=300, must-revalidate",
            Vary: "Cookie",
            "Server-Timing": headerValue,
          },
        });
      }
    }

    const { result: driveFile, headerValue } = await measureServerTiming(
      "storage_preview_stream",
      () => downloadFileFromStorageFn(cleanFileId)
    );
    if (!driveFile) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Berkas tidak ditemukan di penyimpanan cloud atau belum bisa dipratinjau. Coba unduh berkas atau periksa tautannya.",
        },
        { status: 404 }
      );
    }

    const fileName = access.fileName || driveFile.name || `dokumen-${cleanFileId}`;
    const normalizedMime = normalizeMimeType(driveFile.mimeType);
    const isSafeInline = INLINE_PREVIEW_MIMES.has(normalizedMime);
    const contentType = isSafeInline ? normalizedMime : "application/octet-stream";
    const disposition = isSafeInline ? "inline" : "attachment";
    const webStream = Readable.toWeb(driveFile.stream as Readable) as ReadableStream;

    return new Response(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${disposition}; filename="${encodeURIComponent(fileName)}"`,
        ...(driveFile.size ? { "Content-Length": String(driveFile.size) } : {}),
        ...(driveFile.etag ? { ETag: driveFile.etag } : {}),
        "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'self'",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300, must-revalidate",
        Vary: "Cookie",
        "Server-Timing": headerValue,
      },
    });
  } catch (error: unknown) {
    console.error("Kesalahan API Preview File:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Gagal memuat pratinjau berkas. Coba beberapa saat lagi atau unduh berkas langsung.",
      },
      { status: 500 }
    );
  }
}
