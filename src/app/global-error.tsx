"use client";

import "./globals.css";
import React from "react";
import { AlertTriangle, RefreshCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem("theme");
      const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
      setIsDark(stored === "dark" || (stored !== "light" && prefersDark));
    } catch {
      setIsDark(false);
    }
  }, []);

  return (
    <html lang="id" className={isDark ? "dark" : undefined}>
      <head>
        <title>Kesalahan sistem - WM-Toolkit</title>
      </head>
      <body className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4 bg-canvas text-ink-primary font-sans">
        <div className="w-12 h-12 rounded-full bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger-text">
          <AlertTriangle className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-ink-primary">
          Kesalahan sistem global
        </h1>
        <p className="text-xs text-ink-secondary max-w-md">
          {error.message || "Aplikasi mengalami kendala sistem. Muat ulang aplikasi untuk melanjutkan."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="h-8 px-4 rounded-md text-xs font-semibold bg-brand text-ink-on-accent hover:bg-brand-hover flex items-center gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <RefreshCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Muat ulang aplikasi
        </button>
      </body>
    </html>
  );
}
