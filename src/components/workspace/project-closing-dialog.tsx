"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAppState } from "@/context/app-state-context";
import { GoodsHandover, Project, PurchaseOrder, ServiceHandover, SPKContract } from "@/types";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ClipboardCheck } from "lucide-react";

interface ProjectClosingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function ProjectClosingDialog({
  open,
  onOpenChange,
  project,
}: ProjectClosingDialogProps) {
  const { pos, goodsHandovers, spkContracts, serviceHandovers, closeProject } = useAppState();

  const [actualEndDate, setActualEndDate] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [forceCloseConfirmed, setForceCloseConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setActualEndDate(project.actualEndDate || new Date().toISOString().split("T")[0]);
      setClosingNotes("");
      setForceCloseConfirmed(false);
    }
  }, [open, project.actualEndDate]);

  const checklist = useMemo(() => {
    const projectPos: PurchaseOrder[] = pos.filter(
      (p) => p.projectId === project.id && !p.deletedAt && p.status !== "Cancelled"
    );
    const projectHandovers: GoodsHandover[] = goodsHandovers.filter(
      (h) => h.projectId === project.id
    );
    const openPosWithoutBast = projectPos.filter(
      (po) => !projectHandovers.some((h) => h.poId === po.id && h.status === "COMPLETED")
    );

    const projectSpks: SPKContract[] = spkContracts.filter(
      (s) => pOrSPKValid(s, project.id)
    );
    const projectServiceHandovers: ServiceHandover[] = serviceHandovers.filter(
      (h) => h.projectId === project.id
    );
    const openSpks = projectSpks.filter((s) => s.status !== "CLOSED");
    const spkWithoutHandover = projectSpks.filter(
      (s) => !projectServiceHandovers.some((h) => h.spkId === s.id && h.status === "COMPLETED")
    );
    const incompleteWorkItems = (project.workItems || []).filter((w) => w.progress < 100);

    const hasOpenItems =
      openPosWithoutBast.length > 0 || openSpks.length > 0 || incompleteWorkItems.length > 0;

    return {
      projectPos,
      openPosWithoutBast,
      projectSpks,
      openSpks,
      spkWithoutHandover,
      incompleteWorkItems,
      hasOpenItems,
    };
  }, [pos, goodsHandovers, spkContracts, serviceHandovers, project]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualEndDate) {
      toast.error("Tanggal selesai aktual proyek wajib diisi.");
      return;
    }
    if (checklist.hasOpenItems && (!forceCloseConfirmed || closingNotes.trim().length < 5)) {
      toast.error(
        "Terdapat item checklist yang belum selesai. Centang konfirmasi dan isi catatan penutupan minimal 5 karakter."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await closeProject(project.id, {
        actualEndDate,
        closingNotes: closingNotes.trim() || undefined,
        forceClose: checklist.hasOpenItems ? forceCloseConfirmed : false,
      });
      if (ok) {
        onOpenChange(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <ClipboardCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Checklist Penutupan Proyek (Project Closing)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Verifikasi kelengkapan BAST Barang, penutupan SPK/PHO-FHO, dan tanggal penyelesaian aktual untuk proyek {project.code}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <DialogBody className="space-y-3 text-xs">
            <div className="space-y-2">
              <div className="p-2.5 rounded-md border border-line bg-sidebar flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {checklist.incompleteWorkItems.length === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-semibold text-ink-primary">Progres Item Pekerjaan WBS</p>
                    <p className="text-[11px] text-ink-secondary">
                      {checklist.incompleteWorkItems.length === 0
                        ? "Seluruh item WBS telah mencapai 100%."
                        : `${checklist.incompleteWorkItems.length} item WBS masih di bawah 100%.`}
                    </p>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-ink-primary">
                  {project.progress}%
                </span>
              </div>

              <div className="p-2.5 rounded-md border border-line bg-sidebar flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {checklist.openPosWithoutBast.length === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-semibold text-ink-primary">BAST Serah Terima Barang (PO)</p>
                    <p className="text-[11px] text-ink-secondary">
                      {checklist.projectPos.length === 0
                        ? "Tidak ada PO barang pada proyek ini."
                        : checklist.openPosWithoutBast.length === 0
                        ? `Seluruh ${checklist.projectPos.length} PO telah memiliki BAST COMPLETED.`
                        : `${checklist.openPosWithoutBast.length} PO belum memiliki BAST COMPLETED.`}
                    </p>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-ink-secondary">
                  {checklist.projectPos.length - checklist.openPosWithoutBast.length}/{checklist.projectPos.length}
                </span>
              </div>

              <div className="p-2.5 rounded-md border border-line bg-sidebar flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {checklist.openSpks.length === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-semibold text-ink-primary">Penutupan SPK &amp; BAST Jasa (PHO/FHO)</p>
                    <p className="text-[11px] text-ink-secondary">
                      {checklist.projectSpks.length === 0
                        ? "Tidak ada kontrak SPK jasa pada proyek ini."
                        : checklist.openSpks.length === 0
                        ? `Seluruh ${checklist.projectSpks.length} SPK berstatus CLOSED.`
                        : `${checklist.openSpks.length} SPK belum berstatus CLOSED (${checklist.spkWithoutHandover.length} belum ada PHO/FHO selesai).`}
                    </p>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-ink-secondary">
                  {checklist.projectSpks.length - checklist.openSpks.length}/{checklist.projectSpks.length}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="closing-actual-end" className="font-semibold text-ink-primary block">
                Tanggal Selesai Aktual <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="closing-actual-end"
                type="date"
                value={actualEndDate}
                onChange={(e) => setActualEndDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            {checklist.hasOpenItems && (
              <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3 space-y-2">
                <p className="text-[11px] font-semibold text-status-warning-text">
                  Beberapa prasyarat penutupan belum lengkap. Untuk melanjutkan penutupan resmi, konfirmasi alasan penutupan untuk Audit Log.
                </p>
                <label className="flex items-center gap-2 text-[11px] font-medium text-ink-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceCloseConfirmed}
                    onChange={(e) => setForceCloseConfirmed(e.target.checked)}
                    className="rounded border-line"
                  />
                  <span>Saya mengonfirmasi penutupan proyek meski terdapat item terbuka</span>
                </label>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="closing-notes" className="font-semibold text-ink-primary block">
                Catatan Penutupan Proyek {checklist.hasOpenItems && <span className="text-status-danger-text">*</span>}
              </label>
              <Textarea
                id="closing-notes"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                rows={2}
                placeholder="Ringkasan penyelesaian akhir, BAST, atau catatan alasan penutupan..."
                className="text-xs resize-none"
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? "Menutup Proyek..." : "Tutup Proyek (Completed)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function pOrSPKValid(s: SPKContract, projectId: string): boolean {
  return s.projectId === projectId && !s.deletedAt;
}
