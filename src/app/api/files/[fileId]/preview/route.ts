import { NextRequest, NextResponse } from "next/server";
import {
  downloadFileFromStorage,
  extractStorageFileId,
  isR2FileId,
  isStorageConfigured,
} from "@/server/storage";
import {
  getR2ObjectHead,
  isMatchingEtag,
  isR2Configured,
} from "@/server/cloudflare-r2";
import { getCurrentUser } from "@/server/auth-guard";
import { authorizeStorageFileAccess } from "@/server/document-attachments";
import { normalizeMimeType } from "@/lib/upload-validation";
import { measureServerTiming } from "@/server/perf-logger";
import { Readable } from "stream";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const INLINE_PREVIEW_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan." },
        { status: 401 }
      );
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "Penyimpanan berkas cloud belum dikonfigurasi pada server. Hubungi Admin.",
        },
        { status: 503 }
      );
    }

    const { fileId: rawFileId } = await context.params;
    const cleanFileId = extractStorageFileId(rawFileId) || rawFileId;

    const access = await authorizeStorageFileAccess(user, cleanFileId);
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

    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch && isR2FileId(cleanFileId) && isR2Configured()) {
      const { result: head, headerValue } = await measureServerTiming(
        "r2_head_etag",
        () => getR2ObjectHead(cleanFileId)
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
      () => downloadFileFromStorage(cleanFileId)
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
      { success: false, error: "Gagal memuat pratinjau berkas. Coba beberapa saat lagi atau unduh berkas langsung." },
      { status: 500 }
    );
  }
}
