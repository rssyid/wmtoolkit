"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RefreshCcw } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="w-12 h-12 rounded-full bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger-text">
        <AlertTriangle className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-ink-primary">
        Terjadi Kesalahan pada Halaman
      </h1>
      <p className="text-xs text-ink-secondary max-w-md">
        {error.message || "Sistem mengalami kendala saat memuat data. Silakan coba muat ulang halaman."}
      </p>
      <Button
        onClick={() => reset()}
        className="h-8 text-xs gap-2"
      >
        <RefreshCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        Muat Ulang Komponen
      </Button>
    </div>
  );
}
