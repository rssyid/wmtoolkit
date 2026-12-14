"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  FileCheck2,
  GitBranch,
  PlusCircle,
} from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useOnboarding } from "@/context/onboarding-context";

const RINGKASAN_FASE = [
  {
    nomor: "1",
    judul: "Inisiasi proyek (4 langkah)",
    detail: "Catat proyek, lokasi blok kebun, AFCE awal, jadwal baseline, dan WBS berbobot 100%.",
  },
  {
    nomor: "2",
    judul: "Otorisasi AFCE berbasis SAP",
    detail: "Catat persetujuan berjenjang per level jabatan sampai status AFCE menjadi Disetujui.",
  },
  {
    nomor: "3",
    judul: "Cabang paralel: jalur barang dan jalur jasa",
    detail: "Jalur barang (PR, evaluasi vendor, PO, GR, BAST) dan jalur jasa (USPK, evaluasi teknis, SPK) berjalan bersamaan.",
  },
  {
    nomor: "4",
    judul: "Pelaksanaan fisik dan Kurva-S",
    detail: "Catat progres harian atau mingguan, pantau Kurva-S dan Gantt, lalu simpan berkas proyek via Cloudflare R2 atau Google Drive.",
  },
  {
    nomor: "5",
    judul: "Pemantauan EWS dan laporan 4 tab",
    detail: "Pantau jadwal terlambat di Dasbor, buka 4 tab di halaman Laporan termasuk Matriks progres mingguan, lalu ekspor ke Excel, CSV, atau PDF.",
  },
];

export function OnboardingWelcomeDialog() {
  const router = useRouter();
  const { userProfile, activeRole, canEditProjects } = useUserUiState();
  const { welcomeModalOpen, dismissWelcomeModal } = useOnboarding();

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      dismissWelcomeModal();
    }
  };

  const handleGoToGuide = () => {
    dismissWelcomeModal();
    router.push("/guide");
  };

  const handleGoToNewProject = () => {
    dismissWelcomeModal();
    router.push("/workspace/new");
  };

  const displayName = userProfile?.fullName || "Rekan operasional";

  return (
    <Dialog open={welcomeModalOpen} onOpenChange={handleOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-base sm:text-lg font-bold text-ink-primary">
              Selamat datang di WM-Toolkit, {displayName}
            </DialogTitle>
            <Badge
              variant="outline"
              className="text-[10px] font-bold px-1.5 py-0.5 border-brand-border bg-brand-subtle text-brand-subtle-text"
            >
              {activeRole}
            </Badge>
          </div>
          <DialogDescription className="text-xs leading-relaxed text-ink-secondary pt-1">
            WM-Toolkit membantu Anda mencatat dan memantau proyek teknis perkebunan sawit. Pahami prinsip inti dan urutan kerja PIC sebelum mulai mencatat proyek.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-status-warning-text">
                <FileCheck2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Pencatatan manual berbasis SAP</span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-primary">
                Persetujuan AFCE di sini tidak mengubah SAP otomatis. Anda mencatat hasil persetujuan beserta nomor dan bukti SAP.
              </p>
            </div>

            <div className="rounded-lg border border-brand-border bg-brand-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-brand-subtle-text">
                <GitBranch className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Dua jalur paralel setelah AFCE disetujui</span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-primary">
                Setelah AFCE disetujui, satu proyek bisa menjalankan jalur barang dan jalur jasa secara bersamaan hingga selesai.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-ink-primary">
              Alur kerja utama operasional PIC
            </h3>
            <ol className="space-y-2">
              {RINGKASAN_FASE.map((item) => (
                <li
                  key={item.nomor}
                  className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-3 py-2"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold font-mono tabular-nums text-ink-on-accent mt-0.5">
                    {item.nomor}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-primary leading-snug">
                      {item.judul}
                    </p>
                    <p className="text-[11px] text-ink-secondary leading-relaxed mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <p className="text-[11px] text-ink-secondary rounded-md bg-sidebar px-3 py-2 border border-line">
            Anda bisa membuka kembali panduan dan daftar langkah ini kapan saja lewat menu Panduan PIC di sidebar kiri. Jika daftar proyek kosong setelah masuk, minta Admin memeriksa penugasan PT pada akun Anda.
          </p>
        </DialogBody>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={dismissWelcomeModal}
            className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs"
          >
            Lewati sekarang
          </Button>
          {canEditProjects && (
            <Button
              type="button"
              variant="outline"
              onClick={handleGoToNewProject}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Buat proyek pertama</span>
            </Button>
          )}
          <Button
            type="button"
            onClick={handleGoToGuide}
            className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5 font-semibold"
          >
            <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Buka panduan dan daftar cek</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
