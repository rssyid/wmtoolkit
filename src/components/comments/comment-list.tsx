"use client";

import React, { useState } from "react";
import {
  MessageSquare,
  Search,
  Trash2,
  ExternalLink,
  Paperclip,
  Calendar,
  Filter,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { EmptyState } from "@/components/shared/empty-state";
import { CommentContent } from "@/components/comments/comment-content";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { ProjectAttachment } from "@/types";
import {
  buildProjectDocumentReferences,
  commentToPlainText,
  getUserInitials,
} from "@/lib/comment-format-utils";
import { formatIDDate } from "@/lib/utils";
import { toast } from "sonner";

interface CommentListProps {
  projectId: string;
  onDocumentLinkClick?: () => void;
}

export function CommentList({
  projectId,
  onDocumentLinkClick,
}: CommentListProps) {
  const { commentsByProject, attachmentsByProject, deleteComment } = useProjectCollaborationState();
  const { users } = useMasterDataState();
  const {
    projects,
    afces,
    prs,
    pos,
    grs,
    goodsHandovers,
    uspks,
    spkContracts,
    serviceHandovers,
  } = useProjectsWorkflowState();
  const { userProfile, activeUserId, isAdmin, isViewerOnly } = useUserUiState();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>("ALL");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const projectDocumentRefs = React.useMemo(() => {
    const project = projects.find((p) => p.id === projectId);
    return buildProjectDocumentReferences(projectId, {
      project,
      afces,
      prs,
      pos,
      grs,
      goodsHandovers,
      uspks,
      spkContracts,
      serviceHandovers,
    });
  }, [
    projectId,
    projects,
    afces,
    prs,
    pos,
    grs,
    goodsHandovers,
    uspks,
    spkContracts,
    serviceHandovers,
  ]);

  // Filter comments for this project
  const projectComments = commentsByProject[projectId] ?? [];
  const attachments = attachmentsByProject[projectId] ?? [];

  const filteredComments = projectComments.filter((c) => {
    const plainContent = commentToPlainText(c.content);
    const matchesSearch =
      searchTerm.trim() === "" ||
      plainContent.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.userName.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesUser =
      selectedUserFilter === "ALL" ||
      c.userId === selectedUserFilter ||
      c.mentionedUserIds?.includes(selectedUserFilter);

    return matchesSearch && matchesUser;
  });

  const formatTimestamp = (isoString: string) => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      const datePart = formatIDDate(isoString.split("T")[0]);
      const hours = d.getHours().toString().padStart(2, "0");
      const minutes = d.getMinutes().toString().padStart(2, "0");
      return `${datePart}, ${hours}:${minutes} WIB`;
    } catch {
      return isoString;
    }
  };

  const confirmDelete = async () => {
    if (!confirmDeleteId) return;
    setIsDeleting(true);
    try {
      const ok = await deleteComment(confirmDeleteId);
      if (ok) {
        toast.success("Komentar sudah dihapus.");
        setConfirmDeleteId(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ink-muted pointer-events-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            aria-label="Cari komentar atau nama pengirim"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari komentar atau nama pengirim..."
            className="pl-8 text-xs h-8"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-ink-muted flex items-center gap-1 shrink-0">
            <Filter className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Filter anggota:
          </span>
          <Select value={selectedUserFilter} onValueChange={setSelectedUserFilter}>
            <SelectTrigger
              aria-label="Filter komentar berdasarkan anggota tim"
              className="h-8 w-full sm:w-[220px] text-xs"
            >
              <SelectValue placeholder="Semua anggota tim" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua anggota tim</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Feed List */}
      {filteredComments.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title={
            searchTerm.trim() || selectedUserFilter !== "ALL"
              ? "Tidak ada komentar yang cocok"
              : "Belum ada diskusi atau komentar"
          }
          description={
            searchTerm.trim() || selectedUserFilter !== "ALL"
              ? "Ubah kata kunci pencarian atau reset filter anggota untuk melihat komentar lainnya."
              : "Tulis komentar di kolom atas untuk mencatat arahan lapangan atau melampirkan dokumen proyek."
          }
          actionLabel={
            searchTerm.trim() || selectedUserFilter !== "ALL"
              ? "Reset filter"
              : undefined
          }
          onAction={
            searchTerm.trim() || selectedUserFilter !== "ALL"
              ? () => {
                  setSearchTerm("");
                  setSelectedUserFilter("ALL");
                }
              : undefined
          }
        />
      ) : (
        <div className="relative pl-6 border-l-2 border-brand-border space-y-4 ml-2 sm:ml-4">
          {filteredComments.map((comment) => {
            // Find all attachments associated with this comment (either embedded or by commentId)
            const commentAttachments: ProjectAttachment[] = [
              ...(comment.attachments || []),
              ...attachments.filter(
                (a) =>
                  a.commentId === comment.id &&
                  !(comment.attachments || []).some((ca) => ca.id === a.id)
              ),
            ];

            const isAuthor =
              (Boolean(activeUserId) && comment.userId === activeUserId) ||
              comment.userName === userProfile.fullName ||
              comment.userId === userProfile.username;
            const canDelete = !isViewerOnly && (isAdmin || isAuthor);

            return (
              <div key={comment.id} className="relative">
                {/* Timeline Node Dot */}
                <span className="absolute -left-[31px] top-4 w-3 h-3 rounded-full bg-brand ring-4 ring-canvas" />

                <Card className="transition-colors duration-150 border-line hover:border-line-strong bg-surface">
                  <CardContent className="p-4 space-y-3">
                    {/* Author Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="w-8 h-8 text-xs font-semibold bg-brand-subtle text-brand-subtle-text border border-brand-border">
                          <AvatarFallback className="bg-brand-subtle text-brand-subtle-text">{getUserInitials(comment.userName)}</AvatarFallback>
                        </Avatar>

                        <div className="leading-tight">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-ink-primary">
                              {comment.userName}
                            </span>
                            {comment.userRole && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1.5 py-0 font-normal"
                              >
                                {comment.userRole}
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-ink-muted flex items-center gap-1 mt-0.5 tabular-nums">
                            <Calendar className="w-3 h-3 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                            <span>{formatTimestamp(comment.createdAt)}</span>
                          </span>
                        </div>
                      </div>

                      {canDelete && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setConfirmDeleteId(comment.id)}
                            className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                            title="Hapus komentar"
                            aria-label="Hapus komentar"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </div>

                  {/* Comment Body */}
                  <div className="pl-10">
                    <CommentContent
                      content={comment.content}
                      users={users}
                      documentRefs={projectDocumentRefs}
                      onDocumentLinkClick={onDocumentLinkClick}
                    />
                  </div>

                  {/* Attached Files List */}
                  {commentAttachments.length > 0 && (
                    <div className="pl-10 pt-1 space-y-1.5">
                      <div className="text-[11px] font-semibold text-ink-secondary flex items-center gap-1">
                        <Paperclip className="w-3 h-3 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                        <span>Lampiran ({commentAttachments.length}):</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {commentAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-md border border-line-subtle bg-sidebar hover:bg-surface-hover transition-colors duration-150"
                          >
                            <div className="flex items-center gap-2 overflow-hidden">
                              <Badge
                                variant={att.source === "GOOGLE_DRIVE_LINK" ? "info" : "success"}
                                className="text-[9px] px-1 py-0 shrink-0"
                              >
                                {att.source === "GOOGLE_DRIVE_LINK" ? "Tautan Drive" : "Unggahan"}
                              </Badge>
                              <div className="truncate">
                                <p className="text-xs font-medium text-ink-primary truncate">
                                  {att.fileName}
                                </p>
                                <p className="text-[10px] text-ink-muted font-mono tabular-nums">
                                  {att.fileSize} {att.docNumber ? `/ ${att.docNumber}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <AttachmentPreview
                                filename={att.fileName}
                                fileUrl={att.fileUrl}
                                fileId={att.googleDriveFileId || undefined}
                                mimeType={att.mimeType}
                                title={att.fileName}
                                description={`Sumber: Google Drive / ${att.category || "Dokumen Proyek"}`}
                                size={att.fileSize}
                                category={att.category}
                                docNumber={att.docNumber}
                                uploadedBy={att.uploadedBy}
                              />

                              <a
                                href={att.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Buka tautan ${att.fileName}`}
                                className="inline-flex items-center justify-center h-6 w-6 rounded hover:bg-surface-active text-ink-muted hover:text-brand-subtle-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                title="Buka tautan Google Drive"
                              >
                                <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          );
        })}
      </div>
      )}

      <Dialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(isOpen) => {
          if (!isOpen && !isDeleting) setConfirmDeleteId(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Hapus komentar</DialogTitle>
            <DialogDescription className="text-xs">
              Komentar ini dan lampirannya akan dihapus permanen dari diskusi proyek.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteId(null)}
              disabled={isDeleting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={confirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Menghapus komentar..." : "Hapus komentar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
