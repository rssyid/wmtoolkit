import { NextRequest, NextResponse } from "next/server";
import {
  downloadFileFromStorage,
  extractStorageFileId,
  isR2FileId,
  isStorageConfigured,
} from "@/server/storage";
import {
  createR2PresignedDownloadUrl,
  isR2Configured,
} from "@/server/cloudflare-r2";
import type { SessionUser } from "@/server/auth-guard";
import { authorizeStorageFileAccess } from "@/server/document-attachments";
import { measureServerTiming } from "@/server/perf-logger";
import { Readable } from "stream";

export interface FileDownloadHandlerDeps {
  getCurrentUser?: () => Promise<SessionUser | null>;
  isStorageConfigured?: typeof isStorageConfigured;
  authorizeStorageFileAccess?: typeof authorizeStorageFileAccess;
  isR2Configured?: typeof isR2Configured;
  createR2PresignedDownloadUrl?: typeof createR2PresignedDownloadUrl;
  downloadFileFromStorage?: typeof downloadFileFromStorage;
}

async function defaultGetCurrentUser(): Promise<SessionUser | null> {
  const { getCurrentUser } = await import("@/server/auth-guard");
  return getCurrentUser();
}

export async function handleFileDownloadGet(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> },
  deps: FileDownloadHandlerDeps = {}
): Promise<Response> {
  const getCurrentUserFn = deps.getCurrentUser ?? defaultGetCurrentUser;
  const isStorageConfiguredFn = deps.isStorageConfigured ?? isStorageConfigured;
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
    if (!cleanFileId) {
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
      const requestedName = req.nextUrl.searchParams.get("name")?.trim();
      const targetFileName =
        access.fileName || requestedName || `dokumen-${cleanFileId}`;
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
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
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
