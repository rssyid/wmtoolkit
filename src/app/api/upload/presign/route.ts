import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireProjectApproveAccess } from "@/server/auth-guard";
import {
  resolveCanonicalUploadMimeType,
  validateUploadFileMeta,
} from "@/lib/upload-validation";
import { CloudflareR2Error, createR2PresignedUpload } from "@/server/cloudflare-r2";
import { getActiveStorageProvider, isStorageConfigured } from "@/server/storage";
import { checkRateLimit } from "@/server/rate-limit";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan." },
        { status: 401 }
      );
    }

    if (user.role === "VIEWER") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Peran Viewer belum memiliki izin untuk mengunggah berkas. Hubungi Admin jika Anda membutuhkan akses unggah.",
        },
        { status: 403 }
      );
    }

    const uploadLimit = checkRateLimit(`upload:user:${user.id}`, {
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!uploadLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Batas frekuensi unggah berkas tercapai. Tunggu beberapa saat sebelum mengunggah kembali.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(uploadLimit.retryAfterSeconds),
          },
        }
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

    const body = (await req.json().catch(() => null)) as {
      fileName?: unknown;
      mimeType?: unknown;
      size?: unknown;
      projectId?: unknown;
    } | null;

    if (!body || typeof body.fileName !== "string" || typeof body.size !== "number") {
      return NextResponse.json(
        {
          success: false,
          error: "Data permintaan unggah tidak valid. Pilih ulang berkas lalu coba lagi.",
        },
        { status: 400 }
      );
    }

    const fileName = body.fileName;
    const mimeType =
      typeof body.mimeType === "string" && body.mimeType.trim()
        ? body.mimeType.trim()
        : "application/octet-stream";
    const size = body.size;
    const projectId =
      typeof body.projectId === "string" && body.projectId.trim()
        ? body.projectId.trim()
        : undefined;

    const validation = validateUploadFileMeta({ fileName, mimeType, size });
    if (!validation.valid) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    let projectCode: string | undefined;
    if (projectId) {
      try {
        const projectAccess = await requireProjectApproveAccess(user, projectId);
        if (!projectAccess || projectAccess.deletedAt) {
          return NextResponse.json(
            {
              success: false,
              error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
            },
            { status: 404 }
          );
        }
        projectCode = projectAccess.projectCode;
      } catch (authErr: unknown) {
        const msg =
          authErr instanceof Error
            ? authErr.message.replace(/^(UNAUTHORIZED|FORBIDDEN):\s*/, "")
            : "Anda belum memiliki izin mengunggah berkas ke proyek ini. Hubungi PIC atau Admin.";
        return NextResponse.json({ success: false, error: msg }, { status: 403 });
      }
    } else if (user.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          error: "ID proyek wajib disertakan untuk mengunggah berkas. Pilih proyek terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const provider = getActiveStorageProvider();
    if (provider !== "r2") {
      return NextResponse.json({
        success: true,
        mode: "server_proxy",
      });
    }

    const canonicalMime = resolveCanonicalUploadMimeType(fileName, mimeType);
    const presigned = await createR2PresignedUpload({
      fileName,
      mimeType: canonicalMime,
      size,
      projectCode,
    });

    return NextResponse.json({
      success: true,
      mode: "r2_presigned",
      data: {
        ...presigned,
        uploaderName: user.name,
      },
    });
  } catch (error: unknown) {
    const status = error instanceof CloudflareR2Error ? error.statusCode : 500;
    console.error("Kesalahan API Presign Upload:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          status === 503
            ? "Penyimpanan berkas cloud sedang tidak tersedia. Coba lagi nanti atau hubungi Admin."
            : "Gagal menyiapkan tautan unggah cloud. Coba beberapa saat lagi.",
      },
      { status }
    );
  }
}
