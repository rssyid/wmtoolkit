"use client";

import React from "react";
import { AlertCircle, ArrowUpDown, ChevronDown, ChevronRight, FolderSearch } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/shared/status-pill";
import { PriorityFlag, type PriorityLevel } from "@/components/shared/priority-flag";
import { AvatarGroup, type AvatarGroupItem } from "@/components/shared/avatar-group";

/* -------------------------------------------------------------------------- */
/* TaskGroupHeader: Collapsible ClickUp-style group header                    */
/* -------------------------------------------------------------------------- */

export interface TaskGroupHeaderProps {
  title: string;
  count?: number;
  status?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function TaskGroupHeader({
  title,
  count,
  status,
  collapsed = false,
  onToggleCollapse,
  rightSlot,
  className,
}: TaskGroupHeaderProps) {
  return (
    <div
      className={cn(
        "flex h-9 items-center justify-between gap-3 border-y border-line bg-sidebar px-3",
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1.5 rounded-sm px-1 py-0.5 text-left text-xs font-semibold text-ink-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            )}
            {status ? <StatusPill status={status} size="sm" /> : <span>{title}</span>}
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
            {status ? <StatusPill status={status} size="sm" /> : <span>{title}</span>}
          </div>
        )}

        {status && (
          <span className="text-xs font-semibold text-ink-primary truncate">{title}</span>
        )}

        {typeof count === "number" && (
          <span className="rounded-xs bg-surface-active px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
            {count}
          </span>
        )}
      </div>

      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TaskRow: High-density 38px operational row                                 */
/* -------------------------------------------------------------------------- */

export interface TaskRowProps {
  code?: string;
  title: string;
  subtitle?: string;
  status?: string;
  priority?: PriorityLevel;
  assignees?: AvatarGroupItem[];
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  actionsClassName?: string;
  onClick?: () => void;
  isSelected?: boolean;
  className?: string;
}

export function TaskRow({
  code,
  title,
  subtitle,
  status,
  priority,
  assignees,
  meta,
  actions,
  actionsClassName,
  onClick,
  isSelected = false,
  className,
}: TaskRowProps) {
  return (
    <div
      className={cn(
        "group relative flex flex-col gap-2 border-b border-line-subtle bg-surface px-3 py-2.5 transition-colors hover:bg-surface-hover sm:min-h-[38px] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:py-1.5",
        isSelected && "bg-brand-subtle hover:bg-brand-subtle",
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {code && (
          <span className="shrink-0 rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary text-code-id sm:w-[104px] sm:text-center">
            {code}
          </span>
        )}

        <div className="flex items-center gap-2 min-w-0 flex-1">
          {onClick ? (
            <button
              type="button"
              onClick={onClick}
              className="min-w-0 max-w-full cursor-pointer truncate text-left text-[13px] font-medium text-ink-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
            >
              {title}
            </button>
          ) : (
            <span className="min-w-0 truncate text-[13px] font-medium text-ink-primary">{title}</span>
          )}

          {subtitle && (
            <span className="hidden 2xl:inline max-w-[200px] truncate text-xs text-ink-muted">
              {subtitle}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:justify-end sm:gap-3 sm:shrink-0">
        <div className="flex flex-wrap items-center gap-2 sm:contents">
          {meta}

          {priority && (
            <div className="flex items-center sm:w-[68px] sm:shrink-0">
              <PriorityFlag priority={priority} size="sm" />
            </div>
          )}

          {status && (
            <div className="flex items-center sm:w-[106px] sm:shrink-0">
              <StatusPill status={status} size="sm" />
            </div>
          )}

          {assignees !== undefined && (
            <div className="flex items-center sm:w-[32px] sm:justify-center sm:shrink-0">
              {assignees.length > 0 ? (
                <AvatarGroup users={assignees} max={3} size="xs" />
              ) : (
                <span className="text-xs text-ink-muted">-</span>
              )}
            </div>
          )}
        </div>

        {actions && (
          <div
            className={cn(
              "relative z-10 flex items-center justify-end gap-1 sm:shrink-0",
              actionsClassName
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CompactTable: High-density generic data grid with full UI states (R-27)    */
/* -------------------------------------------------------------------------- */

export interface CompactColumn<T> {
  key: string;
  header: string;
  accessor: (row: T) => React.ReactNode;
  align?: "left" | "right" | "center";
  width?: string;
  numeric?: boolean;
  sortable?: boolean;
  onSort?: () => void;
  sortActive?: boolean;
  sortDirection?: "asc" | "desc";
  headerClassName?: string;
  cellClassName?: string;
}

export interface CompactTableEmptyState {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface CompactTableProps<T> {
  columns: CompactColumn<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  density?: "compact" | "comfortable";
  onRowClick?: (row: T) => void;
  selectedRowKey?: string | null;
  getRowClassName?: (row: T) => string | undefined;
  renderExpandedRow?: (row: T) => React.ReactNode;
  stickyHeader?: boolean;
  isLoading?: boolean;
  loadingMessage?: string;
  error?: string | null;
  onRetry?: () => void;
  emptyState?: CompactTableEmptyState;
  caption?: string;
  className?: string;
}

export function CompactTable<T>({
  columns,
  data,
  keyExtractor,
  density = "compact",
  onRowClick,
  selectedRowKey,
  getRowClassName,
  renderExpandedRow,
  stickyHeader = false,
  isLoading = false,
  loadingMessage = "Memuat data operasional...",
  error = null,
  onRetry,
  emptyState = {
    title: "Tidak ada data yang cocok",
    description: "Sesuaikan filter atau tambahkan entri baru untuk melihat daftar di sini.",
  },
  caption,
  className,
}: CompactTableProps<T>) {
  const rowHeightClass = density === "compact" ? "h-[38px]" : "h-11";
  const cellPadClass = density === "compact" ? "px-3 py-1.5" : "px-3.5 py-2.5";

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "overflow-hidden rounded-lg border border-line bg-surface",
          className
        )}
      >
        <div className="border-b border-line bg-sidebar px-3 py-2 text-xs font-medium text-ink-secondary">
          {loadingMessage}
        </div>
        <div className="divide-y divide-line-subtle">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex h-[38px] items-center gap-3 px-3">
              <div className="h-3 w-20 animate-pulse rounded-xs bg-surface-active" />
              <div className="h-3 flex-1 animate-pulse rounded-xs bg-surface-hover" />
              <div className="h-4 w-20 animate-pulse rounded-xs bg-surface-active" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-status-danger-border bg-status-danger-bg px-4 py-8 text-center",
          className
        )}
      >
        <AlertCircle
          className="mb-2 h-6 w-6 text-status-danger-dot"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-status-danger-text">Gagal memuat data</p>
        <p className="mt-1 max-w-md text-xs text-status-danger-text">{error}</p>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry} className="mt-3">
            Coba lagi
          </Button>
        )}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface px-4 py-10 text-center",
          className
        )}
      >
        <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-sidebar text-ink-muted">
          <FolderSearch className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-ink-primary">{emptyState.title}</p>
        {emptyState.description && (
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">
            {emptyState.description}
          </p>
        )}
        {emptyState.actionLabel && emptyState.onAction && (
          <Button size="sm" variant="outline" onClick={emptyState.onAction} className="mt-3">
            {emptyState.actionLabel}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative w-full overflow-x-auto rounded-lg border border-line bg-surface",
        className
      )}
    >
      <table className="w-full border-collapse text-left text-[13px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead
          className={cn(
            "border-b border-line bg-sidebar",
            stickyHeader && "sticky top-0 z-10"
          )}
        >
          <tr>
            {columns.map((col) => {
              const alignClass =
                col.align === "right"
                  ? "text-right"
                  : col.align === "center"
                  ? "text-center"
                  : "text-left";

              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={
                    col.sortable
                      ? col.sortActive
                        ? col.sortDirection === "desc"
                          ? "descending"
                          : "ascending"
                        : "none"
                      : undefined
                  }
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    "h-9 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-secondary whitespace-nowrap",
                    alignClass,
                    col.headerClassName
                  )}
                >
                  {col.sortable && col.onSort ? (
                    <button
                      type="button"
                      onClick={col.onSort}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-xs px-1 py-0.5 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        col.sortActive && "text-ink-primary"
                      )}
                    >
                      <span>{col.header}</span>
                      <ArrowUpDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-line-subtle">
          {data.map((row, rowIndex) => {
            const key = keyExtractor(row, rowIndex);
            const isSelected = selectedRowKey === key;
            const expandedContent = renderExpandedRow ? renderExpandedRow(row) : null;

            return (
              <React.Fragment key={key}>
                <tr
                  data-state={isSelected ? "selected" : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={
                    onRowClick
                      ? (e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest("button, a, input, select, textarea, [role='button']")) return;
                          onRowClick(row);
                        }
                      : undefined
                  }
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            const target = e.target as HTMLElement;
                            if (
                              target.closest(
                                "button, a, input, select, textarea, [role='button']"
                              )
                            ) {
                              return;
                            }
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    rowHeightClass,
                    "bg-surface transition-colors hover:bg-surface-hover",
                    onRowClick &&
                      "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]",
                    isSelected && "bg-brand-subtle hover:bg-brand-subtle",
                    getRowClassName?.(row)
                  )}
                >
                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left";

                    return (
                      <td
                        key={col.key}
                        className={cn(
                          cellPadClass,
                          "align-middle text-[13px] text-ink-primary",
                          col.numeric && "tabular-nums",
                          alignClass,
                          col.cellClassName
                        )}
                      >
                        {col.accessor(row)}
                      </td>
                    );
                  })}
                </tr>
                {expandedContent && (
                  <tr className="bg-sidebar/70">
                    <td colSpan={columns.length} className="p-0 align-top">
                      {expandedContent}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
