"use client";

import React from "react";
import { useParams } from "next/navigation";
import {
  MessageSquare,
  Users,
  Paperclip,
  Clock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentList } from "@/components/comments/comment-list";
import { useAppState } from "@/context/app-state-context";
import { formatIDDate } from "@/lib/utils";

export default function CommentsPage() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const { projects, comments, attachments } = useAppState();

  const project = projects.find((p) => p.id === projectId);
  if (!project) return null;

  const projectComments = comments.filter((c) => c.projectId === projectId);
  const projectAttachments = attachments.filter((a) => a.projectId === projectId);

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
      {/* KPI Cards Ringkasan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-line bg-surface">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wider">
                Total Komentar
              </p>
              <h3 className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {projectComments.length}
              </h3>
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
                Anggota Terlibat
              </p>
              <h3 className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {participantNames.length}
              </h3>
              <p className="text-[11px] text-ink-muted mt-0.5">
                PIC, Manager &amp; Engineer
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
                Berkas Google Drive
              </p>
              <h3 className="text-xl font-bold text-ink-primary mt-0.5 font-mono tabular-nums">
                {totalCommentAttachments || projectAttachments.length}
              </h3>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Tersinkron di repositori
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
                Aktivitas Terakhir
              </p>
              <h3 className="text-xs font-bold text-ink-primary mt-1 truncate max-w-[140px]">
                {latestComment ? latestComment.userName : "Belum Ada"}
              </h3>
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
        <CommentList projectId={projectId} />
      </div>
    </div>
  );
}
