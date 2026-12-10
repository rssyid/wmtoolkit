"use client";

import React, { useState } from "react";
import { ChevronDown, FileDown, FileText, FileType2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportProjectApprovalSheetDocx } from "@/lib/approval-sheet-docx";
import { exportProjectApprovalSheetPdf } from "@/lib/approval-sheet-pdf";
import { cn } from "@/lib/utils";
import type { AFCEDocument, Project } from "@/types";

export interface ApprovalSheetDownloadButtonProps {
  project: Project;
  afce?: AFCEDocument;
  generatedBy?: string;
  size?: "sm" | "default";
  variant?: "outline" | "default";
  align?: "start" | "end";
  compactLabel?: boolean;
  className?: string;
}

export function ApprovalSheetDownloadButton({
  project,
  afce,
  generatedBy,
  size = "sm",
  variant = "outline",
  align = "end",
  compactLabel = false,
  className,
}: ApprovalSheetDownloadButtonProps) {
  const [downloadingFormat, setDownloadingFormat] = useState<
    "pdf" | "docx" | null
  >(null);

  const isBusy = downloadingFormat !== null;

  const handleDownload = async (format: "pdf" | "docx") => {
    if (isBusy) return;
    setDownloadingFormat(format);

    try {
      const meta = {
        generatedAt: new Date(),
        generatedBy: generatedBy?.trim() || undefined,
      };
      const fileName =
        format === "pdf"
          ? await exportProjectApprovalSheetPdf(project, afce, meta)
          : await exportProjectApprovalSheetDocx(project, afce, meta);

      toast.success(`Lembar persetujuan diunduh sebagai ${fileName}.`);
    } catch (error) {
      console.error("Gagal mengunduh Lembar Persetujuan Proyek:", error);
      toast.error(
        "Dokumen lembar persetujuan belum bisa dibuat. Silakan coba lagi."
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const buttonLabel =
    downloadingFormat === "pdf"
      ? "Menyiapkan PDF..."
      : downloadingFormat === "docx"
      ? "Menyiapkan Word..."
      : "Lembar persetujuan";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          isLoading={isBusy}
          disabled={isBusy}
          aria-label="Unduh lembar persetujuan proyek (PDF atau Word)"
          className={cn("cursor-pointer gap-1.5", className)}
        >
          {!isBusy && (
            <FileDown
              className="h-3.5 w-3.5 shrink-0 text-ink-secondary"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          <span className={compactLabel ? "hidden sm:inline" : undefined}>
            {buttonLabel}
          </span>
          {compactLabel && (
            <span className="sm:hidden">
              {isBusy ? buttonLabel : "Persetujuan"}
            </span>
          )}
          {!isBusy && (
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-ink-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={align} className="w-60">
        <DropdownMenuLabel>Format lembar persetujuan</DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem
          disabled={isBusy}
          onSelect={() => {
            void handleDownload("pdf");
          }}
          className="items-start gap-2.5 py-2"
        >
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="font-medium text-ink-primary">Unduh PDF (.pdf)</div>
            <div className="text-[11px] text-ink-muted">
              Siap cetak dan arsip A4
            </div>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          disabled={isBusy}
          onSelect={() => {
            void handleDownload("docx");
          }}
          className="items-start gap-2.5 py-2"
        >
          <FileType2
            className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="font-medium text-ink-primary">
              Unduh Word (.docx)
            </div>
            <div className="text-[11px] text-ink-muted">
              Bisa diedit di Microsoft Word
            </div>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
