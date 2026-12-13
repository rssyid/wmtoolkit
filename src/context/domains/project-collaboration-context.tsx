"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { addCommentAction, deleteCommentAction } from "@/server/actions/comments";
import { addAttachmentAction, deleteAttachmentAction } from "@/server/actions/attachments";
import { getProjectCollaborationAction } from "@/server/actions/state-slices";
import type { ProjectAttachment, ProjectComment } from "@/types";
import { useMasterDataState } from "@/context/domains/master-data-context";
import {
  formatErrorMessage,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";
import { broadcastStateSync } from "@/context/domains/sync-channel";

export interface ProjectCollaborationContextValue {
  commentsByProject: Record<string, ProjectComment[]>;
  attachmentsByProject: Record<string, ProjectAttachment[]>;
  commentCountsByProject: Record<string, number>;
  attachmentCountsByProject: Record<string, number>;
  loadedCollaborationProjects: Record<string, boolean>;
  loadingCollaborationProjects: Record<string, boolean>;
  collaborationErrorByProject: Record<string, string | null>;
  applyCollaborationCounts: (counts: {
    commentCountsByProject?: Record<string, number>;
    attachmentCountsByProject?: Record<string, number>;
  }) => void;
  clearCollaborationSlice: () => void;
  ensureProjectCollaborationLoaded: (
    projectId: string,
    options?: { force?: boolean; broadcast?: boolean }
  ) => Promise<boolean>;
  addComment: (
    projectId: string,
    content: string,
    mentionedUserIds: string[],
    newAttachments?: ProjectAttachment[]
  ) => Promise<ProjectComment | null>;
  deleteComment: (commentId: string) => Promise<boolean>;
  addAttachment: (
    attachmentData: Omit<ProjectAttachment, "id" | "uploadedAt">
  ) => Promise<ProjectAttachment | null>;
  deleteAttachment: (attachmentId: string) => Promise<boolean>;
}

const ProjectCollaborationContext = createContext<
  ProjectCollaborationContextValue | undefined
>(undefined);

export function ProjectCollaborationProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { status: sessionStatus } = useSession();
  const { users } = useMasterDataState();
  const initialData = initialState?.success ? initialState.data : undefined;

  const [commentsByProject, setCommentsByProject] = useState<
    Record<string, ProjectComment[]>
  >({});
  const [attachmentsByProject, setAttachmentsByProject] = useState<
    Record<string, ProjectAttachment[]>
  >({});
  const [commentCountsByProject, setCommentCountsByProject] = useState<
    Record<string, number>
  >(() => initialData?.commentCountsByProject ?? {});
  const [attachmentCountsByProject, setAttachmentCountsByProject] = useState<
    Record<string, number>
  >(() => initialData?.attachmentCountsByProject ?? {});
  const [loadedCollaborationProjects, setLoadedCollaborationProjects] = useState<
    Record<string, boolean>
  >({});
  const [loadingCollaborationProjects, setLoadingCollaborationProjects] = useState<
    Record<string, boolean>
  >({});
  const [collaborationErrorByProject, setCollaborationErrorByProject] = useState<
    Record<string, string | null>
  >({});

  const inFlightPromisesRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const loadedRef = useRef<Record<string, boolean>>({});
  loadedRef.current = loadedCollaborationProjects;
  const usersRef = useRef(users);
  usersRef.current = users;
  const commentsByProjectRef = useRef(commentsByProject);
  commentsByProjectRef.current = commentsByProject;
  const attachmentsByProjectRef = useRef(attachmentsByProject);
  attachmentsByProjectRef.current = attachmentsByProject;
  const sessionStatusRef = useRef(sessionStatus);
  sessionStatusRef.current = sessionStatus;

  const applyCollaborationCounts = useCallback(
    (counts: {
      commentCountsByProject?: Record<string, number>;
      attachmentCountsByProject?: Record<string, number>;
    }) => {
      if (counts.commentCountsByProject) {
        setCommentCountsByProject(counts.commentCountsByProject);
      }
      if (counts.attachmentCountsByProject) {
        setAttachmentCountsByProject(counts.attachmentCountsByProject);
      }
    },
    []
  );

  const clearCollaborationSlice = useCallback(() => {
    setCommentsByProject({});
    setAttachmentsByProject({});
    setCommentCountsByProject({});
    setAttachmentCountsByProject({});
    setLoadedCollaborationProjects({});
    setLoadingCollaborationProjects({});
    setCollaborationErrorByProject({});
    inFlightPromisesRef.current.clear();
  }, []);

  const ensureProjectCollaborationLoaded = useCallback(
    async (
      projectId: string,
      options?: { force?: boolean; broadcast?: boolean }
    ): Promise<boolean> => {
      if (!projectId || sessionStatusRef.current !== "authenticated") return false;
      if (!options?.force && loadedRef.current[projectId]) {
        return true;
      }

      const existingPromise = inFlightPromisesRef.current.get(projectId);
      if (existingPromise && !options?.force) {
        return existingPromise;
      }

      const run = async (): Promise<boolean> => {
        setLoadingCollaborationProjects((prev) => ({ ...prev, [projectId]: true }));
        setCollaborationErrorByProject((prev) => ({ ...prev, [projectId]: null }));
        try {
          const res = await getProjectCollaborationAction(projectId);
          if (!res.success) {
            setCollaborationErrorByProject((prev) => ({
              ...prev,
              [projectId]:
                res.error || "Gagal memuat data diskusi dan berkas proyek. Muat ulang halaman lalu coba lagi.",
            }));
            return false;
          }
          if (!res.data) {
            setCollaborationErrorByProject((prev) => ({
              ...prev,
              [projectId]: "Data diskusi dan berkas proyek tidak ditemukan. Muat ulang halaman lalu coba lagi.",
            }));
            return false;
          }

          setCommentsByProject((prev) => ({
            ...prev,
            [projectId]: res.data.comments,
          }));
          setAttachmentsByProject((prev) => ({
            ...prev,
            [projectId]: res.data.attachments,
          }));
          setCommentCountsByProject((prev) => ({
            ...prev,
            [projectId]: res.data.commentCount,
          }));
          setAttachmentCountsByProject((prev) => ({
            ...prev,
            [projectId]: res.data.attachmentCount,
          }));
          setLoadedCollaborationProjects((prev) => ({
            ...prev,
            [projectId]: true,
          }));

          if (options?.broadcast) {
            broadcastStateSync("COLLAB", projectId);
          }
          return true;
        } catch (err) {
          const errMsg = formatErrorMessage(
            err,
            "Gagal memuat data diskusi dan berkas proyek. Muat ulang halaman lalu coba lagi."
          );
          setCollaborationErrorByProject((prev) => ({ ...prev, [projectId]: errMsg }));
          return false;
        } finally {
          setLoadingCollaborationProjects((prev) => ({ ...prev, [projectId]: false }));
          inFlightPromisesRef.current.delete(projectId);
        }
      };

      const promise = run();
      inFlightPromisesRef.current.set(projectId, promise);
      return promise;
    },
    []
  );

  const addComment = useCallback(
    async (
      projectId: string,
      content: string,
      mentionedUserIds: string[],
      newAttachments?: ProjectAttachment[]
    ): Promise<ProjectComment | null> => {
      try {
        const attachmentsPayload = (newAttachments || []).map((att) => ({
          source: att.source || ("UPLOAD" as const),
          fileName: att.fileName,
          fileUrl: att.fileUrl,
          fileSize: att.fileSize || "",
          mimeType: att.mimeType,
          category: att.category || "Lampiran Diskusi",
          docNumber: att.docNumber,
          googleDriveFileId: att.googleDriveFileId,
        }));

        const res = await addCommentAction({
          projectId,
          content,
          mentionedUserIds,
          attachments: attachmentsPayload.length > 0 ? attachmentsPayload : undefined,
        });

        if (!res.success || !res.comment) {
          toast.error(res.error || "Gagal mengirim komentar diskusi. Periksa isian Anda lalu coba lagi.");
          return null;
        }

        if (mentionedUserIds.length > 0) {
          const mentionedNames = usersRef.current
            .filter((u) => mentionedUserIds.includes(u.id))
            .map((u) => u.name)
            .join(", ");
          if (mentionedNames) {
            toast.info(`Mention tercatat untuk ${mentionedNames}.`);
          }
        }

        await ensureProjectCollaborationLoaded(projectId, {
          force: true,
          broadcast: true,
        });

        return {
          id: res.comment.id,
          projectId: res.comment.projectId,
          userId: res.comment.userId,
          userName: res.comment.userName,
          userRole: res.comment.userRole ?? undefined,
          content: res.comment.content,
          mentionedUserIds: Array.isArray(res.comment.mentionedUserIds)
            ? (res.comment.mentionedUserIds as string[])
            : mentionedUserIds,
          attachments: newAttachments || [],
          createdAt: new Date(res.comment.createdAt).toISOString(),
        };
      } catch (err) {
        toast.error(
          formatErrorMessage(err, "Gagal mengirim komentar diskusi. Periksa isian Anda lalu coba lagi.")
        );
        return null;
      }
    },
    [ensureProjectCollaborationLoaded]
  );

  const deleteComment = useCallback(
    async (commentId: string): Promise<boolean> => {
      const currentComments = commentsByProjectRef.current;
      let targetProjectId: string | null = null;
      for (const [pid, list] of Object.entries(currentComments)) {
        if (list.some((c) => c.id === commentId)) {
          targetProjectId = pid;
          break;
        }
      }

      const previousComments = currentComments;
      const previousAttachments = attachmentsByProjectRef.current;

      if (targetProjectId) {
        const pid = targetProjectId;
        setCommentsByProject((prev) => ({
          ...prev,
          [pid]: (prev[pid] || []).filter((c) => c.id !== commentId),
        }));
        setAttachmentsByProject((prev) => ({
          ...prev,
          [pid]: (prev[pid] || []).filter((a) => a.commentId !== commentId),
        }));
      }

      try {
        const res = await deleteCommentAction(commentId);
        if (!res.success) {
          setCommentsByProject(previousComments);
          setAttachmentsByProject(previousAttachments);
          toast.error(res.error || "Gagal menghapus komentar. Coba beberapa saat lagi.");
          return false;
        }
        if (targetProjectId) {
          await ensureProjectCollaborationLoaded(targetProjectId, {
            force: true,
            broadcast: true,
          });
        }
        return true;
      } catch (err) {
        setCommentsByProject(previousComments);
        setAttachmentsByProject(previousAttachments);
        toast.error(formatErrorMessage(err, "Gagal menghapus komentar. Coba beberapa saat lagi."));
        return false;
      }
    },
    [ensureProjectCollaborationLoaded]
  );

  const addAttachment = useCallback(
    async (
      attachmentData: Omit<ProjectAttachment, "id" | "uploadedAt">
    ): Promise<ProjectAttachment | null> => {
      try {
        const res = await addAttachmentAction({
          projectId: attachmentData.projectId,
          commentId: attachmentData.commentId || undefined,
          source: attachmentData.source || "UPLOAD",
          fileName: attachmentData.fileName,
          fileUrl: attachmentData.fileUrl,
          fileSize: attachmentData.fileSize || "",
          mimeType: attachmentData.mimeType || undefined,
          category: attachmentData.category,
          docNumber: attachmentData.docNumber,
          googleDriveFileId: attachmentData.googleDriveFileId || undefined,
        });

        if (!res.success || !res.attachment) {
          toast.error(res.error || "Gagal menyimpan lampiran. Coba unggah ulang beberapa saat lagi.");
          return null;
        }

        await ensureProjectCollaborationLoaded(attachmentData.projectId, {
          force: true,
          broadcast: true,
        });

        return {
          ...attachmentData,
          id: res.attachment.id,
          uploadedAt: new Date(res.attachment.uploadedAt).toISOString(),
        };
      } catch (err) {
        toast.error(
          formatErrorMessage(err, "Gagal menyimpan lampiran. Coba unggah ulang beberapa saat lagi.")
        );
        return null;
      }
    },
    [ensureProjectCollaborationLoaded]
  );

  const deleteAttachment = useCallback(
    async (attachmentId: string): Promise<boolean> => {
      const currentAttachments = attachmentsByProjectRef.current;
      let targetProjectId: string | null = null;
      for (const [pid, list] of Object.entries(currentAttachments)) {
        if (list.some((a) => a.id === attachmentId)) {
          targetProjectId = pid;
          break;
        }
      }

      const previousAttachments = currentAttachments;
      if (targetProjectId) {
        const pid = targetProjectId;
        setAttachmentsByProject((prev) => ({
          ...prev,
          [pid]: (prev[pid] || []).filter((a) => a.id !== attachmentId),
        }));
      }

      try {
        const res = await deleteAttachmentAction(attachmentId);
        if (!res.success) {
          setAttachmentsByProject(previousAttachments);
          toast.error(res.error || "Gagal menghapus lampiran. Coba beberapa saat lagi.");
          return false;
        }
        if (targetProjectId) {
          await ensureProjectCollaborationLoaded(targetProjectId, {
            force: true,
            broadcast: true,
          });
        }
        return true;
      } catch (err) {
        setAttachmentsByProject(previousAttachments);
        toast.error(formatErrorMessage(err, "Gagal menghapus lampiran. Coba beberapa saat lagi."));
        return false;
      }
    },
    [ensureProjectCollaborationLoaded]
  );

  const actionsRef = useRef({
    applyCollaborationCounts,
    clearCollaborationSlice,
    ensureProjectCollaborationLoaded,
    addComment,
    deleteComment,
    addAttachment,
    deleteAttachment,
  });
  actionsRef.current = {
    applyCollaborationCounts,
    clearCollaborationSlice,
    ensureProjectCollaborationLoaded,
    addComment,
    deleteComment,
    addAttachment,
    deleteAttachment,
  };

  const stableActions = useMemo(
    () => ({
      applyCollaborationCounts: ((...a: Parameters<typeof applyCollaborationCounts>) =>
        actionsRef.current.applyCollaborationCounts(...a)) as typeof applyCollaborationCounts,
      clearCollaborationSlice: (() =>
        actionsRef.current.clearCollaborationSlice()) as typeof clearCollaborationSlice,
      ensureProjectCollaborationLoaded: ((
        ...a: Parameters<typeof ensureProjectCollaborationLoaded>
      ) =>
        actionsRef.current.ensureProjectCollaborationLoaded(
          ...a
        )) as typeof ensureProjectCollaborationLoaded,
      addComment: ((...a: Parameters<typeof addComment>) =>
        actionsRef.current.addComment(...a)) as typeof addComment,
      deleteComment: ((...a: Parameters<typeof deleteComment>) =>
        actionsRef.current.deleteComment(...a)) as typeof deleteComment,
      addAttachment: ((...a: Parameters<typeof addAttachment>) =>
        actionsRef.current.addAttachment(...a)) as typeof addAttachment,
      deleteAttachment: ((...a: Parameters<typeof deleteAttachment>) =>
        actionsRef.current.deleteAttachment(...a)) as typeof deleteAttachment,
    }),
    []
  );

  const value = useMemo<ProjectCollaborationContextValue>(
    () => ({
      commentsByProject,
      attachmentsByProject,
      commentCountsByProject,
      attachmentCountsByProject,
      loadedCollaborationProjects,
      loadingCollaborationProjects,
      collaborationErrorByProject,
      ...stableActions,
    }),
    [
      commentsByProject,
      attachmentsByProject,
      commentCountsByProject,
      attachmentCountsByProject,
      loadedCollaborationProjects,
      loadingCollaborationProjects,
      collaborationErrorByProject,
      stableActions,
    ]
  );

  return (
    <ProjectCollaborationContext.Provider value={value}>
      {children}
    </ProjectCollaborationContext.Provider>
  );
}

export function useProjectCollaborationState(): ProjectCollaborationContextValue {
  const ctx = useContext(ProjectCollaborationContext);
  if (!ctx) {
    throw new Error("useProjectCollaborationState harus digunakan di dalam AppStateProvider.");
  }
  return ctx;
}
