"use client";

import React from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ThemeToggleProps {
  variant?: "icon" | "segmented" | "labeled";
  size?: "sm" | "md";
  className?: string;
}

export function ThemeToggle({
  variant = "icon",
  size = "md",
  className,
}: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");

  if (variant === "segmented") {
    return (
      <div
        role="group"
        aria-label="Pilih mode tampilan"
        className={cn(
          "inline-flex items-center rounded-md border border-line bg-sidebar p-0.5",
          className
        )}
      >
        <button
          type="button"
          onClick={() => setTheme("light")}
          aria-pressed={!isDark}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            size === "sm" ? "h-6" : "h-7",
            !isDark
              ? "border border-line-subtle bg-surface text-ink-primary"
              : "text-ink-secondary hover:text-ink-primary"
          )}
        >
          <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Terang</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme("dark")}
          aria-pressed={isDark}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            size === "sm" ? "h-6" : "h-7",
            isDark
              ? "border border-line-subtle bg-surface text-ink-primary"
              : "text-ink-secondary hover:text-ink-primary"
          )}
        >
          <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Gelap</span>
        </button>
      </div>
    );
  }

  if (variant === "labeled") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
          size === "sm" ? "h-7" : "h-8",
          className
        )}
      >
        {isDark ? (
          <>
            <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Mode terang</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Mode gelap</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
      aria-label={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
      className={cn(
        "inline-flex items-center justify-center rounded-md border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        size === "sm" ? "h-11 w-11 sm:h-7 sm:w-7" : "h-11 w-11 sm:h-8 sm:w-8",
        className
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
