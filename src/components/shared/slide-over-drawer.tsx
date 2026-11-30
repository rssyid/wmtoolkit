"use client";

import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SlideOverDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  code?: string;
  status?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SlideOverDrawerProps["size"]>, string> = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[520px]",
  lg: "sm:max-w-[680px]",
};

export function SlideOverDrawer({
  open,
  onOpenChange,
  title,
  description,
  code,
  status,
  headerActions,
  footer,
  size = "md",
  children,
  className,
}: SlideOverDrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        />
        <DialogPrimitive.Content
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col border-l border-line bg-surface-elevated text-ink-primary shadow-drawer transition-transform duration-150 ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right focus:outline-none",
            SIZE_CLASSES[size],
            className
          )}
        >
          {/* Sticky Header */}
          <div className="flex min-h-[52px] items-start justify-between gap-3 border-b border-line-subtle bg-surface px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              {(code || status) && (
                <div className="flex flex-wrap items-center gap-2">
                  {code && (
                    <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary text-code-id">
                      {code}
                    </span>
                  )}
                  {status}
                </div>
              )}
              <DialogPrimitive.Title className="text-sm font-semibold leading-5 text-ink-primary">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-xs leading-4 text-ink-secondary">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  Panel detail untuk {title}
                </DialogPrimitive.Description>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {headerActions}
              <DialogPrimitive.Close
                aria-label="Tutup panel"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>

          {/* Optional Sticky Footer */}
          {footer && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle bg-surface px-4 py-3">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
