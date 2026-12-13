"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UploadCloud, CheckCircle2, File, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { ProjectAttachment } from "@/types";
import { uploadFileToApi } from "@/lib/upload-client";
import { validateUploadFileMeta } from "@/lib/upload-validation";
import { toast } from "sonner";

interface GDriveUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSaveAttachment?: (attachment: Omit<ProjectAttachment, "id" | "uploadedAt">) => void;
}

const CATEGORY_OPTIONS = [
  "Survey Lapangan dan Kontur",
  "Spesifikasi Teknis Material",
  "Gambar As-Built atau DED",
  "Dokumen PR SAP",
  "Dokumen PO dan Kontrak",
  "SPK Kontraktor Rekanan",
  "Berita Acara (BAST)",
  "Laporan Uji Laboratorium",
  "Dokumentasi Foto Lapangan",
  "Lainnya",
];

export function GDriveUploadDialog({
  open,
  onOpenChange,
  projectId,
  onSaveAttachment,
}: GDriveUploadDialogProps) {
  const { userProfile } = useUserUiState();
  const { addAttachment } = useProjectCollaborationState();
  const { projects } = useProjectsWorkflowState();
  const project = projects.find((p) => p.id === projectId);

  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState("Berita Acara (BAST)");
  const [docNumber, setDocNumber] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const resetForm = useCallback(() => {
    setFileName("");
    setSelectedFile(null);
    setCategory("Berita Acara (BAST)");
    setDocNumber("");
    setFileSize("");
    setUploadProgress(0);
  }, []);

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open, resetForm]);

  useEffect(() => {
    resetForm();
  }, [projectId, resetForm]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (uploading) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUploadFileMeta({
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      toast.error(validation.error);
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    const sizeKb = file.size / 1024;
    setFileSize(
      sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`
    );
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;

    if (!selectedFile) {
      toast.error("Pilih berkas dari perangkat Anda terlebih dahulu.");
      return;
    }

    if (!fileName.trim()) {
      toast.error("Isi nama tampilan berkas terlebih dahulu.");
      return;
    }

    setUploading(true);
    setUploadProgress(25);

    try {
      setUploadProgress(55);
      const result = await uploadFileToApi({
        file: selectedFile,
        projectId,
      });

      setUploadProgress(85);
      if (!result.ok) {
        throw new Error(result.error);
      }

      setUploadProgress(100);
      const uploadedData = result.data;

      const newAttachmentData: Omit<ProjectAttachment, "id" | "uploadedAt"> = {
        projectId,
        source: "UPLOAD",
        fileName: fileName.trim() || uploadedData.fileName,
        fileUrl: uploadedData.webViewLink,
        fileSize: uploadedData.fileSize || fileSize,
        mimeType: uploadedData.mimeType || selectedFile.type || "application/octet-stream",
        category,
        docNumber: docNumber.trim() || undefined,
        googleDriveFileId: uploadedData.fileId,
        uploadedBy: userProfile.fullName,
      };

      if (onSaveAttachment) {
        onSaveAttachment(newAttachmentData);
      } else {
        const saved = await addAttachment(newAttachmentData);
        if (!saved) {
          throw new Error("Berkas sudah diunggah, tetapi datanya belum tercatat di proyek. Silakan coba lagi.");
        }
        toast.success(
          `Dokumen sudah diunggah ke penyimpanan proyek ${
            uploadedData.folderName || project?.name || ""
          }.`.trim()
        );
      }

      setUploading(false);
      resetForm();
      onOpenChange(false);
    } catch (err: unknown) {
      console.error("Upload error:", err);
      toast.error(
        err instanceof Error ? err.message : "Berkas belum bisa diunggah. Periksa koneksi Anda lalu coba lagi."
      );
      setUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !uploading && onOpenChange(val)}>
      <DialogContent scrollable className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-subtle border border-brand-border flex items-center justify-center text-brand-subtle-text shrink-0">
              <UploadCloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base">Unggah dokumen proyek</DialogTitle>
              <DialogDescription className="text-xs truncate">
                Folder tujuan:{" "}
                <span className="font-mono tabular-nums text-brand-subtle-text font-semibold">
                  [{project?.code || "PROYEK"}] {project?.name || ""}
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <DialogBody className="space-y-3 text-xs">
            <div className="p-3 border-2 border-dashed border-line rounded-lg text-center bg-sidebar hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:border-brand transition-colors duration-150 cursor-pointer relative">
              <input
                type="file"
                aria-label="Pilih berkas untuk diunggah"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv,.docx,.doc,.txt,.dwg"
                disabled={uploading}
                onChange={handleFileSelect}
                className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
              <UploadCloud className="w-6 h-6 text-brand-subtle-text mx-auto mb-1" strokeWidth={1.75} aria-hidden="true" />
              {selectedFile ? (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-brand-subtle-text">
                    <File className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate max-w-[240px]">{selectedFile.name}</span>
                    <span className="text-[11px] text-ink-muted tabular-nums">({fileSize})</span>
                  </div>
                  <p className="text-[11px] text-ink-muted">Klik untuk mengganti berkas</p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-ink-primary">
                    Pilih berkas dari perangkat Anda
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    PDF, PNG, JPG, WebP, XLSX, CSV, DOCX, atau DWG (maksimal 15 MB)
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="gdrive-upload-name" className="font-semibold text-ink-primary block">
                Nama tampilan berkas <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="gdrive-upload-name"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Contoh: Berita_Acara_Serah_Terima_BAST.pdf"
                className="text-xs h-9"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="gdrive-upload-cat" className="font-semibold text-ink-primary block">
                  Kategori dokumen
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="gdrive-upload-cat" className="text-xs h-9">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((cat) => (
                      <SelectItem key={cat} value={cat} className="text-xs">
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label htmlFor="gdrive-upload-doc" className="font-semibold text-ink-primary block">
                  Nomor registrasi atau SAP
                </label>
                <Input
                  id="gdrive-upload-doc"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Contoh: BAST-01/2026"
                  className="text-xs font-mono tabular-nums h-9"
                />
              </div>
            </div>

            {uploading && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span className="flex items-center gap-1.5 font-medium text-ink-primary">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Mengunggah berkas...
                  </span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-1.5" />
              </div>
            )}

            <div className="rounded-md border border-line-subtle px-3 py-2 bg-sidebar flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div className="text-[11px] text-ink-secondary">
                Berkas disimpan di penyimpanan proyek dan bisa dibuka oleh anggota tim (maksimal 15 MB).
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => onOpenChange(false)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={uploading || !selectedFile || !fileName.trim()}
              className="h-9 text-xs gap-1"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Mengunggah berkas...
                </>
              ) : (
                "Unggah berkas"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
