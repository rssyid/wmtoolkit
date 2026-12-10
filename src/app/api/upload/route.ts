import { NextRequest, NextResponse } from "next/server";
import { CloudflareR2Error, uploadBufferToR2 } from "@/server/cloudflare-r2";
import { getActiveStorageProvider, isStorageConfigured } from "@/server/storage";
import { getCurrentUser, requireProjectApproveAccess } from "@/server/auth-guard";
import { checkRateLimit } from "@/server/rate-limit";
import {
  resolveCanonicalUploadMimeType,
  validateUploadFileMeta,
  validateUploadMagicBytes,
} from "@/lib/upload-validation";

export const maxDuration = 60;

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

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const projectId = (formData.get("projectId") as string | null) || undefined;

    if (!file) {
      return NextResponse.json(
        {
          success: false,
          error: "Belum ada berkas yang dipilih. Pilih satu berkas lalu coba unggah kembali.",
        },
        { status: 400 }
      );
    }

    const validation = validateUploadFileMeta({
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    let projectAccess: Awaited<ReturnType<typeof requireProjectApproveAccess>> = null;
    if (projectId) {
      try {
        projectAccess = await requireProjectApproveAccess(user, projectId);
        if (!projectAccess || projectAccess.deletedAt) {
          return NextResponse.json(
            {
              success: false,
              error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
            },
            { status: 404 }
          );
        }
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

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const magicCheck = validateUploadMagicBytes(file.name, buffer);
    if (!magicCheck.valid) {
      return NextResponse.json(
        { success: false, error: magicCheck.error },
        { status: 400 }
      );
    }

    const canonicalMime = resolveCanonicalUploadMimeType(file.name, file.type);
    const provider = getActiveStorageProvider();

    if (provider === "r2") {
      const uploadResult = await uploadBufferToR2({
        buffer,
        fileName: file.name,
        mimeType: canonicalMime,
        projectCode: projectAccess?.projectCode,
      });

      return NextResponse.json({
        success: true,
        data: {
          ...uploadResult,
          uploaderName: user.name,
        },
      });
    }

    const {
      uploadFileToGoogleDrive,
      getOrCreateGoogleDriveFolder,
      resolveGoogleDriveFolderId,
    } = await import("@/server/google-drive");

    let targetFolderId: string | undefined = resolveGoogleDriveFolderId();
    let projectFolderName: string | undefined;
    let projectFolderViewLink: string | undefined;

    if (projectAccess) {
      projectFolderName = `[${projectAccess.projectCode}] ${projectAccess.name}`.trim();
      const folderInfo = await getOrCreateGoogleDriveFolder({
        folderName: projectFolderName,
        parentFolderId: targetFolderId,
      });
      targetFolderId = folderInfo.id;
      projectFolderViewLink = folderInfo.webViewLink;
    }

    const uploadResult = await uploadFileToGoogleDrive({
      buffer,
      fileName: file.name,
      mimeType: canonicalMime,
      folderId: targetFolderId,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...uploadResult,
        uploaderName: user.name,
        folderId: targetFolderId,
        folderName: projectFolderName,
        folderViewLink: projectFolderViewLink,
      },
    });
  } catch (error: unknown) {
    const driveStatusCode =
      error instanceof Error && error.name === "GoogleDriveError"
        ? (error as Error & { statusCode?: unknown }).statusCode
        : undefined;
    const status =
      error instanceof CloudflareR2Error
        ? error.statusCode
        : driveStatusCode === 503 || driveStatusCode === 500
        ? driveStatusCode
        : 500;
    console.error("Kesalahan API Upload Cloud:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          status === 503
            ? "Penyimpanan berkas cloud sedang tidak tersedia. Coba lagi nanti atau hubungi Admin."
            : "Gagal mengunggah berkas ke penyimpanan cloud. Coba beberapa saat lagi.",
      },
      { status }
    );
  }
}
