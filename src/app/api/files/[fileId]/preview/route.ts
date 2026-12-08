import { NextRequest, NextResponse } from "next/server";
import {
  downloadFileFromStorage,
  extractStorageFileId,
  isStorageConfigured,
} from "@/server/storage";
import { getCurrentUser } from "@/server/auth-guard";
import { authorizeStorageFileAccess } from "@/server/document-attachments";
import { normalizeMimeType } from "@/lib/upload-validation";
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
        { success: false, error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "Penyimpanan berkas cloud belum dikonfigurasi pada server.",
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
          error: "Berkas tidak terdaftar pada dokumen proyek yang dapat Anda akses.",
        },
        { status: 403 }
      );
    }

    const driveFile = await downloadFileFromStorage(cleanFileId);
    if (!driveFile) {
      return NextResponse.json(
        {
          success: false,
          error: "Berkas tidak ditemukan di penyimpanan cloud atau tidak dapat dipratinjau.",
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
        "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'self'",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error: unknown) {
    console.error("Kesalahan API Preview File:", error);
    return NextResponse.json(
      { success: false, error: "Gagal memuat pratinjau berkas." },
      { status: 500 }
    );
  }
}
