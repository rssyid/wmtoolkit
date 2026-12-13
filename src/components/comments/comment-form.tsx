"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Mention from "@tiptap/extension-mention";
import { Placeholder } from "@tiptap/extensions";
import { PluginKey } from "@tiptap/pm/state";
import {
  AtSign,
  Bold,
  Code2,
  FileText,
  Hash,
  Italic,
  List,
  ListOrdered,
  Paperclip,
  RemoveFormatting,
  Send,
  Strikethrough,
  Underline as UnderlineIcon,
  UploadCloud,
  Link2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  MentionSuggestionPopover,
  type MentionClientRect,
} from "./mention-suggestion-popover";
import { DocumentSuggestionPopover } from "./document-suggestion-popover";
import { GDriveLinkDialog } from "@/components/documents/gdrive-link-dialog";
import { GDriveUploadDialog } from "@/components/documents/gdrive-upload-dialog";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import {
  buildProjectDocumentReferences,
  filterMentionCandidates,
  filterProjectDocumentReferences,
  serializeTiptapDocToCommentContent,
  type ProjectDocumentReference,
  type TiptapJSONNode,
} from "@/lib/comment-format-utils";
import { cn } from "@/lib/utils";
import type { AppUser, ProjectAttachment } from "@/types";
import { toast } from "sonner";

interface CommentFormProps {
  projectId: string;
}

interface MentionPopupState {
  open: boolean;
  query: string;
  items: AppUser[];
  selectedIndex: number;
  clientRect: MentionClientRect | null;
}

const INITIAL_MENTION_STATE: MentionPopupState = {
  open: false,
  query: "",
  items: [],
  selectedIndex: 0,
  clientRect: null,
};

const MENTION_SUGGESTION_KEY = new PluginKey("wmMentionSuggestion");
const DOC_REF_SUGGESTION_KEY = new PluginKey("wmDocRefSuggestion");
const DocumentRef = Mention.extend({ name: "docRef" });

interface DocPopupState {
  open: boolean;
  query: string;
  items: ProjectDocumentReference[];
  selectedIndex: number;
  clientRect: MentionClientRect | null;
}

const INITIAL_DOC_STATE: DocPopupState = {
  open: false,
  query: "",
  items: [],
  selectedIndex: 0,
  clientRect: null,
};

const MAX_COMMENT_LENGTH = 5000;
const CHAR_COUNTER_THRESHOLD = 4000;
const CHAR_WARNING_THRESHOLD = 4800;

interface SuggestionClientRectSource {
  clientRect?: (() => DOMRect | null) | null;
  editor: {
    state: { selection: { $anchor: { pos: number } } };
    view: {
      coordsAtPos: (pos: number) => {
        left: number;
        right: number;
        top: number;
        bottom: number;
      };
    };
  };
}

function resolveSuggestionClientRect(
  source: SuggestionClientRectSource
): MentionClientRect | null {
  const domRect = source.clientRect?.();
  if (
    domRect &&
    Number.isFinite(domRect.left) &&
    Number.isFinite(domRect.top) &&
    (domRect.width > 0 || domRect.height > 0 || domRect.left > 0 || domRect.top > 0)
  ) {
    return {
      left: domRect.left,
      top: domRect.top,
      width: Math.max(domRect.width, 1),
      height: Math.max(domRect.height, 16),
    };
  }

  try {
    const pos = source.editor.state.selection.$anchor.pos;
    const coords = source.editor.view.coordsAtPos(pos);
    return {
      left: coords.left,
      top: coords.top,
      width: Math.max(coords.right - coords.left, 1),
      height: Math.max(coords.bottom - coords.top, 16),
    };
  } catch {
    return null;
  }
}

interface ToolbarToggleButtonProps {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarActionButton({
  label,
  shortcut,
  active,
  disabled,
  onClick,
  children,
}: ToolbarToggleButtonProps) {
  const isToggle = typeof active === "boolean";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={isToggle ? active : undefined}
          disabled={disabled}
          onMouseDown={(e) => {
            // Pertahankan seleksi & fokus editor saat mengklik tombol format
            e.preventDefault();
          }}
          onClick={onClick}
          className={cn(
            "inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center rounded-sm border px-1.5 text-xs transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-45",
            active
              ? "border-brand-border bg-brand-subtle text-brand-subtle-text"
              : "border-transparent text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-[11px]">
        <span>{label}</span>
        {shortcut && (
          <span className="ml-1.5 font-mono text-[10px] text-ink-muted">
            ({shortcut})
          </span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export function CommentForm({ projectId }: CommentFormProps) {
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
  const { userProfile, isViewerOnly } = useUserUiState();
  const { addComment } = useProjectCollaborationState();
  const labelId = useId();

  const [stagedAttachments, setStagedAttachments] = useState<ProjectAttachment[]>([]);
  const [gdriveLinkOpen, setGdriveLinkOpen] = useState(false);
  const [gdriveUploadOpen, setGdriveUploadOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [mentionState, setMentionState] = useState<MentionPopupState>(
    INITIAL_MENTION_STATE
  );
  const [docState, setDocState] = useState<DocPopupState>(INITIAL_DOC_STATE);

  const project = useMemo(
    () => projects.find((p) => p.id === projectId),
    [projects, projectId]
  );
  const priorityUserIds = useMemo(
    () => (project?.picId ? [project.picId] : []),
    [project?.picId]
  );
  const projectDocuments = useMemo(
    () =>
      buildProjectDocumentReferences(projectId, {
        project,
        afces,
        prs,
        pos,
        grs,
        goodsHandovers,
        uspks,
        spkContracts,
        serviceHandovers,
      }),
    [
      projectId,
      project,
      afces,
      prs,
      pos,
      grs,
      goodsHandovers,
      uspks,
      spkContracts,
      serviceHandovers,
    ]
  );

  // Refs agar callback Tiptap Suggestion tidak pernah membaca closure lama
  const usersRef = useRef<AppUser[]>(users);
  usersRef.current = users;

  const priorityUserIdsRef = useRef<string[]>(priorityUserIds);
  priorityUserIdsRef.current = priorityUserIds;

  const projectDocumentsRef = useRef<ProjectDocumentReference[]>(projectDocuments);
  projectDocumentsRef.current = projectDocuments;

  const mentionStateRef = useRef<MentionPopupState>(mentionState);
  mentionStateRef.current = mentionState;

  const docStateRef = useRef<DocPopupState>(docState);
  docStateRef.current = docState;

  const mentionCommandRef = useRef<
    ((props: { id: string; label: string }) => void) | null
  >(null);
  const docCommandRef = useRef<
    ((props: { id: string; label: string }) => void) | null
  >(null);

  const liveClientRectRef = useRef<(() => MentionClientRect | null) | null>(null);
  const docLiveClientRectRef = useRef<(() => MentionClientRect | null) | null>(null);

  const submitRef = useRef<() => void>(() => {});

  const closeMentionPopup = useCallback(() => {
    mentionCommandRef.current = null;
    liveClientRectRef.current = null;
    setMentionState(INITIAL_MENTION_STATE);
  }, []);

  const closeDocPopup = useCallback(() => {
    docCommandRef.current = null;
    docLiveClientRectRef.current = null;
    setDocState(INITIAL_DOC_STATE);
  }, []);

  const selectMentionCandidate = useCallback(
    (user: AppUser) => {
      const cmd = mentionCommandRef.current;
      if (!cmd) return;
      cmd({ id: user.id, label: user.name });
      closeMentionPopup();
    },
    [closeMentionPopup]
  );

  const selectDocCandidate = useCallback(
    (doc: ProjectDocumentReference) => {
      const cmd = docCommandRef.current;
      if (!cmd) return;
      cmd({ id: doc.code, label: doc.code });
      closeDocPopup();
    },
    [closeDocPopup]
  );

  const editor = useEditor({
    immediatelyRender: false,
    editable: !isSubmitting,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
      }),
      Placeholder.configure({
        placeholder:
          "Tulis instruksi teknis, ketik @ untuk sebut rekan kerja, atau # untuk sisipkan No. SPK/PO/PR/AFCE...",
      }),
      Mention.configure({
        HTMLAttributes: {
          class: "wm-mention-chip",
        },
        renderText: ({ node }) =>
          `@${String(node.attrs.label ?? node.attrs.id ?? "")}`,
        suggestion: {
          pluginKey: MENTION_SUGGESTION_KEY,
          char: "@",
          allowSpaces: true,
          allowedPrefixes: [" ", "(", "["],
          items: ({ query }) =>
            filterMentionCandidates(
              usersRef.current,
              query,
              priorityUserIdsRef.current
            ).slice(0, 12),
          render: () => ({
            onStart: (props) => {
              closeDocPopup();
              const items = filterMentionCandidates(
                usersRef.current,
                props.query,
                priorityUserIdsRef.current
              ).slice(0, 12);
              if (props.query.length > 40 && items.length === 0) {
                closeMentionPopup();
                return;
              }
              mentionCommandRef.current = (attrs) => props.command(attrs);
              liveClientRectRef.current = () =>
                resolveSuggestionClientRect(props);
              const resolvedRect = resolveSuggestionClientRect(props);
              setMentionState({
                open: true,
                query: props.query,
                items,
                selectedIndex: 0,
                clientRect: resolvedRect,
              });
            },
            onUpdate: (props) => {
              const items = filterMentionCandidates(
                usersRef.current,
                props.query,
                priorityUserIdsRef.current
              ).slice(0, 12);
              if (props.query.length > 40 && items.length === 0) {
                closeMentionPopup();
                return;
              }
              mentionCommandRef.current = (attrs) => props.command(attrs);
              liveClientRectRef.current = () =>
                resolveSuggestionClientRect(props);
              const resolvedRect = resolveSuggestionClientRect(props);
              setMentionState((prev) => ({
                open: true,
                query: props.query,
                items,
                selectedIndex:
                  items.length > 0
                    ? Math.min(prev.selectedIndex, items.length - 1)
                    : 0,
                clientRect: resolvedRect ?? prev.clientRect,
              }));
            },
            onKeyDown: ({ event }) => {
              const current = mentionStateRef.current;
              if (!current.open) return false;

              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeMentionPopup();
                return true;
              }

              if (event.key === "ArrowDown") {
                if (current.items.length === 0) return false;
                event.preventDefault();
                setMentionState((prev) => ({
                  ...prev,
                  selectedIndex: (prev.selectedIndex + 1) % prev.items.length,
                }));
                return true;
              }

              if (event.key === "ArrowUp") {
                if (current.items.length === 0) return false;
                event.preventDefault();
                setMentionState((prev) => ({
                  ...prev,
                  selectedIndex:
                    (prev.selectedIndex - 1 + prev.items.length) %
                    prev.items.length,
                }));
                return true;
              }

              if (event.key === "Enter" || event.key === "Tab") {
                const targetUser = current.items[current.selectedIndex];
                if (targetUser && mentionCommandRef.current) {
                  event.preventDefault();
                  mentionCommandRef.current({
                    id: targetUser.id,
                    label: targetUser.name,
                  });
                  closeMentionPopup();
                  return true;
                }
                if (event.key === "Enter") {
                  closeMentionPopup();
                  return false;
                }
              }

              return false;
            },
            onExit: () => {
              closeMentionPopup();
            },
          }),
        },
      }),
      DocumentRef.configure({
        HTMLAttributes: {
          class: "wm-doc-chip",
        },
        renderText: ({ node }) =>
          String(node.attrs.label ?? node.attrs.id ?? ""),
        renderHTML: ({ options, node }) => [
          "span",
          options.HTMLAttributes,
          String(node.attrs.label ?? node.attrs.id ?? ""),
        ],
        suggestion: {
          pluginKey: DOC_REF_SUGGESTION_KEY,
          char: "#",
          allowSpaces: true,
          allowedPrefixes: [" ", "(", "["],
          items: ({ query }) =>
            filterProjectDocumentReferences(
              projectDocumentsRef.current,
              query
            ).slice(0, 12),
          render: () => ({
            onStart: (props) => {
              closeMentionPopup();
              const items = filterProjectDocumentReferences(
                projectDocumentsRef.current,
                props.query
              ).slice(0, 12);
              if (props.query.length > 40 && items.length === 0) {
                closeDocPopup();
                return;
              }
              docCommandRef.current = (attrs) => props.command(attrs);
              docLiveClientRectRef.current = () =>
                resolveSuggestionClientRect(props);
              const resolvedRect = resolveSuggestionClientRect(props);
              setDocState({
                open: true,
                query: props.query,
                items,
                selectedIndex: 0,
                clientRect: resolvedRect,
              });
            },
            onUpdate: (props) => {
              const items = filterProjectDocumentReferences(
                projectDocumentsRef.current,
                props.query
              ).slice(0, 12);
              if (props.query.length > 40 && items.length === 0) {
                closeDocPopup();
                return;
              }
              docCommandRef.current = (attrs) => props.command(attrs);
              docLiveClientRectRef.current = () =>
                resolveSuggestionClientRect(props);
              const resolvedRect = resolveSuggestionClientRect(props);
              setDocState((prev) => ({
                open: true,
                query: props.query,
                items,
                selectedIndex:
                  items.length > 0
                    ? Math.min(prev.selectedIndex, items.length - 1)
                    : 0,
                clientRect: resolvedRect ?? prev.clientRect,
              }));
            },
            onKeyDown: ({ event }) => {
              const current = docStateRef.current;
              if (!current.open) return false;

              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeDocPopup();
                return true;
              }

              if (event.key === "ArrowDown") {
                if (current.items.length === 0) return false;
                event.preventDefault();
                setDocState((prev) => ({
                  ...prev,
                  selectedIndex: (prev.selectedIndex + 1) % prev.items.length,
                }));
                return true;
              }

              if (event.key === "ArrowUp") {
                if (current.items.length === 0) return false;
                event.preventDefault();
                setDocState((prev) => ({
                  ...prev,
                  selectedIndex:
                    (prev.selectedIndex - 1 + prev.items.length) %
                    prev.items.length,
                }));
                return true;
              }

              if (event.key === "Enter" || event.key === "Tab") {
                const targetDoc = current.items[current.selectedIndex];
                if (targetDoc && docCommandRef.current) {
                  event.preventDefault();
                  docCommandRef.current({
                    id: targetDoc.code,
                    label: targetDoc.code,
                  });
                  closeDocPopup();
                  return true;
                }
                if (event.key === "Enter") {
                  closeDocPopup();
                  return false;
                }
              }

              return false;
            },
            onExit: () => {
              closeDocPopup();
            },
          }),
        },
      }),
    ],
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        class: "focus:outline-none text-xs text-ink-primary",
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
          if (mentionStateRef.current.open || docStateRef.current.open) {
            return false;
          }
          event.preventDefault();
          submitRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      setEditorVersion((v) => v + 1);
    },
    onSelectionUpdate: () => {
      setEditorVersion((v) => v + 1);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!isSubmitting);
  }, [editor, isSubmitting]);

  const prevProjectIdRef = useRef(projectId);
  useEffect(() => {
    if (prevProjectIdRef.current === projectId) return;
    prevProjectIdRef.current = projectId;
    editor?.commands.clearContent(true);
    setStagedAttachments([]);
    setGdriveLinkOpen(false);
    setGdriveUploadOpen(false);
    closeMentionPopup();
    closeDocPopup();
    setEditorVersion((v) => v + 1);
  }, [projectId, editor, closeMentionPopup, closeDocPopup]);

  const serializedPreview = useMemo(() => {
    if (!editor) return { content: "", mentionedUserIds: [] as string[] };
    return serializeTiptapDocToCommentContent(
      editor.getJSON() as TiptapJSONNode
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editorVersion]);

  const contentLength = serializedPreview.content.length;
  const isOverLimit = contentLength > MAX_COMMENT_LENGTH;
  const isEmpty = contentLength === 0;

  const handleAddStagedAttachment = (
    attData: Omit<ProjectAttachment, "id" | "uploadedAt">
  ) => {
    const staged: ProjectAttachment = {
      ...attData,
      id: `att-staged-${Date.now()}`,
      uploadedAt: new Date().toISOString(),
    };
    setStagedAttachments((prev) => [...prev, staged]);
    toast.success(`Berkas "${staged.fileName}" sudah dilampirkan.`);
  };

  const handleRemoveStagedAttachment = (attId: string) => {
    setStagedAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const triggerSuggestionChar = useCallback(
    (char: "@" | "#") => {
      if (!editor || isSubmitting) return;
      const { from } = editor.state.selection;
      const prevChar =
        from > 1 ? editor.state.doc.textBetween(from - 1, from, "") : "";
      const needsLeadingSpace =
        prevChar.length > 0 && !/[\s(\[]/.test(prevChar);
      editor
        .chain()
        .focus()
        .insertContent(needsLeadingSpace ? ` ${char}` : char)
        .run();
    },
    [editor, isSubmitting]
  );

  const handleSubmit = useCallback(async () => {
    if (!editor || isSubmitting) return;

    const serialized = serializeTiptapDocToCommentContent(
      editor.getJSON() as TiptapJSONNode
    );

    if (!serialized.content.trim() && stagedAttachments.length === 0) {
      toast.error("Tulis komentar atau lampirkan berkas terlebih dahulu.");
      return;
    }

    if (serialized.content.length > MAX_COMMENT_LENGTH) {
      toast.error(
        `Komentar melebihi batas maksimal ${MAX_COMMENT_LENGTH.toLocaleString("id-ID")} karakter.`
      );
      return;
    }

    const activeMentionedUserIds = Array.from(
      new Set([
        ...serialized.mentionedUserIds,
        ...users
          .filter((u) => serialized.content.includes(`@${u.name}`))
          .map((u) => u.id),
      ])
    );

    setIsSubmitting(true);
    try {
      const created = await addComment(
        projectId,
        serialized.content,
        activeMentionedUserIds,
        stagedAttachments
      );
      if (!created) return;

      toast.success("Komentar sudah dikirim.");
      editor.commands.clearContent(true);
      setStagedAttachments([]);
      closeMentionPopup();
      closeDocPopup();
      setEditorVersion((v) => v + 1);
    } finally {
      setIsSubmitting(false);
    }
  }, [
    addComment,
    closeDocPopup,
    closeMentionPopup,
    editor,
    isSubmitting,
    projectId,
    stagedAttachments,
    users,
  ]);

  submitRef.current = () => {
    void handleSubmit();
  };

  return (
    <>
      <Card className="border-line bg-surface">
        <CardContent className="p-3 sm:p-4 space-y-2.5">
          {/* Header Composer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
            <label
              id={labelId}
              onClick={() => editor?.chain().focus().run()}
              className="cursor-pointer font-medium text-ink-primary"
            >
              Tulis komentar dan diskusi proyek
            </label>
            <span className="text-[11px]">
              Masuk sebagai:{" "}
              <strong className="text-ink-primary">{userProfile.fullName}</strong>{" "}
              ({userProfile.role})
            </span>
          </div>

          {/* Wadah Editor Terpadu (Toolbar + Area Ketik) */}
          <div
            className={cn(
              "overflow-hidden rounded-md border bg-surface-elevated transition-colors duration-150 focus-within:ring-2 focus-within:ring-[var(--focus-ring)]",
              isOverLimit
                ? "border-status-danger-border focus-within:border-status-danger-border"
                : "border-line-strong focus-within:border-brand"
            )}
          >
            {/* Toolbar Format */}
            <TooltipProvider delayDuration={300}>
              <div
                role="toolbar"
                aria-label="Alat format komentar"
                className="flex flex-wrap items-center gap-0.5 border-b border-line-subtle bg-sidebar px-1.5 py-1"
              >
                <ToolbarActionButton
                  label="Tebal"
                  shortcut="Ctrl+B"
                  active={Boolean(editor?.isActive("bold"))}
                  disabled={!editor || isSubmitting}
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                >
                  <Bold className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Miring"
                  shortcut="Ctrl+I"
                  active={Boolean(editor?.isActive("italic"))}
                  disabled={!editor || isSubmitting}
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                >
                  <Italic className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Garis bawah"
                  shortcut="Ctrl+U"
                  active={Boolean(editor?.isActive("underline"))}
                  disabled={!editor || isSubmitting}
                  onClick={() =>
                    editor?.chain().focus().toggleUnderline().run()
                  }
                >
                  <UnderlineIcon
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Coret"
                  shortcut="Ctrl+Shift+S"
                  active={Boolean(editor?.isActive("strike"))}
                  disabled={!editor || isSubmitting}
                  onClick={() => editor?.chain().focus().toggleStrike().run()}
                >
                  <Strikethrough
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </ToolbarActionButton>

                <span
                  aria-hidden="true"
                  className="mx-1 h-4 w-px bg-line-subtle"
                />

                <ToolbarActionButton
                  label="Daftar poin"
                  active={Boolean(editor?.isActive("bulletList"))}
                  disabled={!editor || isSubmitting}
                  onClick={() =>
                    editor?.chain().focus().toggleBulletList().run()
                  }
                >
                  <List className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Daftar bernomor"
                  active={Boolean(editor?.isActive("orderedList"))}
                  disabled={!editor || isSubmitting}
                  onClick={() =>
                    editor?.chain().focus().toggleOrderedList().run()
                  }
                >
                  <ListOrdered
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Teks monospace / kode manual"
                  shortcut="Ctrl+E"
                  active={Boolean(editor?.isActive("code"))}
                  disabled={!editor || isSubmitting}
                  onClick={() => editor?.chain().focus().toggleCode().run()}
                >
                  <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </ToolbarActionButton>

                <span
                  aria-hidden="true"
                  className="mx-1 h-4 w-px bg-line-subtle"
                />

                <ToolbarActionButton
                  label="Sebut rekan kerja (@)"
                  disabled={!editor || isSubmitting}
                  onClick={() => triggerSuggestionChar("@")}
                >
                  <AtSign className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline ml-1 text-[11px] font-medium">
                    Mention
                  </span>
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Sisipkan nomor dokumen proyek (#)"
                  disabled={!editor || isSubmitting}
                  onClick={() => triggerSuggestionChar("#")}
                >
                  <Hash className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline ml-1 text-[11px] font-medium">
                    Dokumen
                  </span>
                </ToolbarActionButton>

                <ToolbarActionButton
                  label="Hapus format teks"
                  disabled={!editor || isSubmitting}
                  onClick={() =>
                    editor
                      ?.chain()
                      .focus()
                      .unsetAllMarks()
                      .clearNodes()
                      .run()
                  }
                >
                  <RemoveFormatting
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </ToolbarActionButton>
              </div>
            </TooltipProvider>

            {/* Area Ketik WYSIWYG */}
            <div className="wm-comment-editor max-h-[240px] overflow-y-auto px-3 py-2.5">
              <EditorContent editor={editor} />
            </div>
          </div>

          {/* Staged Attachments Chips */}
          {stagedAttachments.length > 0 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-ink-secondary">
                <Paperclip
                  className="h-3 w-3 text-brand-subtle-text"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Lampiran Google Drive ({stagedAttachments.length}):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {stagedAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 rounded-md border border-line-subtle bg-sidebar px-2.5 py-1 text-xs font-medium"
                  >
                    <Badge variant="success" className="px-1 py-0 text-[10px]">
                      {att.source === "GOOGLE_DRIVE_LINK"
                        ? "Tautan Drive"
                        : "Unggahan"}
                    </Badge>
                    <FileText
                      className="h-3.5 w-3.5 shrink-0 text-status-danger-text"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="max-w-[180px] truncate font-sans text-ink-primary">
                      {att.fileName}
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      ({att.fileSize})
                    </span>
                    <button
                      type="button"
                      aria-label={`Hapus lampiran ${att.fileName}`}
                      onClick={() => handleRemoveStagedAttachment(att.id)}
                      className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:text-status-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {!isViewerOnly && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setGdriveLinkOpen(true)}
                    className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5 text-xs"
                  >
                    <Link2
                      className="h-3.5 w-3.5 text-brand-subtle-text"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Tautkan Drive</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setGdriveUploadOpen(true)}
                    className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5 text-xs"
                  >
                    <UploadCloud
                      className="h-3.5 w-3.5 text-brand-subtle-text"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Unggah berkas</span>
                  </Button>
                </>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2.5">
              {contentLength > CHAR_COUNTER_THRESHOLD && (
                <span
                  className={cn(
                    "font-mono text-[11px] tabular-nums",
                    isOverLimit
                      ? "font-semibold text-status-danger-text"
                      : contentLength >= CHAR_WARNING_THRESHOLD
                        ? "text-status-warning-text"
                        : "text-ink-muted"
                  )}
                >
                  {contentLength.toLocaleString("id-ID")}/
                  {MAX_COMMENT_LENGTH.toLocaleString("id-ID")}
                </span>
              )}

              <span className="hidden sm:inline text-[11px] text-ink-muted">
                Ctrl+Enter kirim
              </span>

              <Button
                type="button"
                size="sm"
                onClick={() => void handleSubmit()}
                disabled={
                  isSubmitting ||
                  isOverLimit ||
                  (isEmpty && stagedAttachments.length === 0)
                }
                className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5 text-xs"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{isSubmitting ? "Mengirim komentar..." : "Kirim komentar"}</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Inline @Mention Type-Ahead Popover */}
      <MentionSuggestionPopover
        open={mentionState.open}
        query={mentionState.query}
        items={mentionState.items}
        selectedIndex={mentionState.selectedIndex}
        clientRect={mentionState.clientRect}
        getLiveClientRect={() => liveClientRectRef.current?.() ?? null}
        priorityUserIds={priorityUserIds}
        onSelect={selectMentionCandidate}
        onHoverIndex={(idx) =>
          setMentionState((prev) => ({ ...prev, selectedIndex: idx }))
        }
        onClose={closeMentionPopup}
      />

      {/* Inline #Dokumen Proyek Type-Ahead Popover */}
      <DocumentSuggestionPopover
        open={docState.open}
        query={docState.query}
        items={docState.items}
        totalAvailableCount={projectDocuments.length}
        selectedIndex={docState.selectedIndex}
        clientRect={docState.clientRect}
        getLiveClientRect={() => docLiveClientRectRef.current?.() ?? null}
        onSelect={selectDocCandidate}
        onHoverIndex={(idx) =>
          setDocState((prev) => ({ ...prev, selectedIndex: idx }))
        }
        onClose={closeDocPopup}
      />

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
