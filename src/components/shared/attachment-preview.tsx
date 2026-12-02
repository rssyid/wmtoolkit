"use client";

import React, { useState } from "react";
import {
  FileText,
  Eye,
  Download,
  Image as ImageIcon,
  ExternalLink,
  Cloud,
  CheckCircle2,
  FileSpreadsheet,
  FileCode,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export interface AttachmentPreviewProps {
  filename?: string;
  fileUrl?: string;
  fileId?: string;
  mimeType?: string;
  type?: string;
  title?: string;
  description?: string;
  size?: string;
  category?: string;
  uploadedBy?: string;
  uploadedAt?: string;
  docNumber?: string;
  variant?: "badge" | "button" | "icon";
  className?: string;
}

function extractFileId(urlOrId?: string | null): string | null {
  if (!urlOrId) return null;
  const str = urlOrId.trim();

  if (/^[a-zA-Z0-9_-]{25,50}$/.test(str)) {
    return str;
  }

  const fileDMatch = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch?.[1]) return fileDMatch[1];

  const idParamMatch = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  return null;
}

export function AttachmentPreview({
  filename = "Dokumen",
  fileUrl,
  fileId,
  mimeType,
  type,
  title,
  description = "Pratinjau lampiran dokumen proyek WM-Toolkit.",
  size,
  category,
  uploadedBy,
  docNumber,
  variant = "badge",
  className = "",
}: AttachmentPreviewProps) {
  const [open, setOpen] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(true);
  const [mediaError, setMediaError] = useState(false);

  React.useEffect(() => {
    if (open) {
      setLoadingMedia(true);
      setMediaError(false);
    }
  }, [open, filename, fileUrl, fileId]);

  const cleanFileId = fileId || extractFileId(fileUrl) || "";
  const isImage =
    mimeType?.startsWith("image/") ||
    /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(filename) ||
    Boolean(fileUrl && /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(fileUrl));
  const isCad = /\.dwg$/i.test(filename);
  const isExcel = /\.(xlsx|xls|csv)$/i.test(filename);

  const safeExternalUrl =
    fileUrl && (fileUrl.startsWith("https://") || fileUrl.startsWith("/api/files/"))
      ? fileUrl
      : undefined;

  const driveViewUrl =
    safeExternalUrl ||
    (cleanFileId ? `https://drive.google.com/file/d/${cleanFileId}/view` : undefined);
  const driveEmbedPreviewUrl = cleanFileId
    ? `https://drive.google.com/file/d/${cleanFileId}/preview`
    : undefined;
  const directApiPreviewUrl = cleanFileId
    ? `/api/files/${encodeURIComponent(cleanFileId)}/preview?name=${encodeURIComponent(filename)}`
    : safeExternalUrl;
  const downloadApiUrl = cleanFileId
    ? `/api/files/${encodeURIComponent(cleanFileId)}/download?name=${encodeURIComponent(filename)}`
    : safeExternalUrl;

  const handleDownload = () => {
    if (!downloadApiUrl) {
      toast.error("Berkas atau tautan unduhan tidak tersedia pada server.");
      return;
    }
    const link = document.createElement("a");
    link.href = downloadApiUrl;
    link.download = filename;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const dialogTitle = title || filename;

  return (
    <>
      {variant === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Lihat pratinjau ${filename}`}
          onClick={() => setOpen(true)}
          className={`h-8 w-8 text-ink-muted hover:text-brand-subtle-text hover:bg-brand-subtle ${className}`}
          title={`Lihat pratinjau: ${filename}`}
        >
          <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Button>
      ) : variant === "button" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          className={`h-8 px-2.5 text-xs gap-1.5 ${className}`}
        >
          <Eye className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <span>Pratinjau</span>
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md bg-sidebar hover:bg-surface-hover text-ink-primary transition-colors duration-150 border border-line-subtle max-w-full truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${className}`}
          title={`Lihat pratinjau: ${filename}`}
        >
          {isImage ? (
            <ImageIcon className="w-3.5 h-3.5 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : isCad ? (
            <FileCode className="w-3.5 h-3.5 text-status-warning-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : isExcel ? (
            <FileSpreadsheet className="w-3.5 h-3.5 text-status-success-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-status-danger-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="truncate max-w-[160px] sm:max-w-[220px]">{filename}</span>
          <Eye className="w-3 h-3 text-ink-muted ml-0.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-4 sm:p-6 overflow-hidden">
          <DialogHeader className="border-b border-line-subtle pb-3 shrink-0">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-subtle text-brand-subtle-text border border-brand-border flex items-center justify-center shrink-0">
                  {isImage ? (
                    <ImageIcon className="w-4 h-4 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <FileText className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-sm sm:text-base font-semibold text-ink-primary truncate max-w-[320px] sm:max-w-[500px]">
                    {dialogTitle}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-ink-secondary flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{description}</span>
                    {size && (
                      <>
                        <span>/</span>
                        <span className="font-mono tabular-nums">{size}</span>
                      </>
                    )}
                    {category && (
                      <>
                        <span>/</span>
                        <span className="text-brand-subtle-text font-medium">
                          {category}
                        </span>
                      </>
                    )}
                  </DialogDescription>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2 px-3 bg-sidebar rounded-md text-[11px] shrink-0 border border-line-subtle">
            <div>
              <span className="text-ink-muted block text-[10px] uppercase font-semibold">
                Nomor Dokumen
              </span>
              <span className="font-mono tabular-nums font-medium text-ink-primary">{docNumber || "-"}</span>
            </div>
            <div>
              <span className="text-ink-muted block text-[10px] uppercase font-semibold">
                Tipe Berkas
              </span>
              <span className="font-medium text-ink-primary">{mimeType || type || "Dokumen"}</span>
            </div>
            <div>
              <span className="text-ink-muted block text-[10px] uppercase font-semibold">
                Pengunggah
              </span>
              <span className="font-medium text-ink-primary truncate block">
                {uploadedBy || "-"}
              </span>
            </div>
            <div>
              <span className="text-ink-muted block text-[10px] uppercase font-semibold">
                Sumber
              </span>
              <span className="font-medium text-brand-subtle-text flex items-center gap-1">
                <Cloud className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> {cleanFileId ? "Google Drive" : "Lampiran"}
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[280px] max-h-[55vh] overflow-hidden rounded-lg border border-line bg-canvas flex flex-col items-center justify-center relative">
            {isImage && directApiPreviewUrl && !mediaError ? (
              <div className="w-full h-full p-2 flex items-center justify-center overflow-auto bg-canvas relative">
                {loadingMedia && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface text-ink-secondary gap-2 z-10">
                    <Loader2 className="w-6 h-6 animate-spin text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-xs">Memuat pratinjau gambar...</span>
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={directApiPreviewUrl}
                  alt={filename}
                  width={800}
                  height={600}
                  className="max-h-[50vh] w-auto h-auto object-contain rounded border border-line-subtle shadow-elevated"
                  onLoad={() => setLoadingMedia(false)}
                  onError={() => {
                    setLoadingMedia(false);
                    setMediaError(true);
                  }}
                />
              </div>
            ) : isImage && mediaError ? (
              <div className="p-8 text-center space-y-2 max-w-md">
                <FileText className="w-10 h-10 text-ink-muted mx-auto" strokeWidth={1.5} aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink-primary">
                  Gambar gagal dimuat
                </h3>
                <p className="text-xs text-ink-secondary">
                  Berkas gambar tidak dapat ditampilkan langsung di pratinjau. Gunakan tombol Unduh atau buka tautan sumber.
                </p>
              </div>
            ) : driveEmbedPreviewUrl ? (
              <div className="w-full h-full relative">
                {loadingMedia && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface text-ink-secondary gap-2 z-10">
                    <Loader2 className="w-6 h-6 animate-spin text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-xs">Memuat pratinjau Google Drive...</span>
                  </div>
                )}
                <iframe
                  src={driveEmbedPreviewUrl}
                  className="w-full h-full min-h-[360px] border-0 rounded"
                  title={filename}
                  onLoad={() => setLoadingMedia(false)}
                  allow="autoplay"
                />
              </div>
            ) : (
              <div className="p-6 text-center space-y-3 text-ink-secondary">
                <div className="w-12 h-12 rounded-full bg-surface border border-line flex items-center justify-center text-brand-subtle-text mx-auto">
                  <FileText className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink-primary">{filename}</p>
                  <p className="text-xs text-ink-secondary max-w-md mx-auto leading-relaxed">
                    {downloadApiUrl
                      ? "Pratinjau langsung tidak tersedia untuk berkas ini. Gunakan tombol Unduh atau buka tautan sumber."
                      : "Hanya nama berkas yang tercatat (belum ada tautan file Google Drive yang tersimpan)."}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-line-subtle shrink-0">
            <div className="text-[11px] text-ink-muted flex items-center gap-1.5 w-full sm:w-auto">
              <CheckCircle2 className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {cleanFileId ? "Terhubung dengan Google Drive" : "Metadata lampiran tercatat"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
              {driveViewUrl && (
                <a
                  href={driveViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-9 px-3 rounded-md text-xs font-medium border border-status-info-border bg-status-info-bg text-status-info-text hover:opacity-90 gap-1.5 transition-colors duration-150"
                >
                  <Cloud className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Buka Sumber</span>
                  <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                </a>
              )}

              {downloadApiUrl && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={handleDownload}
                  className="h-9 text-xs gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Unduh Dokumen
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
                className="h-9 text-xs"
              >
                Tutup
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
