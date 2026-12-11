export const GR_VOLUME_EPSILON = 1e-6;

export type PrWorkflowStatus = "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED";
export type PoWorkflowStatus = "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED";
export type UspkWorkflowStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type SpkWorkflowStatus = "DRAFT" | "ACTIVE" | "CLOSED" | "CANCELLED";
export type HandoverWorkflowStatus = "PENDING" | "COMPLETED";
export type ServiceHandoverWorkflowType = "PHO" | "FHO";

export type StateGuardResult = { allowed: true } | { allowed: false; message: string };

/**
 * Membulatkan volume barang ke 4 angka desimal untuk mencegah drift IEEE-754
 * (contoh: 0.3 - 0.1 = 0.19999999999999998) pada pencatatan Goods Receipt.
 */
export function roundVolume4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Memeriksa apakah volume yang diterima masih dalam batas sisa pesanan
 * dengan toleransi epsilon floating-point 1e-6.
 */
export function isVolumeWithinRemaining(
  receivedVolume: number,
  remainingVolume: number
): boolean {
  return receivedVolume <= remainingVolume + GR_VOLUME_EPSILON;
}

/**
 * Menghitung sisa volume pesanan secara aman ke 4 desimal dan menolkan residu <= 1e-6.
 */
export function computeRemainingVolume(
  orderedVolume: number,
  receivedVolume: number
): number {
  const rawDiff = roundVolume4(orderedVolume - receivedVolume);
  return rawDiff <= GR_VOLUME_EPSILON ? 0 : rawDiff;
}

/**
 * Validator status awal Purchase Requisition (PR) saat dibuat.
 */
export function validatePrCreateStatus(status: PrWorkflowStatus): StateGuardResult {
  if (status === "CLOSED" || status === "CANCELLED") {
    return {
      allowed: false,
      message:
        "PR baru hanya dapat dibuat dengan status Draft atau Released. Status Closed dan Cancelled ditetapkan setelah proses pengadaan berjalan.",
    };
  }
  return { allowed: true };
}

/**
 * Validator transisi status Purchase Requisition (PR).
 */
export function validatePrStatusTransition(params: {
  prNumber: string;
  currentStatus: PrWorkflowStatus;
  nextStatus: PrWorkflowStatus;
  activeNonCancelledPoCount: number;
  unclosedActivePoCount: number;
}): StateGuardResult {
  const {
    prNumber,
    currentStatus,
    nextStatus,
    activeNonCancelledPoCount,
    unclosedActivePoCount,
  } = params;

  if (nextStatus === currentStatus) {
    return { allowed: true };
  }

  if ((nextStatus === "DRAFT" || nextStatus === "CANCELLED") && activeNonCancelledPoCount > 0) {
    return {
      allowed: false,
      message: `Status PR ${prNumber} tidak dapat diturunkan ke ${nextStatus} karena masih memiliki ${activeNonCancelledPoCount} PO aktif. Batalkan atau arsipkan PO terkait terlebih dahulu.`,
    };
  }

  if (nextStatus === "CLOSED") {
    if (activeNonCancelledPoCount === 0) {
      return {
        allowed: false,
        message: `Status PR ${prNumber} belum bisa diubah menjadi Closed karena belum memiliki Purchase Order (PO) aktif. Buat PO dan selesaikan penerimaan barang terlebih dahulu.`,
      };
    }
    if (unclosedActivePoCount > 0) {
      return {
        allowed: false,
        message: `Status PR ${prNumber} belum bisa diubah menjadi Closed karena masih ada ${unclosedActivePoCount} PO terkait yang belum selesai. Selesaikan penerimaan barang (GR) dan BAST Barang terlebih dahulu.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Validator status awal Purchase Order (PO) saat diterbitkan.
 */
export function validatePoCreateStatus(status: PoWorkflowStatus): StateGuardResult {
  if (status === "CLOSED" || status === "CANCELLED") {
    return {
      allowed: false,
      message:
        "PO baru hanya dapat dibuat dengan status Draft atau Released. Status Closed hanya ditetapkan setelah penerimaan barang (GR) dan BAST Barang selesai.",
    };
  }
  return { allowed: true };
}

/**
 * Validator transisi status Purchase Order (PO).
 */
export function validatePoStatusTransition(params: {
  poNumber: string;
  currentStatus: PoWorkflowStatus;
  nextStatus: PoWorkflowStatus;
  grCount: number;
  hasCompletedHandover: boolean;
}): StateGuardResult {
  const { poNumber, currentStatus, nextStatus, grCount, hasCompletedHandover } = params;

  if (nextStatus === currentStatus) {
    return { allowed: true };
  }

  if (
    (nextStatus === "DRAFT" || nextStatus === "CANCELLED") &&
    (grCount > 0 || hasCompletedHandover)
  ) {
    return {
      allowed: false,
      message: `Status PO ${poNumber} tidak dapat diturunkan ke ${nextStatus} karena sudah memiliki catatan penerimaan barang (GR) atau BAST Barang selesai.`,
    };
  }

  if (currentStatus === "CLOSED" && hasCompletedHandover) {
    return {
      allowed: false,
      message: `Status PO ${poNumber} yang sudah Closed dengan BAST Barang selesai tidak dapat diubah kembali ke ${nextStatus}.`,
    };
  }

  if (nextStatus === "CLOSED") {
    if (grCount === 0) {
      return {
        allowed: false,
        message: `Status PO ${poNumber} belum bisa diubah menjadi Closed karena belum memiliki catatan penerimaan barang (GR). Catat GR dan BAST Barang terlebih dahulu.`,
      };
    }
    if (!hasCompletedHandover) {
      return {
        allowed: false,
        message: `Status PO ${poNumber} belum bisa diubah menjadi Closed sebelum BAST Barang berstatus Selesai. Selesaikan BAST Barang terlebih dahulu.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Validator status awal Usulan SPK (USPK) saat dibuat.
 */
export function validateUspkCreateStatus(status: UspkWorkflowStatus): StateGuardResult {
  if (status === "APPROVED" || status === "REJECTED") {
    return {
      allowed: false,
      message:
        "Status Disetujui atau Ditolak pada USPK hanya ditetapkan melalui hasil Evaluasi teknis.",
    };
  }
  return { allowed: true };
}

/**
 * Validator transisi status Usulan SPK (USPK).
 */
export function validateUspkStatusTransition(params: {
  uspkNumber: string;
  currentStatus: UspkWorkflowStatus;
  nextStatus: UspkWorkflowStatus;
  allowDecisionStatuses: boolean;
  activeSpkNumber?: string | null;
  hasRecommendedLatestEval?: boolean;
}): StateGuardResult {
  const {
    uspkNumber,
    currentStatus,
    nextStatus,
    allowDecisionStatuses,
    activeSpkNumber,
    hasRecommendedLatestEval,
  } = params;

  if (!allowDecisionStatuses && (nextStatus === "APPROVED" || nextStatus === "REJECTED")) {
    return {
      allowed: false,
      message:
        "Status Disetujui atau Ditolak pada USPK hanya ditetapkan melalui hasil Evaluasi teknis.",
    };
  }

  if (nextStatus === currentStatus) {
    return { allowed: true };
  }

  if (activeSpkNumber) {
    return {
      allowed: false,
      message: `Status USPK ${uspkNumber} tidak bisa diubah karena sudah menjadi dasar SPK aktif (${activeSpkNumber}). Arsipkan SPK tersebut terlebih dahulu bila status USPK memang perlu diubah.`,
    };
  }

  if (allowDecisionStatuses && nextStatus === "APPROVED" && !hasRecommendedLatestEval) {
    return {
      allowed: false,
      message:
        "USPK belum bisa disetujui sebelum memiliki Evaluasi teknis terbaru berstatus Direkomendasikan.",
    };
  }

  return { allowed: true };
}

/**
 * Validator status awal SPK saat diterbitkan.
 */
export function validateSpkCreateStatus(status: string): StateGuardResult {
  const normalized = status.toUpperCase();
  if (normalized === "CLOSED" || normalized === "CANCELLED") {
    return {
      allowed: false,
      message:
        "SPK baru hanya dapat diterbitkan dengan status Draft atau Aktif. Status Selesai ditetapkan setelah pekerjaan selesai atau FHO diselesaikan.",
    };
  }
  return { allowed: true };
}

/**
 * Validator transisi status kontrak SPK.
 */
export function validateSpkStatusTransition(params: {
  spkNumber: string;
  currentStatus: string;
  nextStatus: string;
  progressLogCount: number;
  serviceHandoverCount: number;
  hasCompletedFho: boolean;
}): StateGuardResult {
  const {
    spkNumber,
    currentStatus,
    nextStatus,
    progressLogCount,
    serviceHandoverCount,
    hasCompletedFho,
  } = params;

  const curr = currentStatus.toUpperCase();
  const next = nextStatus.toUpperCase();

  if (next === curr) {
    return { allowed: true };
  }

  if (next === "DRAFT" || next === "CANCELLED") {
    if (curr === "CLOSED") {
      return {
        allowed: false,
        message: `Status SPK ${spkNumber} yang sudah Selesai tidak dapat diturunkan kembali ke ${next}.`,
      };
    }
    if (progressLogCount > 0 || serviceHandoverCount > 0) {
      return {
        allowed: false,
        message: `Status SPK ${spkNumber} tidak dapat diturunkan ke ${next} karena sudah memiliki ${progressLogCount} log progres dan ${serviceHandoverCount} BAST Jasa (PHO atau FHO).`,
      };
    }
  }

  if (curr === "CLOSED" && hasCompletedFho) {
    return {
      allowed: false,
      message: `Status SPK ${spkNumber} tidak dapat dibuka kembali karena FHO sudah berstatus Selesai.`,
    };
  }

  if (next === "CLOSED" && curr === "DRAFT") {
    return {
      allowed: false,
      message: `SPK ${spkNumber} masih berstatus Draft. Aktifkan SPK terlebih dahulu sebelum menutupnya menjadi Selesai.`,
    };
  }

  return { allowed: true };
}

/**
 * Validator mutasi BAST Jasa (PHO/FHO):
 * - Melarang downgrade COMPLETED -> PENDING
 * - Melarang mengubah FHO yang sudah COMPLETED kembali ke PHO
 * - Mewajibkan PHO berstatus COMPLETED sebelum FHO dapat diselesaikan
 */
export function validateServiceHandoverMutation(params: {
  currentStatus?: HandoverWorkflowStatus;
  currentType?: ServiceHandoverWorkflowType;
  nextStatus: HandoverWorkflowStatus;
  nextType: ServiceHandoverWorkflowType;
  hasCompletedPho: boolean;
}): StateGuardResult {
  const { currentStatus, currentType, nextStatus, nextType, hasCompletedPho } = params;

  if (currentStatus === "COMPLETED" && nextStatus === "PENDING") {
    return {
      allowed: false,
      message: "Status BAST Jasa yang sudah Selesai tidak dapat diturunkan kembali ke Pending.",
    };
  }

  if (currentStatus === "COMPLETED" && currentType === "FHO" && nextType === "PHO") {
    return {
      allowed: false,
      message:
        "Dokumen FHO yang sudah berstatus Selesai tidak dapat diubah kembali menjadi PHO.",
    };
  }

  if (nextType === "FHO" && nextStatus === "COMPLETED" && !hasCompletedPho) {
    return {
      allowed: false,
      message:
        "FHO belum bisa diselesaikan sebelum PHO pada SPK ini tercatat dengan status Selesai. Selesaikan dokumen PHO terlebih dahulu.",
    };
  }

  return { allowed: true };
}
