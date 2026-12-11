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
        "Ukuran berkas melebihi batas unggah langsung server (maksimal 4,5 MB). Perkecil ukuran berkas atau unggah ke Google Drive lalu tempel tautannya.",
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
      error: "Sesi Anda sudah berakhir. Silakan masuk kembali.",
    };
  }

  if (status === 403) {
    return {
      ok: false,
      error: "Akun Anda belum memiliki izin untuk mengunggah berkas.",
    };
  }

  if (status === 502 || status === 504) {
    return {
      ok: false,
      error: "Koneksi ke server penyimpanan terputus atau melewati batas waktu. Silakan coba lagi.",
    };
  }

  return {
    ok: false,
    error: `Berkas belum bisa diunggah ke penyimpanan (kode HTTP ${status}). Silakan coba lagi.`,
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
    const trimmedProjectId = params.projectId?.trim();
    if (trimmedProjectId) {
      formData.append("projectId", trimmedProjectId);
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
      error: "Koneksi ke server terputus saat mengunggah berkas. Silakan coba lagi.",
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
        projectId: params.projectId?.trim() || undefined,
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
          error: `Berkas belum bisa diunggah ke Cloudflare R2 (kode HTTP ${putRes.status}). Periksa izin token API dan kebijakan CORS bucket R2.`,
        };
      } catch {
        if (params.file.size <= SAFE_PROXY_FALLBACK_BYTES) {
          return await uploadViaServerProxy(params);
        }
        return {
          ok: false,
          error:
            "Berkas belum bisa diunggah langsung ke Cloudflare R2. Periksa pengaturan CORS bucket R2 pada docs/CLOUDFLARE-R2-SETUP.md.",
        };
      }
    }

    return await uploadViaServerProxy(params);
  } catch {
    return {
      ok: false,
      error: "Koneksi ke server terputus saat menyiapkan unggahan. Silakan coba lagi.",
    };
  }
}
