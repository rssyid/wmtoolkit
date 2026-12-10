"use client";

import * as React from "react";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

export interface MultiSelectPopoverProps {
  id?: string;
  "aria-label"?: string;
  values: string[];
  onValuesChange: (next: string[]) => void;
  options: string[];
  allLabel?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  countUnitLabel?: string;
  className?: string;
  triggerClassName?: string;
  contentClassName?: string;
  disabled?: boolean;
}

export function MultiSelectPopover({
  id,
  "aria-label": ariaLabel,
  values,
  onValuesChange,
  options,
  allLabel = "Semua pilihan",
  searchPlaceholder = "Cari opsi...",
  emptyText = "Tidak ada opsi yang cocok.",
  countUnitLabel = "dipilih",
  className,
  triggerClassName,
  contentClassName,
  disabled = false,
}: MultiSelectPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [triggerWidth, setTriggerWidth] = React.useState<number | undefined>(undefined);
  const listboxId = React.useId();

  React.useEffect(() => {
    if (open && triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth);
    }
  }, [open]);

  const selectedSet = React.useMemo(() => new Set(values), [values]);

  const toggleOption = (option: string) => {
    if (selectedSet.has(option)) {
      onValuesChange(values.filter((v) => v !== option));
    } else {
      onValuesChange([...values, option]);
    }
  };

  const handleSelectAll = () => {
    onValuesChange([...options]);
  };

  const handleReset = () => {
    onValuesChange([]);
  };

  let triggerSummary = allLabel;
  if (values.length === 1) {
    triggerSummary = values[0];
  } else if (values.length > 1) {
    triggerSummary = `${values.length} ${countUnitLabel}`;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          ref={triggerRef}
          type="button"
          variant="outline"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-normal text-ink-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-8",
            values.length > 0 && "border-brand bg-brand-subtle/40 font-medium text-ink-primary",
            triggerClassName,
            className
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left tabular-nums">
            {triggerSummary}
          </span>
          {values.length > 0 && (
            <span className="ml-1.5 inline-flex h-4 min-w-[18px] shrink-0 items-center justify-center rounded-xs bg-brand px-1 font-mono text-[10px] font-semibold text-ink-on-accent tabular-nums">
              {values.length}
            </span>
          )}
          <ChevronDown
            className="ml-1.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className={cn(
          "overflow-hidden rounded-lg border border-line bg-surface-elevated p-0 shadow-elevated",
          contentClassName
        )}
        style={{
          width: triggerWidth ? `${Math.max(triggerWidth, 240)}px` : "240px",
          minWidth: "220px",
        }}
      >
        <Command className="w-full">
          <CommandInput
            placeholder={searchPlaceholder}
            className="h-9 text-xs sm:h-8"
          />

          <div className="flex items-center justify-between gap-2 border-b border-line-subtle bg-sidebar/60 px-2.5 py-1.5">
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={options.length === 0 || values.length === options.length}
              className="text-[11px] font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
            >
              Pilih semua ({options.length})
            </button>
            {values.length > 0 && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <CommandList
            id={listboxId}
            role="listbox"
            aria-multiselectable="true"
            className="max-h-60 overflow-y-auto p-1"
          >
            <CommandEmpty className="py-4 text-center text-xs text-ink-muted">
              {emptyText}
            </CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = selectedSet.has(option);
                return (
                  <CommandItem
                    key={option}
                    value={option}
                    onSelect={() => toggleOption(option)}
                    className={cn(
                      "flex min-h-[36px] cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-ink-primary hover:bg-surface-hover",
                      isSelected && "bg-brand-subtle/70 font-semibold text-brand-subtle-text"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border transition-colors",
                        isSelected
                          ? "border-brand bg-brand text-ink-on-accent"
                          : "border-line-strong bg-surface"
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" strokeWidth={2.25} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{option}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
