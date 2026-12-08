import {
  resolveCanonicalUploadMimeType,
  validateUploadFileMeta,
} from "@/lib/upload-validation";

export interface UploadedDriveFileData {
  fileId: string;
  fileName: string;
  webViewLink: string;
  webContentLink?: string;
  mimeType: string;
  fileSize?: string;
  uploaderName?: string;
  folderId?: string;
  folderName?: string;
  folderViewLink?: string;
}

export type UploadApiResult =
  | { ok: true; data: UploadedDriveFileData }
  | { ok: false; error: string };

/** Mem-parsing respons endpoint /api/upload secara aman termasuk error non-JSON seperti HTTP 413 Vercel. */
export function parseUploadResponse(status: number, rawBody: string): UploadApiResult {
  if (status === 413) {
    return {
      ok: false,
      error:
        "Ukuran berkas melebihi batas unggah langsung server (maks. 4,5 MB di Vercel). Kompres berkas atau unggah manual ke Google Drive lalu tempel tautannya.",
    };
  }

  const trimmed = rawBody.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as {
        success?: boolean;
        data?: UploadedDriveFileData;
        error?: unknown;
      };

      if (status >= 200 && status < 300 && parsed.success === true && parsed.data) {
        return { ok: true, data: parsed.data };
      }

      if (typeof parsed.error === "string" && parsed.error.trim()) {
        return { ok: false, error: parsed.error };
      }
    } catch {
      // Abaikan kegagalan parse JSON dan gunakan pemetaan status HTTP di bawah.
    }
  }

  if (status === 401) {
    return {
      ok: false,
      error: "Sesi Anda telah berakhir. Silakan login kembali.",
    };
  }

  if (status === 403) {
    return {
      ok: false,
      error: "Anda tidak memiliki izin untuk mengunggah berkas.",
    };
  }

  if (status === 502 || status === 504) {
    return {
      ok: false,
      error: "Koneksi ke server penyimpanan cloud timeout atau terganggu. Coba ulangi beberapa saat lagi.",
    };
  }

  return {
    ok: false,
    error: `Gagal mengunggah berkas ke penyimpanan cloud (HTTP ${status}).`,
  };
}

interface PresignApiPayload {
  success?: boolean;
  mode?: "r2_presigned" | "server_proxy";
  data?: UploadedDriveFileData & { uploadUrl?: string };
  error?: string;
}

const SAFE_PROXY_FALLBACK_BYTES = 4 * 1024 * 1024;

/** Mengunggah berkas lewat endpoint proxy server /api/upload. */
async function uploadViaServerProxy(params: {
  file: File;
  projectId?: string;
}): Promise<UploadApiResult> {
  try {
    const formData = new FormData();
    formData.append("file", params.file);
    if (params.projectId) {
      formData.append("projectId", params.projectId);
    }

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    const rawText = await res.text();
    return parseUploadResponse(res.status, rawText);
  } catch {
    return {
      ok: false,
      error: "Gagal terhubung ke server saat mengunggah berkas.",
    };
  }
}

/**
 * Mengunggah berkas ke penyimpanan cloud (Cloudflare R2 presigned PUT URL
 * atau fallback proxy server) dengan validasi awal dan penanganan galat aman.
 */
export async function uploadFileToApi(params: {
  file: File;
  projectId?: string;
}): Promise<UploadApiResult> {
  const validation = validateUploadFileMeta({
    fileName: params.file.name,
    mimeType: params.file.type,
    size: params.file.size,
  });

  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  try {
    const canonicalMime = resolveCanonicalUploadMimeType(params.file.name, params.file.type);
    const presignRes = await fetch("/api/upload/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: params.file.name,
        mimeType: canonicalMime,
        size: params.file.size,
        projectId: params.projectId,
      }),
    });

    const rawPresignText = await presignRes.text();
    let presignJson: PresignApiPayload | null = null;
    if (rawPresignText.trim()) {
      try {
        presignJson = JSON.parse(rawPresignText) as PresignApiPayload;
      } catch {
        presignJson = null;
      }
    }

    if (!presignRes.ok || !presignJson?.success) {
      return parseUploadResponse(presignRes.status, rawPresignText);
    }

    if (presignJson.mode === "r2_presigned" && presignJson.data?.uploadUrl) {
      const { uploadUrl, ...fileData } = presignJson.data;
      try {
        const putRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": fileData.mimeType || "application/octet-stream",
          },
          body: params.file,
        });

        if (putRes.ok) {
          return { ok: true, data: fileData };
        }

        if (params.file.size <= SAFE_PROXY_FALLBACK_BYTES) {
          return await uploadViaServerProxy(params);
        }

        return {
          ok: false,
          error: `Gagal mengunggah berkas ke Cloudflare R2 (HTTP ${putRes.status}). Periksa izin API Token dan CORS Policy bucket R2.`,
        };
      } catch {
        if (params.file.size <= SAFE_PROXY_FALLBACK_BYTES) {
          return await uploadViaServerProxy(params);
        }
        return {
          ok: false,
          error:
            "Gagal mengunggah langsung ke Cloudflare R2 (periksa pengaturan CORS Policy bucket R2 untuk domain aplikasi). Lihat docs/CLOUDFLARE-R2-SETUP.md.",
        };
      }
    }

    return await uploadViaServerProxy(params);
  } catch {
    return {
      ok: false,
      error: "Gagal terhubung ke server saat menyiapkan unggahan berkas.",
    };
  }
}
