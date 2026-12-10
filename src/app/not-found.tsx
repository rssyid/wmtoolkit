import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
      <div className="p-3 bg-status-warning-bg border border-status-warning-border rounded-full text-status-warning-text">
        <AlertCircle className="w-10 h-10" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-ink-primary">
        Halaman tidak ditemukan (404)
      </h1>
      <p className="text-xs text-ink-secondary max-w-sm leading-relaxed">
        Halaman yang Anda cari tidak tersedia atau alamatnya telah berubah. Kembali ke dasbor untuk melanjutkan pekerjaan Anda.
      </p>
      <Button asChild size="sm">
        <Link href="/dashboard">
          Kembali ke dasbor
        </Link>
      </Button>
    </div>
  );
}
