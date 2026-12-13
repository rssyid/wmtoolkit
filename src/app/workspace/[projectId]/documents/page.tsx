"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  FileText,
  UploadCloud,
  Link2,
  ExternalLink,
  FolderOpen,
  Trash2,
  Search,
  Filter,
  Cloud,
  Download,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { GDriveLinkDialog } from "@/components/documents/gdrive-link-dialog";
import { GDriveUploadDialog } from "@/components/documents/gdrive-upload-dialog";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { ProjectAttachment } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { getProjectDriveFolderAction } from "@/server/actions/projects";
import { isR2FileId } from "@/lib/storage-utils";
import { toast } from "sonner";

export default function DocumentsTab() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const { projects } = useProjectsWorkflowState();
  const { canApproveProject, canManageSystem, userProfile } =
    useUserUiState();
  const {
    attachmentsByProject,
    attachmentCountsByProject,
    loadedCollaborationProjects,
    loadingCollaborationProjects,
    collaborationErrorByProject,
    ensureProjectCollaborationLoaded,
    deleteAttachment,
  } = useProjectCollaborationState();

  useEffect(() => {
    if (projectId) {
      void ensureProjectCollaborationLoaded(projectId);
    }
  }, [projectId, ensureProjectCollaborationLoaded]);

  const project = projects.find((p) => p.id === projectId);
  const canUploadDocs = canApproveProject(project);

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [openingDriveFolder, setOpeningDriveFolder] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleOpenDriveFolder = async () => {
    setOpeningDriveFolder(true);
    try {
      const res = await getProjectDriveFolderAction(projectId);
      if (res.success && res.webViewLink) {
        window.open(res.webViewLink, "_blank", "noopener,noreferrer");
      } else if (res.success && res.provider === "r2") {
        toast.info(res.message || "Berkas proyek tersimpan terpusat di Cloudflare R2.");
      } else {
        toast.error(res.message || "Folder penyimpanan belum bisa dibuka. Silakan coba lagi.");
      }
    } catch {
      toast.error("Terjadi gangguan saat membuka folder penyimpanan. Silakan coba lagi.");
    } finally {
      setOpeningDriveFolder(false);
    }
  };

  if (!project) return null;

  const isCollabLoaded = Boolean(loadedCollaborationProjects[projectId]);
  const isCollabLoading = Boolean(loadingCollaborationProjects[projectId]) && !isCollabLoaded;
  const collabError = collaborationErrorByProject[projectId] || null;
  const projectAttachments = attachmentsByProject[projectId] ?? [];
  const totalDocCount = attachmentCountsByProject[projectId] ?? projectAttachments.length;

  const filteredAttachments = projectAttachments.filter((att) => {
    const matchesSearch =
      searchTerm.trim() === "" ||
      att.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (att.category && att.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (att.docNumber && att.docNumber.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesSource = sourceFilter === "ALL" || att.source === sourceFilter;
    return matchesSearch && matchesSource;
  });

  const countDriveLink = projectAttachments.filter(
    (a) => a.source === "GOOGLE_DRIVE_LINK"
  ).length;
  const countUpload = projectAttachments.filter((a) => a.source === "UPLOAD").length;

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const ok = await deleteAttachment(deleteTarget.id);
      if (ok) {
        toast.success("Dokumen sudah dihapus dari proyek.");
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: CompactColumn<ProjectAttachment>[] = [
    {
      key: "fileName",
      header: "Nama dokumen",
      accessor: (att) => (
        <div className="flex items-center gap-2 font-semibold text-ink-primary">
          <FileText className="w-4 h-4 text-status-danger-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-[240px]" title={att.fileName}>
            {att.fileName}
          </span>
        </div>
      ),
    },
    {
      key: "source",
      header: "Sumber",
      accessor: (att) => (
        <StatusPill
          status={att.source === "GOOGLE_DRIVE_LINK" ? "Tautan Drive" : "Unggahan cloud"}
          tone={att.source === "GOOGLE_DRIVE_LINK" ? "info" : "success"}
          size="sm"
        />
      ),
    },
    {
      key: "category",
      header: "Kategori",
      accessor: (att) => (
        <span className="text-xs px-2 py-0.5 rounded bg-sidebar border border-line-subtle text-ink-primary">
          {att.category || "Dokumen Proyek"}
        </span>
      ),
    },
    {
      key: "docNumber",
      header: "Nomor dokumen",
      accessor: (att) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {att.docNumber || "-"}
        </span>
      ),
    },
    {
      key: "uploadedAt",
      header: "Tanggal unggah",
      numeric: true,
      accessor: (att) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(att.uploadedAt.split("T")[0])}
        </span>
      ),
    },
    {
      key: "fileSize",
      header: "Ukuran",
      numeric: true,
      accessor: (att) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {att.fileSize || "-"}
        </span>
      ),
    },
    {
      key: "uploadedBy",
      header: "Pengunggah",
      accessor: (att) => (
        <span className="text-xs text-ink-secondary">{att.uploadedBy}</span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (att) => {
        const canRemove =
          canManageSystem || (canUploadDocs && att.uploadedBy === userProfile.fullName);
        const isDriveItem =
          att.source === "GOOGLE_DRIVE_LINK" ||
          (!isR2FileId(att.googleDriveFileId) && att.fileUrl.includes("drive.google.com"));
        return (
          <div className="flex items-center justify-end gap-1.5">
            {att.fileUrl && (
              <a
                href={att.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-md text-xs gap-1 text-status-info-text border border-status-info-border bg-status-info-bg hover:opacity-90 font-medium transition-colors duration-150"
              >
                <Cloud className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{isDriveItem ? "Drive" : "Buka"}</span>
                <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              </a>
            )}

            <AttachmentPreview
              filename={att.fileName}
              fileUrl={att.fileUrl}
              fileId={att.googleDriveFileId || undefined}
              mimeType={att.mimeType}
              title={att.fileName}
              category={att.category}
              docNumber={att.docNumber}
              uploadedBy={att.uploadedBy}
              uploadedAt={att.uploadedAt}
              size={att.fileSize}
              variant="button"
            />

            {att.googleDriveFileId && (
              <a
                href={`/api/files/${encodeURIComponent(
                  att.googleDriveFileId
                )}/download?name=${encodeURIComponent(att.fileName)}`}
                download={att.fileName}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-md text-xs gap-1 text-brand-subtle-text border border-brand-border bg-brand-subtle hover:opacity-90 font-medium transition-colors duration-150"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Unduh</span>
              </a>
            )}

            {canRemove && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Hapus lampiran ${att.fileName}`}
                onClick={() => setDeleteTarget({ id: att.id, name: att.fileName })}
                className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {/* KPI Ringkas Dokumen */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Total dokumen
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {totalDocCount}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">Semua berkas proyek</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-brand-subtle text-brand-subtle-text border border-brand-border flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Tautan Google Drive
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">{countDriveLink}</p>
              <p className="text-[11px] text-ink-muted mt-0.5">Berkas eksternal</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-status-info-bg text-status-info-text border border-status-info-border flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Unggahan langsung
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">{countUpload}</p>
              <p className="text-[11px] text-ink-muted mt-0.5">Unggahan terkelola</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center shrink-0">
              <UploadCloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Folder Drive proyek
              </p>
              <p
                className="text-xs font-semibold text-ink-primary truncate font-mono tabular-nums"
                title={`[${project.code}] ${project.name}`}
              >
                [{project.code}] {project.name}
              </p>
              <button
                type="button"
                onClick={handleOpenDriveFolder}
                disabled={openingDriveFolder}
                className="min-h-[44px] sm:min-h-6 text-xs text-brand-subtle-text font-medium inline-flex items-center gap-1 hover:underline rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{openingDriveFolder ? "Membuka folder..." : "Buka folder Drive"}</span>
                <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="w-9 h-9 rounded-lg bg-brand-subtle text-brand-subtle-text border border-brand-border flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabel Repositori Dokumen */}
      <Card className="border-line bg-surface overflow-hidden">
        <CardHeader className="p-4 border-b border-line-subtle flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
              <CardTitle className="text-sm font-semibold text-ink-primary">
                Daftar dokumen proyek
              </CardTitle>
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Arsip persetujuan AFCE SAP, SPK kontraktor, BAST, gambar DED, survey, dan tautan Google Drive.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={openingDriveFolder}
              onClick={handleOpenDriveFolder}
              className="h-9 gap-1.5 text-xs"
            >
              <FolderOpen className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
              <span>Folder Drive</span>
              <ExternalLink className="w-3 h-3 opacity-70" strokeWidth={1.75} aria-hidden="true" />
            </Button>

            {canUploadDocs && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setLinkDialogOpen(true)}
                  className="h-9 gap-1.5 text-xs border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
                >
                  <Link2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tautkan Google Drive
                </Button>

                <Button
                  size="sm"
                  onClick={() => setUploadDialogOpen(true)}
                  className="h-9 gap-1.5 text-xs"
                >
                  <UploadCloud className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Unggah dokumen
                </Button>
              </>
            )}
          </div>
        </CardHeader>

        <div className="p-3 border-b border-line-subtle bg-sidebar/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ink-muted pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama berkas, nomor dokumen, kategori..."
              aria-label="Cari dokumen proyek"
              className="pl-8 text-xs h-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-secondary flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Sumber:
            </span>
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger aria-label="Filter sumber dokumen" className="h-9 w-56 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">Semua sumber ({projectAttachments.length})</SelectItem>
                <SelectItem value="GOOGLE_DRIVE_LINK" className="text-xs">Tautan Google Drive ({countDriveLink})</SelectItem>
                <SelectItem value="UPLOAD" className="text-xs">Unggahan cloud ({countUpload})</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          <CompactTable
            columns={columns}
            data={filteredAttachments}
            keyExtractor={(att) => att.id}
            isLoading={isCollabLoading}
            loadingMessage="Memuat daftar dokumen proyek..."
            error={!isCollabLoaded ? collabError : null}
            emptyState={{
              title: "Belum ada dokumen yang cocok",
              description: "Tautkan tautan Google Drive atau unggah dokumen proyek menggunakan tombol di atas.",
            }}
            className="border-0 rounded-none"
          />
        </CardContent>
      </Card>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Hapus dokumen proyek</DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-1">
              Berkas <strong className="text-ink-primary">{deleteTarget?.name}</strong> akan dihapus permanen dari daftar dokumen proyek ini.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="h-9 text-xs"
            >
              {isDeleting ? "Menghapus dokumen..." : "Hapus dokumen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GDriveLinkDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        projectId={projectId}
      />

      <GDriveUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        projectId={projectId}
      />
    </div>
  );
}
