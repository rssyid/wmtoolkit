import { NextRequest, NextResponse } from "next/server";
import { CloudflareR2Error, uploadBufferToR2 } from "@/server/cloudflare-r2";
import {
  deleteFileFromStorage,
  getActiveStorageProvider,
  isStorageConfigured,
} from "@/server/storage";
import type { ProjectAccessRecord, SessionUser } from "@/server/auth-guard";
import { defaultGetCurrentUser } from "@/server/api-handlers/shared";
import { registerStorageObject } from "@/server/document-attachments";
import { checkRateLimit } from "@/server/rate-limit";
import {
  MAX_UPLOAD_BYTES,
  resolveCanonicalUploadMimeType,
  validateUploadFileMeta,
  validateUploadMagicBytes,
} from "@/lib/upload-validation";

const MAX_UPLOAD_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export interface UploadHandlerDeps {
  getCurrentUser?: () => Promise<SessionUser | null>;
  requireProjectApproveAccess?: (
    user: SessionUser,
    projectId: string
  ) => Promise<ProjectAccessRecord | null>;
  checkRateLimit?: typeof checkRateLimit;
  isStorageConfigured?: typeof isStorageConfigured;
  getActiveStorageProvider?: typeof getActiveStorageProvider;
  uploadBufferToR2?: typeof uploadBufferToR2;
  registerStorageObject?: typeof registerStorageObject;
  deleteFileFromStorage?: typeof deleteFileFromStorage;
}

async function defaultRequireProjectApproveAccess(
  user: SessionUser,
  projectId: string
): Promise<ProjectAccessRecord | null> {
  const { requireProjectApproveAccess } = await import("@/server/auth-guard");
  return requireProjectApproveAccess(user, projectId);
}

export async function handleUploadPost(
  req: NextRequest,
  deps: UploadHandlerDeps = {}
): Promise<NextResponse> {
  const getCurrentUserFn = deps.getCurrentUser ?? defaultGetCurrentUser;
  const requireProjectApproveAccessFn =
    deps.requireProjectApproveAccess ?? defaultRequireProjectApproveAccess;
  const checkRateLimitFn = deps.checkRateLimit ?? checkRateLimit;
  const isStorageConfiguredFn = deps.isStorageConfigured ?? isStorageConfigured;
  const getActiveStorageProviderFn = deps.getActiveStorageProvider ?? getActiveStorageProvider;
  const uploadBufferToR2Fn = deps.uploadBufferToR2 ?? uploadBufferToR2;
  const registerStorageObjectFn = deps.registerStorageObject ?? registerStorageObject;
  const deleteFileFromStorageFn = deps.deleteFileFromStorage ?? deleteFileFromStorage;

  try {
    const user = await getCurrentUserFn();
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

    const uploadLimit = await checkRateLimitFn(`upload:user:${user.id}`, {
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

    if (!isStorageConfiguredFn()) {
      return NextResponse.json(
        {
          success: false,
          error: "Penyimpanan berkas cloud belum dikonfigurasi pada server. Hubungi Admin.",
        },
        { status: 503 }
      );
    }

    const rawContentLength = req.headers.get("content-length");
    if (rawContentLength !== null) {
      const parsedContentLength = Number(rawContentLength.trim());
      if (
        Number.isFinite(parsedContentLength) &&
        parsedContentLength > MAX_UPLOAD_BYTES + MAX_UPLOAD_MULTIPART_OVERHEAD_BYTES
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Ukuran berkas atau payload unggahan melebihi batas maksimum 15 MB.",
          },
          { status: 413 }
        );
      }
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const rawProjectId = formData.get("projectId");
    const projectId =
      typeof rawProjectId === "string" && rawProjectId.trim()
        ? rawProjectId.trim()
        : undefined;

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

    let projectAccess: ProjectAccessRecord | null = null;
    if (projectId) {
      try {
        projectAccess = await requireProjectApproveAccessFn(user, projectId);
        if (!projectAccess || projectAccess.deletedAt) {
          return NextResponse.json(
            {
              success: false,
              error:
                "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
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
    const provider = getActiveStorageProviderFn();

    if (provider === "r2") {
      const uploadResult = await uploadBufferToR2Fn({
        buffer,
        fileName: file.name,
        mimeType: canonicalMime,
        projectCode: projectAccess?.projectCode,
      });

      try {
        await registerStorageObjectFn({
          fileId: uploadResult.fileId,
          provider: "r2",
          objectKey: uploadResult.objectKey,
          projectId: projectAccess?.id ?? null,
          uploadedById: user.id,
          fileName: file.name,
          mimeType: canonicalMime,
          sizeBytes: buffer.length,
          status: "VERIFIED",
          verifiedAt: new Date(),
        });
      } catch (regErr) {
        await deleteFileFromStorageFn(uploadResult.fileId).catch(() => {});
        throw regErr;
      }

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

    try {
      await registerStorageObjectFn({
        fileId: uploadResult.fileId,
        provider: "google_drive",
        objectKey: uploadResult.fileId,
        projectId: projectAccess?.id ?? null,
        uploadedById: user.id,
        fileName: file.name,
        mimeType: canonicalMime,
        sizeBytes: buffer.length,
        status: "VERIFIED",
        verifiedAt: new Date(),
      });
    } catch (regErr) {
      await deleteFileFromStorageFn(uploadResult.fileId).catch(() => {});
      throw regErr;
    }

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
