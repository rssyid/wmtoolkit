import { NextRequest, NextResponse } from "next/server";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth-guard";
import { validateUploadFileMeta } from "@/lib/upload-validation";
import { CloudflareR2Error, createR2PresignedUpload } from "@/server/cloudflare-r2";
import { getActiveStorageProvider, isStorageConfigured } from "@/server/storage";

export const maxDuration = 30;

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

    const body = (await req.json().catch(() => null)) as {
      fileName?: unknown;
      mimeType?: unknown;
      size?: unknown;
      projectId?: unknown;
    } | null;

    if (!body || typeof body.fileName !== "string" || typeof body.size !== "number") {
      return NextResponse.json(
        { success: false, error: "Payload permintaan unggah tidak valid." },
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

    const provider = getActiveStorageProvider();
    if (provider !== "r2") {
      return NextResponse.json({
        success: true,
        mode: "server_proxy",
      });
    }

    let projectCode: string | undefined;
    if (projectId) {
      const project = await db.project.findUnique({
        where: { id: projectId },
        select: { projectCode: true },
      });
      projectCode = project?.projectCode;
    }

    const presigned = await createR2PresignedUpload({
      fileName,
      mimeType,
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
    const message =
      error instanceof Error ? error.message : "Gagal menyiapkan tautan unggah cloud.";
    const status = error instanceof CloudflareR2Error ? error.statusCode : 500;
    console.error("Kesalahan API Presign Upload:", error);
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
