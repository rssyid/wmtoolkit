import { db } from "@/server/db";

export type PrismaTx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export function toProjectStatusEnum(
  status?: string
): "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED" {
  switch (status) {
    case "In Progress":
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "On Hold":
    case "ON_HOLD":
      return "ON_HOLD";
    case "Completed":
    case "COMPLETED":
      return "COMPLETED";
    case "Cancelled":
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "PLANNED";
  }
}

export function toAfceStatusEnum(status?: string): "DRAFT" | "PENDING_APPROVAL" {
  switch (status) {
    case "Draft":
    case "DRAFT":
      return "DRAFT";
    default:
      return "PENDING_APPROVAL";
  }
}

export function toNullableDate(val?: string | null): Date | null {
  if (!val || !val.trim()) return null;
  const parsedDate = new Date(val);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export async function cascadeDeleteSingleProject(tx: PrismaTx, projectId: string) {
  await tx.progressLog.deleteMany({ where: { projectId } });

  const projectPos = await tx.purchaseOrder.findMany({
    where: { projectId },
    select: { id: true },
  });
  const poIds = projectPos.map((p: { id: string }) => p.id);
  if (poIds.length > 0) {
    await tx.goodsHandover.deleteMany({ where: { poId: { in: poIds } } });
    await tx.goodsReceipt.deleteMany({ where: { poId: { in: poIds } } });
    await tx.poItem.deleteMany({ where: { poId: { in: poIds } } });
  }
  await tx.purchaseOrder.deleteMany({ where: { projectId } });

  const projectPrs = await tx.purchaseRequisition.findMany({
    where: { projectId },
    select: { id: true },
  });
  const prIds = projectPrs.map((p: { id: string }) => p.id);
  if (prIds.length > 0) {
    await tx.vendorEvaluation.deleteMany({ where: { prId: { in: prIds } } });
  }
  await tx.purchaseRequisition.deleteMany({ where: { projectId } });

  const projectUspks = await tx.uspk.findMany({
    where: { projectId },
    select: { id: true },
  });
  const uspkIds = projectUspks.map((u: { id: string }) => u.id);
  if (uspkIds.length > 0) {
    await tx.spk.deleteMany({ where: { uspkId: { in: uspkIds } } });
    await tx.technicalEvaluation.deleteMany({ where: { uspkId: { in: uspkIds } } });
  }
  await tx.spk.deleteMany({ where: { projectId } });
  await tx.uspk.deleteMany({ where: { projectId } });

  const projectAfces = await tx.afce.findMany({
    where: { projectId },
    select: { id: true },
  });
  const afceIds = projectAfces.map((a: { id: string }) => a.id);
  if (afceIds.length > 0) {
    await tx.afceApprovalRecord.deleteMany({ where: { afceId: { in: afceIds } } });
    await tx.afceApprovalLevel.deleteMany({ where: { afceId: { in: afceIds } } });
  }
  await tx.afce.deleteMany({ where: { projectId } });

  await tx.scheduleRevision.deleteMany({ where: { projectId } });
  await tx.boqItem.deleteMany({ where: { projectId } });
  await tx.workItem.deleteMany({ where: { projectId } });
  await tx.projectAttachment.deleteMany({ where: { projectId } });
  await tx.projectComment.deleteMany({ where: { projectId } });
  await tx.project.delete({ where: { id: projectId } });
}
