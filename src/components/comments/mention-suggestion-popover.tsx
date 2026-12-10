"use client";

import React, { useEffect, useRef } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getUserInitials } from "@/lib/comment-format-utils";
import { cn } from "@/lib/utils";
import type { AppUser } from "@/types";

export interface MentionClientRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MentionSuggestionPopoverProps {
  open: boolean;
  query: string;
  items: AppUser[];
  selectedIndex: number;
  clientRect: MentionClientRect | null;
  getLiveClientRect?: () => MentionClientRect | null;
  priorityUserIds?: string[];
  onSelect: (user: AppUser) => void;
  onHoverIndex: (index: number) => void;
  onClose: () => void;
}

function renderHighlightedName(name: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return name;

  const lowerName = name.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const matchIdx = lowerName.indexOf(lowerQuery);
  if (matchIdx === -1) return name;

  const before = name.slice(0, matchIdx);
  const match = name.slice(matchIdx, matchIdx + trimmed.length);
  const after = name.slice(matchIdx + trimmed.length);

  return (
    <>
      {before}
      <mark className="rounded-xs bg-brand-subtle px-0.5 text-brand-subtle-text font-semibold">
        {match}
      </mark>
      {after}
    </>
  );
}

export function MentionSuggestionPopover({
  open,
  query,
  items,
  selectedIndex,
  clientRect,
  getLiveClientRect,
  priorityUserIds = [],
  onSelect,
  onHoverIndex,
  onClose,
}: MentionSuggestionPopoverProps) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const liveRectGetterRef = useRef(getLiveClientRect);
  liveRectGetterRef.current = getLiveClientRect;

  const lastRectRef = useRef<MentionClientRect | null>(clientRect);
  if (clientRect) {
    lastRectRef.current = clientRect;
  }

  const prioritySet = React.useMemo(
    () => new Set(priorityUserIds),
    [priorityUserIds]
  );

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
        className="z-[60] w-72 sm:w-80 overflow-hidden rounded-lg border border-line bg-surface-elevated p-0 text-ink-primary shadow-elevated"
      >
        <div className="flex items-center justify-between border-b border-line-subtle bg-sidebar px-2.5 py-1.5">
          <span className="text-[11px] font-semibold text-ink-secondary">
            Sebut rekan kerja
          </span>
          <span className="text-[11px] font-mono text-ink-muted tabular-nums">
            {items.length} aktif
          </span>
        </div>

        <div
          role="listbox"
          aria-label="Daftar pilihan rekan kerja untuk mention"
          className="max-h-60 overflow-y-auto p-1"
        >
          {items.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-ink-muted">
              {trimmedQuery ? (
                <>
                  Tidak ditemukan rekan kerja untuk{" "}
                  <span className="font-medium text-ink-secondary">
                    &ldquo;{trimmedQuery}&rdquo;
                  </span>
                  . Tekan Esc untuk menutup.
                </>
              ) : (
                "Belum ada anggota tim berstatus aktif."
              )}
            </div>
          ) : (
            items.map((user, index) => {
              const isSelected = index === selectedIndex;
              const isPic = prioritySet.has(user.id);
              return (
                <button
                  key={user.id}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    // Cegah editor kehilangan fokus sebelum node mention disisipkan
                    e.preventDefault();
                  }}
                  onMouseEnter={() => onHoverIndex(index)}
                  onClick={() => onSelect(user)}
                  className={cn(
                    "flex w-full min-h-[44px] sm:min-h-[40px] items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isSelected
                      ? "bg-brand-subtle ring-1 ring-inset ring-brand-border text-ink-primary"
                      : "hover:bg-surface-hover text-ink-primary"
                  )}
                >
                  <Avatar className="h-7 w-7 shrink-0 border border-brand-border bg-brand-subtle text-[10px] font-semibold text-brand-subtle-text">
                    <AvatarFallback className="bg-brand-subtle text-brand-subtle-text">
                      {getUserInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium text-ink-primary">
                        {renderHighlightedName(user.name, query)}
                      </span>
                      {isPic && (
                        <Badge
                          variant="success"
                          className="h-4 shrink-0 px-1 py-0 text-[9px] font-semibold"
                        >
                          PIC
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-secondary">
                      <span className="shrink-0">{user.role}</span>
                      {user.estateName && (
                        <>
                          <span aria-hidden="true">/</span>
                          <span className="truncate">{user.estateName}</span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between border-t border-line-subtle bg-sidebar px-2.5 py-1 text-[10px] text-ink-muted">
          <span>Panah atas/bawah untuk memilih</span>
          <span>Enter atau Tab untuk menyisipkan, Esc untuk tutup</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
