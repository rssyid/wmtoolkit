"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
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

export interface SearchableSelectOption {
  value: string;
  label: string;
  subLabel?: string;
  badge?: string;
}

export interface SearchableSelectProps {
  id?: string;
  "aria-label"?: string;
  value?: string;
  onValueChange: (value: string) => void;
  options: (SearchableSelectOption | string)[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  triggerClassName?: string;
  contentClassName?: string;
  disabled?: boolean;
  modal?: boolean;
}

export function SearchableSelect({
  id,
  "aria-label": ariaLabel,
  value,
  onValueChange,
  options,
  placeholder = "Pilih opsi...",
  searchPlaceholder = "Ketik untuk mencari...",
  emptyText = "Tidak ada hasil yang cocok.",
  className,
  triggerClassName,
  contentClassName,
  disabled = false,
  modal = true,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [triggerWidth, setTriggerWidth] = React.useState<number | undefined>(undefined);
  const listboxId = React.useId();

  // Normalize options to object format
  const normalizedOptions: SearchableSelectOption[] = React.useMemo(() => {
    return options.map((opt) => {
      if (typeof opt === "string") {
        return { value: opt, label: opt };
      }
      return opt;
    });
  }, [options]);

  // Find currently selected option
  const selectedOption = React.useMemo(() => {
    return normalizedOptions.find((opt) => opt.value === value);
  }, [normalizedOptions, value]);

  // Measure trigger width when opening
  React.useEffect(() => {
    if (open && triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth);
    }
  }, [open]);

  return (
    <Popover open={open} onOpenChange={setOpen} modal={modal}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          aria-label={ariaLabel}
          ref={triggerRef}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          disabled={disabled}
          className={cn(
            "flex h-8 w-full items-center justify-between rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-normal text-ink-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50",
            !selectedOption && "text-ink-muted",
            triggerClassName,
            className
          )}
        >
          <span className="truncate text-left flex-1">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown className="ml-2 h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("p-0 overflow-hidden rounded-lg border-line bg-surface-elevated shadow-elevated", contentClassName)}
        style={{ width: triggerWidth ? `${Math.max(triggerWidth, 200)}px` : "auto", minWidth: "180px" }}
      >
        <Command className="w-full">
          <CommandInput
            placeholder={searchPlaceholder}
            className="h-8 text-xs py-1"
          />
          <CommandList id={listboxId} role="listbox" className="max-h-60 overflow-y-auto p-1">
            <CommandEmpty className="py-4 text-center text-xs text-ink-muted">
              {emptyText}
            </CommandEmpty>
            <CommandGroup>
              {normalizedOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <CommandItem
                    key={opt.value}
                    value={`${opt.label} ${opt.subLabel || ""} ${opt.value}`}
                    onSelect={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between text-xs px-2.5 py-1.5 cursor-pointer rounded-sm text-ink-primary hover:bg-surface-hover",
                      isSelected && "font-semibold bg-brand-subtle text-brand-subtle-text"
                    )}
                  >
                    <div className="flex flex-col truncate pr-2">
                      <span className="truncate">{opt.label}</span>
                      {opt.subLabel && (
                        <span className="text-[10px] text-ink-muted truncate font-mono">
                          {opt.subLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span className="px-1.5 py-0.5 rounded-sm text-[10px] font-medium bg-surface-active text-ink-secondary">
                          {opt.badge}
                        </span>
                      )}
                      <Check
                        aria-hidden="true"
                        className={cn(
                          "h-3.5 w-3.5 text-brand transition-opacity",
                          isSelected ? "opacity-100" : "opacity-0"
                        )}
                      />
                    </div>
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
