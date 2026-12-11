"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import {
  MessageSquare,
  Users,
  Paperclip,
  Clock,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CommentList } from "@/components/comments/comment-list";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { formatIDDate } from "@/lib/utils";

const CommentForm = dynamic(
  () =>
    import("@/components/comments/comment-form").then((m) => m.CommentForm),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        aria-label="Memuat editor komentar"
        className="rounded-lg border border-line bg-surface p-3.5 space-y-2.5"
      >
        <div className="flex items-center gap-1.5 border-b border-line-subtle pb-2">
          <div className="h-6 w-20 animate-pulse rounded-xs bg-surface-active" />
          <div className="h-6 w-24 animate-pulse rounded-xs bg-surface-active" />
          <div className="h-6 w-16 animate-pulse rounded-xs bg-surface-hover" />
        </div>
        <div className="h-20 w-full animate-pulse rounded-md bg-surface-hover" />
        <div className="flex items-center justify-between pt-1">
          <div className="h-4 w-44 animate-pulse rounded-xs bg-surface-hover" />
          <div className="h-8 w-28 animate-pulse rounded-md bg-surface-active" />
        </div>
      </div>
    ),
  }
);

export default function CommentsPage() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const { projects } = useProjectsWorkflowState();
  const {
    commentsByProject,
    attachmentsByProject,
    commentCountsByProject,
    attachmentCountsByProject,
    loadedCollaborationProjects,
    loadingCollaborationProjects,
    collaborationErrorByProject,
    ensureProjectCollaborationLoaded,
  } = useProjectCollaborationState();

  useEffect(() => {
    if (projectId) {
      void ensureProjectCollaborationLoaded(projectId);
    }
  }, [projectId, ensureProjectCollaborationLoaded]);

  const project = projects.find((p) => p.id === projectId);
  if (!project) return null;

  const isLoaded = Boolean(loadedCollaborationProjects[projectId]);
  const isCollabLoading = Boolean(loadingCollaborationProjects[projectId]) && !isLoaded;
  const collabError = collaborationErrorByProject[projectId] || null;
  const projectComments = commentsByProject[projectId] ?? [];
  const projectAttachments = attachmentsByProject[projectId] ?? [];

  // Calculate unique participants
  const participantNames = Array.from(
    new Set(projectComments.map((c) => c.userName))
  );

  const totalCommentAttachments = projectComments.reduce(
    (sum, c) => sum + (c.attachments?.length || 0),
    0
  );

  const latestComment = projectComments[0];

  return (
    <div className="space-y-4">
      {collabError && !isLoaded && (
        <div className="rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{collabError}</span>
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void ensureProjectCollaborationLoaded(projectId, { force: true })}
            className="h-8 gap-1 text-xs shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Coba lagi</span>
          </Button>
        </div>
      )}
      {/* KPI Cards Ringkasan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Total komentar
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {commentCountsByProject[projectId] ?? projectComments.length}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Diskusi terpusat proyek
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-brand-subtle text-brand-subtle-text border border-brand-border flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Anggota terlibat
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {participantNames.length}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                PIC, Manager, dan Engineer
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-status-info-bg text-status-info-text border border-status-info-border flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Berkas lampiran
              </p>
              <p className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {totalCommentAttachments || attachmentCountsByProject[projectId] || projectAttachments.length}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Tersimpan di proyek
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center shrink-0">
              <Paperclip className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Aktivitas terakhir
              </p>
              <p className="text-xs font-bold text-ink-primary mt-1 truncate max-w-[140px]">
                {latestComment ? latestComment.userName : "Belum ada"}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5 truncate font-mono tabular-nums">
                {latestComment
                  ? formatIDDate(latestComment.createdAt.split("T")[0])
                  : "Menunggu diskusi"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-status-neutral-bg text-status-neutral-text border border-status-neutral-border flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Discussion Area */}
      <div className="space-y-4">
        {/* Input Form */}
        <CommentForm projectId={projectId} />

        {/* List of Comments */}
        {isCollabLoading ? (
          <div className="space-y-2">
            <div className="h-24 rounded-lg bg-surface-active animate-pulse" />
            <div className="h-24 rounded-lg bg-surface-active animate-pulse" />
          </div>
        ) : (
          <CommentList projectId={projectId} />
        )}
      </div>
    </div>
  );
}
