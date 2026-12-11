"use client";

import React, { useEffect, useRef } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import type { ProjectDocumentRefKind, ProjectDocumentReference } from "@/lib/comment-format-utils";
import type { MentionClientRect } from "./mention-suggestion-popover";
import { cn } from "@/lib/utils";

interface DocumentSuggestionPopoverProps {
  open: boolean;
  query: string;
  items: ProjectDocumentReference[];
  totalAvailableCount: number;
  selectedIndex: number;
  clientRect: MentionClientRect | null;
  getLiveClientRect?: () => MentionClientRect | null;
  onSelect: (doc: ProjectDocumentReference) => void;
  onHoverIndex: (index: number) => void;
  onClose: () => void;
}

function getKindBadgeVariant(
  kind: ProjectDocumentRefKind
): "info" | "success" | "secondary" {
  switch (kind) {
    case "SPK":
    case "USPK":
    case "BAST_JASA":
      return "success";
    case "PR":
    case "PO":
    case "GR":
    case "BAST_BARANG":
      return "info";
    case "AFCE":
    case "PROYEK":
      return "secondary";
  }
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerQuery);
  if (matchIdx === -1) return text;

  const before = text.slice(0, matchIdx);
  const match = text.slice(matchIdx, matchIdx + trimmed.length);
  const after = text.slice(matchIdx + trimmed.length);

  return (
    <>
      {before}
      <mark className="rounded-xs bg-status-info-bg px-0.5 font-semibold text-status-info-text">
        {match}
      </mark>
      {after}
    </>
  );
}

export function DocumentSuggestionPopover({
  open,
  query,
  items,
  totalAvailableCount,
  selectedIndex,
  clientRect,
  getLiveClientRect,
  onSelect,
  onHoverIndex,
  onClose,
}: DocumentSuggestionPopoverProps) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const liveRectGetterRef = useRef(getLiveClientRect);
  liveRectGetterRef.current = getLiveClientRect;

  const lastRectRef = useRef<MentionClientRect | null>(clientRect);
  if (clientRect) {
    lastRectRef.current = clientRect;
  }

  // Objek measurable baru setiap kali clientRect berubah agar Radix PopperAnchor
  // memicu reposisi Floating UI dengan koordinat viewport murni (kebal transform drawer).
  const virtualAnchorObj = React.useMemo(() => {
    const getBoundingClientRect = () => {
      const live = liveRectGetterRef.current?.() ?? lastRectRef.current;
      if (!live) return new DOMRect(0, 0, 1, 16);
      return new DOMRect(
        live.left,
        live.top,
        Math.max(live.width, 1),
        Math.max(live.height, 16)
      );
    };
    return { getBoundingClientRect };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientRect?.left, clientRect?.top, clientRect?.width, clientRect?.height, open]);

  const virtualRef = useRef(virtualAnchorObj);
  virtualRef.current = virtualAnchorObj;

  useEffect(() => {
    if (!open || items.length === 0) return;
    const activeEl = itemRefs.current[selectedIndex];
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [open, selectedIndex, items.length]);

  const trimmedQuery = query.trim();

  return (
    <Popover
      open={open && Boolean(clientRect)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <PopoverAnchor virtualRef={virtualRef} />
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        avoidCollisions
        collisionPadding={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onFocusOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest(".wm-comment-editor")) {
            e.preventDefault();
          }
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
        className="z-[60] w-80 sm:w-96 overflow-hidden rounded-lg border border-line bg-surface-elevated p-0 text-ink-primary shadow-elevated"
      >
        <div className="flex items-center justify-between border-b border-line-subtle bg-sidebar px-2.5 py-1.5">
          <span className="text-[11px] font-semibold text-ink-secondary">
            Sisipkan No. Dokumen
          </span>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            {items.length} dokumen
          </span>
        </div>

        <div
          role="listbox"
          aria-label="Daftar pilihan nomor dokumen proyek"
          className="max-h-64 overflow-y-auto p-1"
        >
          {items.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-ink-muted">
              {totalAvailableCount === 0 ? (
                "Belum ada nomor dokumen (AFCE/PR/PO/SPK) yang tercatat pada proyek ini."
              ) : trimmedQuery ? (
                <>
                  Tidak ditemukan dokumen untuk{" "}
                  <span className="font-medium text-ink-secondary">
                    &ldquo;{trimmedQuery}&rdquo;
                  </span>
                  . Tekan Esc untuk menutup.
                </>
              ) : (
                "Tidak ada dokumen tersedia."
              )}
            </div>
          ) : (
            items.map((doc, index) => {
              const isSelected = index === selectedIndex;
              return (
                <button
                  key={doc.id}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onMouseEnter={() => onHoverIndex(index)}
                  onClick={() => onSelect(doc)}
                  className={cn(
                    "flex w-full min-h-[44px] sm:min-h-[40px] items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isSelected
                      ? "bg-brand-subtle ring-1 ring-inset ring-brand-border text-ink-primary"
                      : "hover:bg-surface-hover text-ink-primary"
                  )}
                >
                  <Badge
                    variant={getKindBadgeVariant(doc.kind)}
                    className="mt-0.5 h-4 shrink-0 px-1.5 py-0 text-[9px] font-semibold"
                  >
                    {doc.kindLabel}
                  </Badge>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-ink-primary tabular-nums">
                        {renderHighlightedText(doc.code, query)}
                      </span>
                      {doc.status && (
                        <span className="shrink-0 text-[10px] text-ink-muted">
                          {doc.status}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                      {doc.subtitle}
                      {doc.secondaryCode ? ` (${doc.secondaryCode})` : ""}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between border-t border-line-subtle bg-sidebar px-2.5 py-1 text-[10px] text-ink-muted">
          <span>Ketik spk / po / pr / afce</span>
          <span>Enter sisipkan / Esc tutup</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
