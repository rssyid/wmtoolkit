"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Link2, ExternalLink } from "lucide-react";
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
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { ProjectAttachment } from "@/types";
import { toast } from "sonner";

interface GDriveLinkDialogProps {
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

function extractDriveFileIdFromUrl(url: string): string | undefined {
  const fileDMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch?.[1]) return fileDMatch[1];
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  return undefined;
}

function isValidHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function GDriveLinkDialog({
  open,
  onOpenChange,
  projectId,
  onSaveAttachment,
}: GDriveLinkDialogProps) {
  const { userProfile } = useUserUiState();
  const { addAttachment } = useProjectCollaborationState();

  const [fileUrl, setFileUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [category, setCategory] = useState("Survey Lapangan dan Kontur");
  const [docNumber, setDocNumber] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const resetForm = useCallback(() => {
    setFileUrl("");
    setFileName("");
    setCategory("Survey Lapangan dan Kontur");
    setDocNumber("");
    setFileSize("");
  }, []);

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open, resetForm]);

  useEffect(() => {
    resetForm();
  }, [projectId, resetForm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const trimmedUrl = fileUrl.trim();
    const trimmedName = fileName.trim();

    if (!trimmedUrl || !isValidHttpsUrl(trimmedUrl)) {
      toast.error(
        "Tautan Google Drive harus diawali https:// yang valid. Salin ulang tautan berbagi dari Google Drive."
      );
      return;
    }

    if (!trimmedName) {
      toast.error("Isi nama tampilan dokumen terlebih dahulu.");
      return;
    }

    const cleanName = trimmedName.includes(".") ? trimmedName : `${trimmedName}.pdf`;
    const extractedDriveId = extractDriveFileIdFromUrl(trimmedUrl);

    const newAttachmentData: Omit<ProjectAttachment, "id" | "uploadedAt"> = {
      projectId,
      source: "GOOGLE_DRIVE_LINK",
      fileName: cleanName,
      fileUrl: trimmedUrl,
      fileSize: fileSize.trim() || "",
      mimeType: cleanName.toLowerCase().endsWith(".dwg")
        ? "application/acad"
        : cleanName.toLowerCase().endsWith(".png") ||
          cleanName.toLowerCase().endsWith(".jpg") ||
          cleanName.toLowerCase().endsWith(".jpeg")
        ? "image/jpeg"
        : "application/pdf",
      category,
      docNumber: docNumber.trim() || undefined,
      googleDriveFileId: extractedDriveId,
      uploadedBy: userProfile.fullName,
    };

    if (onSaveAttachment) {
      onSaveAttachment(newAttachmentData);
      resetForm();
      onOpenChange(false);
      return;
    }

    setIsSaving(true);
    try {
      const saved = await addAttachment(newAttachmentData);
      if (saved) {
        toast.success("Tautan Google Drive sudah disimpan ke proyek.");
        resetForm();
        onOpenChange(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSaving) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent scrollable className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-status-info-bg border border-status-info-border flex items-center justify-center text-status-info-text shrink-0">
              <Link2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base">Tautkan dokumen Google Drive</DialogTitle>
              <DialogDescription className="text-xs">
                Masukkan tautan berbagi HTTPS dari Google Drive agar dokumen bisa dibuka oleh anggota tim.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <DialogBody className="space-y-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="gdrive-link-url" className="font-semibold text-ink-primary block">
                Tautan Google Drive (HTTPS) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="gdrive-link-url"
                type="url"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="h-9 text-xs font-mono"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="gdrive-link-name" className="font-semibold text-ink-primary block">
                  Nama tampilan dokumen <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id="gdrive-link-name"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="Contoh: Peta_Kontur_Blok_A12.pdf"
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="gdrive-link-cat" className="font-semibold text-ink-primary block">
                  Kategori dokumen
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="gdrive-link-cat" className="text-xs h-9">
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="gdrive-link-docnum" className="font-semibold text-ink-primary block">
                  Nomor dokumen atau SAP
                </label>
                <Input
                  id="gdrive-link-docnum"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Contoh: SAP-45001928"
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="gdrive-link-size" className="font-semibold text-ink-primary block">
                  Keterangan ukuran (opsional)
                </label>
                <Input
                  id="gdrive-link-size"
                  value={fileSize}
                  onChange={(e) => setFileSize(e.target.value)}
                  placeholder="Contoh: 2,5 MB"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="rounded-md bg-status-info-bg border border-status-info-border px-3 py-2 flex items-start gap-2 text-[11px] text-status-info-text">
              <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Pastikan izin tautan Google Drive minimal diatur ke &quot;Siapa saja yang memiliki tautan (Pelihat)&quot; agar anggota tim bisa membukanya.
              </span>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              isLoading={isSaving}
              disabled={isSaving}
              className="h-9 text-xs"
            >
              {isSaving ? "Menyimpan tautan..." : "Simpan tautan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
