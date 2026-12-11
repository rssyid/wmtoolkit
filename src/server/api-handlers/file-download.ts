import { NextRequest, NextResponse } from "next/server";
import {
  downloadFileFromStorage,
  extractStorageFileId,
  isR2FileId,
  isStorageConfigured,
} from "@/server/storage";
import {
  buildAttachmentContentDisposition,
  createR2PresignedDownloadUrl,
  decodeR2FileId,
  isR2Configured,
} from "@/server/cloudflare-r2";
import type { SessionUser } from "@/server/auth-guard";
import { authorizeStorageFileAccess } from "@/server/document-attachments";
import { checkRateLimit } from "@/server/rate-limit";
import { measureServerTiming } from "@/server/perf-logger";
import { Readable } from "stream";

export interface FileDownloadHandlerDeps {
  getCurrentUser?: () => Promise<SessionUser | null>;
  isStorageConfigured?: typeof isStorageConfigured;
  checkRateLimit?: typeof checkRateLimit;
  authorizeStorageFileAccess?: typeof authorizeStorageFileAccess;
  isR2Configured?: typeof isR2Configured;
  createR2PresignedDownloadUrl?: typeof createR2PresignedDownloadUrl;
  downloadFileFromStorage?: typeof downloadFileFromStorage;
}

async function defaultGetCurrentUser(): Promise<SessionUser | null> {
  const { getCurrentUser } = await import("@/server/auth-guard");
  return getCurrentUser();
}

function resolveR2KeyBasename(fileId: string): string | undefined {
  const decodedKey = decodeR2FileId(fileId);
  if (!decodedKey) return undefined;
  const tail = decodedKey.split("/").pop()?.trim();
  if (!tail) return undefined;
  const stripped = tail.replace(/^\d{10,}-[a-f0-9]{6,}-/i, "").trim();
  return stripped || tail;
}

export async function handleFileDownloadGet(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> },
  deps: FileDownloadHandlerDeps = {}
): Promise<Response> {
  const getCurrentUserFn = deps.getCurrentUser ?? defaultGetCurrentUser;
  const isStorageConfiguredFn = deps.isStorageConfigured ?? isStorageConfigured;
  const checkRateLimitFn = deps.checkRateLimit ?? checkRateLimit;
  const authorizeStorageFileAccessFn =
    deps.authorizeStorageFileAccess ?? authorizeStorageFileAccess;
  const isR2ConfiguredFn = deps.isR2Configured ?? isR2Configured;
  const createR2PresignedDownloadUrlFn =
    deps.createR2PresignedDownloadUrl ?? createR2PresignedDownloadUrl;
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
              "Berkas ini belum selesai diverifikasi. Simpan berkas pada dokumen proyek terlebih dahulu sebelum mengunduhnya.",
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

    if (isR2FileId(cleanFileId) && isR2ConfiguredFn()) {
      const targetFileName =
        access.fileName || resolveR2KeyBasename(cleanFileId) || `dokumen-${cleanFileId}`;
      const { result: presignedUrl, headerValue } = await measureServerTiming(
        "r2_presign_download",
        () =>
          createR2PresignedDownloadUrlFn({
            fileId: cleanFileId,
            fileName: targetFileName,
            expiresInSeconds: 60,
          })
      );

      if (presignedUrl) {
        return NextResponse.redirect(presignedUrl, {
          status: 307,
          headers: {
            "Cache-Control": "private, no-store",
            Vary: "Cookie",
            "Server-Timing": headerValue,
          },
        });
      }
    }

    const { result: driveFile, headerValue } = await measureServerTiming(
      "storage_download_stream",
      () => downloadFileFromStorageFn(cleanFileId)
    );
    if (!driveFile) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Berkas tidak ditemukan di penyimpanan cloud atau ID berkas tidak valid. Periksa kembali tautan berkas.",
        },
        { status: 404 }
      );
    }

    const fileName = access.fileName || driveFile.name || `dokumen-${cleanFileId}`;
    const webStream = Readable.toWeb(driveFile.stream as Readable) as ReadableStream;

    return new Response(webStream, {
      status: 200,
      headers: {
        "Content-Type": driveFile.mimeType || "application/octet-stream",
        "Content-Disposition": buildAttachmentContentDisposition(fileName),
        ...(driveFile.size ? { "Content-Length": String(driveFile.size) } : {}),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Server-Timing": headerValue,
      },
    });
  } catch (error: unknown) {
    console.error("Kesalahan API Download File:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengunduh berkas. Coba beberapa saat lagi atau hubungi Admin." },
      { status: 500 }
    );
  }
}
