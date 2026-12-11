"use client";

import * as React from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const ID_MONTHS_FULL = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const ID_WEEKDAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function parseYmd(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayLocal(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export interface DatePickerInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  inputSize?: "sm" | "md" | null;
  error?: boolean;
}

const SIZE_CLASSES: Record<"sm" | "md", string> = {
  sm: "h-7 px-2 py-1 text-xs pr-7",
  md: "h-8 px-2.5 py-1 text-[13px] pr-8",
};

export const DatePickerInput = React.forwardRef<HTMLInputElement, DatePickerInputProps>(
  (
    {
      className,
      inputSize = "md",
      error = false,
      value,
      defaultValue,
      onChange,
      min,
      max,
      disabled,
      required,
      name,
      id,
      ...props
    },
    forwardedRef
  ) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = React.useState<string>(
      typeof defaultValue === "string" ? defaultValue : ""
    );

    const currentValue = isControlled ? String(value ?? "") : uncontrolledValue;
    const selectedDate = React.useMemo(() => parseYmd(currentValue), [currentValue]);
    const minDate = React.useMemo(() => parseYmd(min), [min]);
    const maxDate = React.useMemo(() => parseYmd(max), [max]);
    const today = React.useMemo(() => getTodayLocal(), []);

    const [open, setOpen] = React.useState(false);
    const [viewDate, setViewDate] = React.useState<Date>(() => {
      const base = selectedDate || today;
      return new Date(base.getFullYear(), base.getMonth(), 1);
    });

    React.useEffect(() => {
      if (open) {
        const base = selectedDate || today;
        setViewDate(new Date(base.getFullYear(), base.getMonth(), 1));
      }
    }, [open, selectedDate, today]);

    const emitValueChange = React.useCallback(
      (nextYmd: string) => {
        if (!isControlled) {
          setUncontrolledValue(nextYmd);
        }
        if (innerRef.current) {
          innerRef.current.value = nextYmd;
          const syntheticEvent = {
            target: innerRef.current,
            currentTarget: innerRef.current,
          } as React.ChangeEvent<HTMLInputElement>;
          onChange?.(syntheticEvent);
        } else {
          const fallbackTarget = {
            value: nextYmd,
            name: name ?? "",
            id: id ?? "",
          } as HTMLInputElement;
          onChange?.({
            target: fallbackTarget,
            currentTarget: fallbackTarget,
          } as React.ChangeEvent<HTMLInputElement>);
        }
      },
      [id, isControlled, name, onChange]
    );

    const isDateOutOfRange = React.useCallback(
      (candidate: Date) => {
        const ymd = formatYmd(candidate);
        if (minDate && ymd < formatYmd(minDate)) return true;
        if (maxDate && ymd > formatYmd(maxDate)) return true;
        return false;
      },
      [minDate, maxDate]
    );

    const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isControlled) {
        setUncontrolledValue(e.target.value);
      }
      onChange?.(e);
    };

    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();

    const yearOptions = React.useMemo(() => {
      const baseYear = today.getFullYear();
      const minY = Math.min(baseYear - 10, viewYear, selectedDate?.getFullYear() ?? baseYear);
      const maxY = Math.max(baseYear + 15, viewYear, selectedDate?.getFullYear() ?? baseYear);
      const years: number[] = [];
      for (let y = minY; y <= maxY; y += 1) {
        years.push(y);
      }
      return years;
    }, [today, viewYear, selectedDate]);

    const calendarCells = React.useMemo(() => {
      const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
      // Senin = 0, Minggu = 6
      const startWeekday = (firstDayOfMonth.getDay() + 6) % 7;
      const gridStart = new Date(viewYear, viewMonth, 1 - startWeekday);

      const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];
      for (let i = 0; i < 42; i += 1) {
        const cellDate = new Date(
          gridStart.getFullYear(),
          gridStart.getMonth(),
          gridStart.getDate() + i
        );
        cells.push({
          date: cellDate,
          inCurrentMonth: cellDate.getMonth() === viewMonth,
        });
      }
      return cells;
    }, [viewYear, viewMonth]);

    const selectedYmd = selectedDate ? formatYmd(selectedDate) : "";
    const todayYmd = formatYmd(today);
    const sizeKey = inputSize === "sm" ? "sm" : "md";

    return (
      <div className="relative flex w-full items-center">
        <input
          ref={setRefs}
          id={id}
          name={name}
          type="date"
          data-wm-date-input="true"
          value={isControlled ? currentValue : undefined}
          defaultValue={!isControlled ? currentValue : undefined}
          onChange={handleNativeChange}
          min={min}
          max={max}
          disabled={disabled}
          required={required}
          aria-invalid={error || undefined}
          className={cn(
            "block w-full rounded-md border bg-surface text-ink-primary placeholder:text-ink-muted font-mono tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
            SIZE_CLASSES[sizeKey],
            error
              ? "border-status-danger-dot focus-visible:border-status-danger-dot focus-visible:ring-status-danger-dot"
              : "border-line-strong focus-visible:border-brand focus-visible:ring-[var(--focus-ring)]",
            className,
            sizeKey === "sm" ? "pr-7" : "pr-8"
          )}
          {...props}
        />

        <Popover open={open} onOpenChange={setOpen} modal={true}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label="Buka kalender"
              aria-expanded={open}
              className={cn(
                "absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
              )}
            >
              <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </PopoverTrigger>

          <PopoverContent
            align="end"
            sideOffset={6}
            className="z-[60] w-[272px] p-3 border border-line bg-surface-elevated text-ink-primary shadow-elevated"
          >
            {/* Navigasi Bulan & Tahun */}
            <div className="flex items-center justify-between gap-1.5 mb-2.5">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => setViewDate(new Date(viewYear, viewMonth - 1, 1))}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <div className="flex items-center gap-1 min-w-0">
                <select
                  aria-label="Pilih bulan"
                  value={viewMonth}
                  onChange={(e) => setViewDate(new Date(viewYear, Number(e.target.value), 1))}
                  className="h-7 rounded-md border border-line-strong bg-surface px-1.5 text-xs font-semibold text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  {ID_MONTHS_FULL.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pilih tahun"
                  value={viewYear}
                  onChange={(e) => setViewDate(new Date(Number(e.target.value), viewMonth, 1))}
                  className="h-7 rounded-md border border-line-strong bg-surface px-1.5 text-xs font-mono tabular-nums font-semibold text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => setViewDate(new Date(viewYear, viewMonth + 1, 1))}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {/* Header Nama Hari */}
            <div className="grid grid-cols-7 gap-0.5 mb-1 text-center">
              {ID_WEEKDAYS_SHORT.map((day) => (
                <span
                  key={day}
                  className="py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted"
                >
                  {day}
                </span>
              ))}
            </div>

            {/* Grid Tanggal */}
            <div className="grid grid-cols-7 gap-0.5">
              {calendarCells.map(({ date: cellDate, inCurrentMonth }) => {
                const cellYmd = formatYmd(cellDate);
                const isSelected = selectedYmd === cellYmd;
                const isToday = todayYmd === cellYmd;
                const outOfRange = isDateOutOfRange(cellDate);

                return (
                  <button
                    key={cellYmd}
                    type="button"
                    disabled={outOfRange}
                    aria-label={cellDate.toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                    aria-pressed={isSelected}
                    onClick={() => {
                      emitValueChange(cellYmd);
                      setOpen(false);
                    }}
                    className={cn(
                      "h-8 w-full rounded-md text-xs font-mono tabular-nums transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer",
                      isSelected
                        ? "bg-brand text-ink-on-accent font-semibold"
                        : isToday
                        ? "border border-brand-border bg-brand-subtle text-brand-subtle-text font-semibold hover:bg-surface-hover"
                        : inCurrentMonth
                        ? "text-ink-primary hover:bg-surface-hover"
                        : "text-ink-muted font-normal hover:bg-surface-hover hover:text-ink-secondary",
                      outOfRange && "opacity-35 cursor-not-allowed hover:bg-transparent"
                    )}
                  >
                    {cellDate.getDate()}
                  </button>
                );
              })}
            </div>

            {/* Footer Aksi Cepat */}
            <div className="mt-2.5 pt-2 border-t border-line-subtle flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isDateOutOfRange(today)}
                onClick={() => {
                  emitValueChange(todayYmd);
                  setOpen(false);
                }}
                className="px-2 py-1 rounded text-[11px] font-medium text-brand-subtle-text hover:bg-brand-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Hari ini
              </button>

              {!required && (
                <button
                  type="button"
                  disabled={!currentValue}
                  onClick={() => {
                    emitValueChange("");
                    setOpen(false);
                  }}
                  className="px-2 py-1 rounded text-[11px] font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    );
  }
);
DatePickerInput.displayName = "DatePickerInput";
