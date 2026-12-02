"use client";

import React, { useState } from "react";
import { Send, Link2, UploadCloud, X, FileText, ExternalLink, Paperclip, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MentionPicker } from "./mention-picker";
import { GDriveLinkDialog } from "@/components/documents/gdrive-link-dialog";
import { GDriveUploadDialog } from "@/components/documents/gdrive-upload-dialog";
import { useAppState } from "@/context/app-state-context";
import { AppUser, ProjectAttachment } from "@/types";
import { toast } from "sonner";

interface CommentFormProps {
  projectId: string;
}

export function CommentForm({ projectId }: CommentFormProps) {
  const { users, userProfile, addComment, isViewerOnly } = useAppState();

  const [content, setContent] = useState("");
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
  const [stagedAttachments, setStagedAttachments] = useState<ProjectAttachment[]>([]);
  const [gdriveLinkOpen, setGdriveLinkOpen] = useState(false);
  const [gdriveUploadOpen, setGdriveUploadOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isViewerOnly) {
    return (
      <Card className="border-dashed border-line bg-sidebar">
        <CardContent className="p-4 text-center text-xs text-ink-secondary flex items-center justify-center gap-2">
          <Eye className="w-4 h-4 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
          <span>Mode Viewer Aktif: Anda dapat membaca riwayat diskusi proyek dalam mode baca saja.</span>
        </CardContent>
      </Card>
    );
  }

  const handleSelectUser = (user: AppUser) => {
    const mentionTag = `@${user.name} `;
    setContent((prev) => {
      if (prev.endsWith("@")) {
        return prev.slice(0, -1) + mentionTag;
      }
      return prev ? `${prev} ${mentionTag}` : mentionTag;
    });

    if (!mentionedUserIds.includes(user.id)) {
      setMentionedUserIds((prev) => [...prev, user.id]);
    }
  };

  const handleAddStagedAttachment = (attData: Omit<ProjectAttachment, "id" | "uploadedAt">) => {
    const staged: ProjectAttachment = {
      ...attData,
      id: `att-staged-${Date.now()}`,
      uploadedAt: new Date().toISOString(),
    };
    setStagedAttachments((prev) => [...prev, staged]);
    toast.success(`Berkas "${staged.fileName}" berhasil dilampirkan.`);
  };

  const handleRemoveStagedAttachment = (attId: string) => {
    setStagedAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!content.trim() && stagedAttachments.length === 0) {
      toast.error("Komentar atau lampiran tidak boleh kosong.");
      return;
    }

    const activeMentionedUserIds = users
      .filter(
        (u) =>
          content.includes(`@${u.name}`) ||
          (mentionedUserIds.includes(u.id) && content.includes(`@${u.name}`))
      )
      .map((u) => u.id);

    setIsSubmitting(true);
    try {
      const created = await addComment(
        projectId,
        content.trim(),
        activeMentionedUserIds,
        stagedAttachments
      );
      if (!created) return;

      toast.success("Komentar berhasil dipublikasikan!");
      setContent("");
      setMentionedUserIds([]);
      setStagedAttachments([]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Card className="border-line bg-surface">
        <CardContent className="p-3 sm:p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="font-medium text-ink-primary flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand inline-block"></span>
              Tulis Komentar &amp; Diskusi Proyek
            </span>
            <span className="text-[11px]">
              Masuk sebagai: <strong className="text-ink-primary">{userProfile.fullName}</strong> ({userProfile.role})
            </span>
          </div>

          <Textarea
            aria-label="Tulis komentar dan diskusi proyek"
            value={content}
            onChange={(e) => {
              const nextVal = e.target.value;
              setContent(nextVal);
              setMentionedUserIds((prev) =>
                prev.filter((id) => {
                  const u = users.find((usr) => usr.id === id);
                  return u ? nextVal.includes(`@${u.name}`) : false;
                })
              );
            }}
            placeholder="Tulis instruksi teknis, koordinasi lapangan, atau mention rekan kerja dengan @ (contoh: @Nama Rekan)..."
            rows={3}
            className="text-xs resize-none"
          />

          {/* Staged Attachments Chips */}
          {stagedAttachments.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-medium text-ink-secondary flex items-center gap-1">
                <Paperclip className="w-3 h-3 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>Lampiran Google Drive ({stagedAttachments.length}):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {stagedAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-line-subtle text-xs bg-sidebar font-medium"
                  >
                    <Badge
                      variant="success"
                      className="text-[10px] px-1 py-0"
                    >
                      {att.source === "GOOGLE_DRIVE_LINK" ? "Drive Link" : "Drive Upload"}
                    </Badge>
                    <FileText className="w-3.5 h-3.5 text-status-danger-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate max-w-[180px] font-sans text-ink-primary">{att.fileName}</span>
                    <span className="text-[11px] text-ink-muted tabular-nums">({att.fileSize})</span>
                    <button
                      type="button"
                      aria-label={`Hapus lampiran ${att.fileName}`}
                      onClick={() => handleRemoveStagedAttachment(att.id)}
                      className="inline-flex h-6 w-6 items-center justify-center text-ink-muted hover:text-status-danger-text ml-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line-subtle">
            <div className="flex items-center gap-1.5">
              <MentionPicker users={users} onSelectUser={handleSelectUser} />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGdriveLinkOpen(true)}
                className="h-8 gap-1.5 text-xs"
              >
                <Link2 className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>Tautkan Drive</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGdriveUploadOpen(true)}
                className="h-8 gap-1.5 text-xs"
              >
                <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>Unggah File</span>
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleSubmit}
              disabled={isSubmitting || (!content.trim() && stagedAttachments.length === 0)}
              className="h-8 gap-1.5 text-xs"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{isSubmitting ? "Mengirim..." : "Kirim Komentar"}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <GDriveLinkDialog
        open={gdriveLinkOpen}
        onOpenChange={setGdriveLinkOpen}
        projectId={projectId}
        onSaveAttachment={handleAddStagedAttachment}
      />

      <GDriveUploadDialog
        open={gdriveUploadOpen}
        onOpenChange={setGdriveUploadOpen}
        projectId={projectId}
        onSaveAttachment={handleAddStagedAttachment}
      />
    </>
  );
}
