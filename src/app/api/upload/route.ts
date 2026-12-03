import { NextRequest, NextResponse } from "next/server";
import {
  uploadFileToGoogleDrive,
  getOrCreateGoogleDriveFolder,
  resolveGoogleDriveFolderId,
  GoogleDriveError,
} from "@/server/google-drive";
import { CloudflareR2Error, uploadBufferToR2 } from "@/server/cloudflare-r2";
import { getActiveStorageProvider, isStorageConfigured } from "@/server/storage";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth-guard";
import { validateUploadFileMeta } from "@/lib/upload-validation";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }

    if (user.role === "VIEWER") {
      return NextResponse.json(
        { success: false, error: "Peran VIEWER tidak memiliki izin untuk mengunggah berkas." },
        { status: 403 }
      );
    }

    if (!isStorageConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "Penyimpanan berkas cloud belum dikonfigurasi pada server. Hubungi administrator.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const projectId = (formData.get("projectId") as string | null) || undefined;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "Tidak ada berkas yang dipilih untuk diunggah." },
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

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const provider = getActiveStorageProvider();

    if (provider === "r2") {
      let projectCode: string | undefined;
      if (projectId) {
        const project = await db.project.findUnique({
          where: { id: projectId },
          select: { projectCode: true },
        });
        projectCode = project?.projectCode;
      }

      const uploadResult = await uploadBufferToR2({
        buffer,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        projectCode,
      });

      return NextResponse.json({
        success: true,
        data: {
          ...uploadResult,
          uploaderName: user.name,
        },
      });
    }

    let targetFolderId: string | undefined = resolveGoogleDriveFolderId();
    let projectFolderName: string | undefined;
    let projectFolderViewLink: string | undefined;

    if (projectId) {
      const project = await db.project.findUnique({
        where: { id: projectId },
        select: { id: true, projectCode: true, name: true },
      });

      if (project) {
        projectFolderName = `[${project.projectCode}] ${project.name}`.trim();
        const folderInfo = await getOrCreateGoogleDriveFolder({
          folderName: projectFolderName,
          parentFolderId: targetFolderId,
        });
        targetFolderId = folderInfo.id;
        projectFolderViewLink = folderInfo.webViewLink;
      }
    }

    const uploadResult = await uploadFileToGoogleDrive({
      buffer,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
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
    const message = error instanceof Error ? error.message : "Gagal mengunggah berkas ke penyimpanan cloud.";
    const status =
      error instanceof CloudflareR2Error || error instanceof GoogleDriveError
        ? error.statusCode
        : 500;
    console.error("Kesalahan API Upload Cloud:", error);
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
