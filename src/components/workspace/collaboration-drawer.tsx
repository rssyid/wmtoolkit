"use client";

import React, { useState } from "react";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import { EmptyState } from "@/components/shared/empty-state";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Paperclip,
  MessageSquare,
  History,
  UploadCloud,
  Link2,
  Trash2,
  FileText,
  Search,
} from "lucide-react";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentList } from "@/components/comments/comment-list";
import { GDriveLinkDialog } from "@/components/documents/gdrive-link-dialog";
import { GDriveUploadDialog } from "@/components/documents/gdrive-upload-dialog";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { useAppState } from "@/context/app-state-context";
import { formatIDDate } from "@/lib/utils";
import { Project } from "@/types";
import { toast } from "sonner";

interface CollaborationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  defaultTab?: "comments" | "documents" | "audit";
}

export function CollaborationDrawer({
  open,
  onOpenChange,
  project,
  defaultTab = "comments",
}: CollaborationDrawerProps) {
  const {
    comments,
    attachments,
    deleteAttachment,
    auditLogs,
    canManageProject,
    canApproveProject,
    canManageSystem,
    userProfile,
  } = useAppState();
  const canEditProjects = canManageProject(project);
  const canUploadAttachments = canApproveProject(project);

  const [activeTab, setActiveTab] = useState<string>(defaultTab);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [docSearch, setDocSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; fileName: string } | null>(null);
  const [isDeletingAtt, setIsDeletingAtt] = useState(false);

  const projectComments = React.useMemo(
    () => (open ? comments.filter((c) => c.projectId === project.id) : []),
    [open, comments, project.id]
  );
  const projectAttachments = React.useMemo(
    () => (open ? attachments.filter((a) => a.projectId === project.id) : []),
    [open, attachments, project.id]
  );
  const projectAuditLogs = React.useMemo(() => {
    if (!open) return [];
    return auditLogs
      .filter((l) => l.projectId === project.id || l.entityId === project.id)
      .slice(0, 30);
  }, [open, auditLogs, project.id]);

  const filteredAttachments = projectAttachments.filter((att) =>
    att.fileName.toLowerCase().includes(docSearch.toLowerCase())
  );

  return (
    <>
      <SlideOverDrawer
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        code={project.code}
        status={<StatusPill status={project.status} size="sm" />}
        title="Kolaborasi, Berkas & Riwayat"
        description={project.name}
      >
        <div className="-mx-4 -mt-4 flex min-h-full flex-col">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex flex-1 flex-col min-h-0"
          >
            <div className="border-b border-line-subtle bg-surface px-4">
              <TabsList variant="view-switcher" className="h-11 w-full justify-start">
                <TabsTrigger variant="view-switcher" value="comments" className="gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Diskusi ({projectComments.length})</span>
                </TabsTrigger>
                <TabsTrigger variant="view-switcher" value="documents" className="gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Berkas ({projectAttachments.length})</span>
                </TabsTrigger>
                {canManageSystem && (
                  <TabsTrigger variant="view-switcher" value="audit" className="gap-1.5">
                    <History className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Audit Trail</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            {/* TAB 1: COMMENTS */}
            <TabsContent
              value="comments"
              className="flex-1 flex flex-col min-h-0 p-4 space-y-4 m-0"
            >
              <div className="border border-line rounded-lg p-3 bg-surface">
                <CommentForm projectId={project.id} />
              </div>
              <div className="flex-1 space-y-3">
                <p className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
                  Riwayat Komentar ({projectComments.length})
                </p>
                <CommentList projectId={project.id} />
              </div>
            </TabsContent>

            {/* TAB 2: DOCUMENTS */}
            <TabsContent
              value="documents"
              className="flex-1 flex flex-col min-h-0 p-4 space-y-3 m-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                  <Input
                    aria-label="Cari berkas lampiran proyek"
                    placeholder="Cari berkas..."
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                {canUploadAttachments && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setLinkDialogOpen(true)}
                      className="h-8 text-xs gap-1"
                    >
                      <Link2 className="w-3 h-3 text-status-info-text" strokeWidth={1.75} aria-hidden="true" /> Link Drive
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setUploadDialogOpen(true)}
                      className="h-8 text-xs gap-1"
                    >
                      <UploadCloud className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Upload
                    </Button>
                  </div>
                )}
              </div>

              <div className="space-y-2 mt-2">
                {filteredAttachments.length === 0 ? (
                  <EmptyState
                    icon={<Paperclip className="w-6 h-6 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />}
                    title="Belum ada dokumen terlampir"
                    description="Tautkan berkas dari Google Drive atau unggah dokumen pendukung proyek."
                  />
                ) : (
                  filteredAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="p-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover transition-colors duration-150 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <div className="min-w-0">
                          <AttachmentPreview
                            filename={att.fileName}
                            fileUrl={att.fileUrl}
                            fileId={att.googleDriveFileId || undefined}
                            mimeType={att.mimeType}
                            size={att.fileSize}
                            category={att.category}
                            docNumber={att.docNumber}
                            uploadedBy={att.uploadedBy}
                            title={att.fileName}
                          />
                          <div className="flex items-center gap-2 text-[10px] text-ink-muted mt-0.5 tabular-nums">
                            <Badge
                              variant={att.source === "GOOGLE_DRIVE_LINK" ? "info" : "success"}
                              className="text-[9px] px-1 py-0 h-4"
                            >
                              {att.source === "GOOGLE_DRIVE_LINK" ? "Google Drive" : "Upload"}
                            </Badge>
                            <span>/</span>
                            <span className="font-mono tabular-nums">
                              {formatIDDate((att.uploadedAt || "").split("T")[0])}
                            </span>
                            <span>/</span>
                            <span>Oleh {att.uploadedBy}</span>
                          </div>
                        </div>
                      </div>

                      {(canManageSystem ||
                        (canUploadAttachments && att.uploadedBy === userProfile.fullName)) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus lampiran ${att.fileName}`}
                          onClick={() =>
                            setDeleteTarget({ id: att.id, fileName: att.fileName })
                          }
                          className="h-7 w-7 p-0 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            {/* TAB 3: AUDIT TRAIL */}
            {canManageSystem && (
              <TabsContent
                value="audit"
                className="flex-1 flex flex-col min-h-0 p-4 space-y-3 m-0"
              >
              <div className="space-y-2">
                <span className="text-xs font-semibold text-ink-secondary uppercase tracking-wider block">
                  Aktivitas &amp; Perubahan Terakhir
                </span>
                {projectAuditLogs.length === 0 ? (
                  <EmptyState
                    icon={<History className="w-6 h-6 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />}
                    title="Belum ada rekaman audit log"
                    description="Belum ada rekaman audit log spesifik untuk proyek ini."
                  />
                ) : (
                  projectAuditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg border border-line bg-surface text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ink-primary">
                          {log.action}
                        </span>
                        <span className="text-[10px] text-ink-muted font-mono tabular-nums">
                          {formatIDDate((log.createdAt || "").split("T")[0])}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-ink-secondary">
                        <span>Oleh: {log.userName}</span>
                        <span>/</span>
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 font-mono">
                          {log.entityType}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
              </TabsContent>
            )}
          </Tabs>
        </div>
      </SlideOverDrawer>

      {/* Dialogs for Document tab */}
      <GDriveLinkDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        projectId={project.id}
      />
      <GDriveUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        projectId={project.id}
      />
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => {
          if (!v && !isDeletingAtt) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Lampiran Proyek?</DialogTitle>
            <DialogDescription className="text-xs">
              Lampiran <strong className="text-ink-primary">{deleteTarget?.fileName}</strong> akan dihapus dari daftar berkas proyek ini.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletingAtt}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              isLoading={isDeletingAtt}
              onClick={async () => {
                if (!deleteTarget) return;
                setIsDeletingAtt(true);
                try {
                  const ok = await deleteAttachment(deleteTarget.id);
                  if (ok) {
                    toast.success(`Lampiran ${deleteTarget.fileName} dihapus`);
                    setDeleteTarget(null);
                  }
                } finally {
                  setIsDeletingAtt(false);
                }
              }}
            >
              Hapus Lampiran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
