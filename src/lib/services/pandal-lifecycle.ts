import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/services/audit";
import { generateQrIdentity, revokeQrIdentity } from "@/lib/services/qr";
import { recomputePandalRisk } from "@/lib/services/risk";
import { notify } from "@/lib/services/notifications";
import { AUDIT_ACTIONS, PANDAL_STATUS, QR_STATUS } from "@/lib/constants/domain";
import { HttpError } from "@/lib/api";

/**
 * Pandal lifecycle transitions.
 *
 * Each transition is the single place where a status change, its QR
 * consequence, its audit entry and the risk recomputation happen together —
 * so the Pandal 360 view, the public QR page and the command centre can never
 * disagree about what state a pandal is in.
 */

async function loadPandal(pandalId: string) {
  const pandal = await prisma.pandal.findUnique({
    where: { id: pandalId },
    include: { organisation: true },
  });
  if (!pandal) throw new HttpError("Pandal not found", 404);
  return pandal;
}

/** APPROVED → ACTIVE. Issues the QR identity if one does not exist yet. */
export async function activatePandal(pandalId: string, actor: SessionUser) {
  const pandal = await loadPandal(pandalId);

  if (!["APPROVED", "SUSPENDED"].includes(pandal.status)) {
    throw new HttpError(
      `Cannot activate a pandal in status ${pandal.status}`,
      409,
    );
  }

  const pendingApprovals = await prisma.departmentApproval.count({
    where: { pandalId, status: { not: "APPROVED" } },
  });
  if (pendingApprovals > 0) {
    throw new HttpError(
      `${pendingApprovals} department approval(s) still outstanding`,
      409,
    );
  }

  const now = new Date();
  await prisma.pandal.update({
    where: { id: pandalId },
    data: {
      status: PANDAL_STATUS.ACTIVE,
      activatedAt: pandal.activatedAt ?? now,
      suspendedAt: null,
    },
  });

  const existingQr = await prisma.qRIdentity.findUnique({ where: { pandalId } });
  if (!existingQr) {
    await generateQrIdentity(pandalId);
    await recordAudit({
      action: AUDIT_ACTIONS.QR_GENERATED,
      entityType: "Pandal",
      entityId: pandalId,
      pandalId,
      summary: "Dynamic QR identity generated on activation",
      actor,
    });
  } else if (existingQr.status !== QR_STATUS.ACTIVE) {
    await prisma.qRIdentity.update({
      where: { pandalId },
      data: { status: QR_STATUS.ACTIVE, revokedAt: null },
    });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_ACTIVATED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: `Permission activated for ${pandal.name} (${pandal.pandalCode})`,
    actor,
  });

  await notify({
    title: "Permission activated",
    body: `${pandal.name} is now active. The QR identity is live.`,
    userId: pandal.organisation.ownerUserId,
    type: "INFO",
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
  });

  return recomputePandalRisk(pandalId, "PERMISSION_ACTIVATED", actor.id);
}

/** ACTIVE → SUSPENDED. Revokes the QR so the citizen page shows REVOKED. */
export async function suspendPandal(
  pandalId: string,
  actor: SessionUser,
  reason?: string,
) {
  const pandal = await loadPandal(pandalId);

  if (!["ACTIVE", "APPROVED"].includes(pandal.status)) {
    throw new HttpError(
      `Cannot suspend a pandal in status ${pandal.status}`,
      409,
    );
  }

  await prisma.pandal.update({
    where: { id: pandalId },
    data: { status: PANDAL_STATUS.SUSPENDED, suspendedAt: new Date() },
  });

  const qr = await prisma.qRIdentity.findUnique({ where: { pandalId } });
  if (qr) await revokeQrIdentity(pandalId);

  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_SUSPENDED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: reason
      ? `Permission suspended — ${reason}`
      : "Permission suspended; QR revoked",
    actor,
  });

  await notify({
    title: "Permission suspended",
    body: `${pandal.name}: permission suspended and QR revoked.`,
    userId: pandal.organisation.ownerUserId,
    type: "CRITICAL",
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
  });

  return recomputePandalRisk(pandalId, "PERMISSION_SUSPENDED", actor.id);
}

/** SUSPENDED → ACTIVE. */
export async function reinstatePandal(pandalId: string, actor: SessionUser) {
  const pandal = await loadPandal(pandalId);
  if (pandal.status !== PANDAL_STATUS.SUSPENDED) {
    throw new HttpError("Only a suspended pandal can be reinstated", 409);
  }

  await prisma.pandal.update({
    where: { id: pandalId },
    data: { status: PANDAL_STATUS.ACTIVE, suspendedAt: null },
  });

  await generateQrIdentity(pandalId);

  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_ACTIVATED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: "Permission reinstated; a new QR identity was issued",
    actor,
  });

  return recomputePandalRisk(pandalId, "PERMISSION_REINSTATED", actor.id);
}

/** End-of-season closure. */
export async function archivePandal(pandalId: string, actor: SessionUser) {
  const pandal = await loadPandal(pandalId);

  const openComplaints = await prisma.complaint.count({
    where: {
      pandalId,
      status: { in: ["NEW", "ACKNOWLEDGED", "ASSIGNED", "IN_PROGRESS", "ESCALATED"] },
    },
  });
  if (openComplaints > 0) {
    throw new HttpError(
      `${openComplaints} complaint(s) are still open. Close them before archiving.`,
      409,
    );
  }

  await prisma.pandal.update({
    where: { id: pandalId },
    data: { status: PANDAL_STATUS.ARCHIVED, archivedAt: new Date() },
  });

  const qr = await prisma.qRIdentity.findUnique({ where: { pandalId } });
  if (qr) {
    await prisma.qRIdentity.update({
      where: { pandalId },
      data: { status: QR_STATUS.EXPIRED },
    });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.PANDAL_ARCHIVED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: `${pandal.name} archived for ${pandal.year}`,
    actor,
  });

  return { archived: true };
}

/** Reissues the QR, invalidating every printed copy of the previous version. */
export async function reissueQr(pandalId: string, actor: SessionUser) {
  const pandal = await loadPandal(pandalId);
  const qr = await generateQrIdentity(pandalId);

  await recordAudit({
    action: AUDIT_ACTIONS.QR_GENERATED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: `QR identity reissued (version ${qr.version}); previous printed codes are no longer valid`,
    actor,
    meta: { version: qr.version, pandalCode: pandal.pandalCode },
  });

  return qr;
}

/**
 * Marks permissions whose validity has lapsed. Intended to run on a schedule;
 * for the MVP it is triggered from the command centre and the public QR page.
 */
export async function expireLapsedPermissions() {
  const now = new Date();
  const lapsed = await prisma.pandal.findMany({
    where: {
      status: { in: ["ACTIVE", "APPROVED"] },
      permissionValidTo: { lt: now },
    },
    select: { id: true, name: true, pandalCode: true },
  });

  for (const pandal of lapsed) {
    await prisma.pandal.update({
      where: { id: pandal.id },
      data: { status: PANDAL_STATUS.EXPIRED },
    });
    await recordAudit({
      action: AUDIT_ACTIONS.PERMISSION_EXPIRED,
      entityType: "Pandal",
      entityId: pandal.id,
      pandalId: pandal.id,
      summary: `Permission validity ended for ${pandal.pandalCode}`,
      actorName: "SYSTEM",
    });
  }

  return lapsed.length;
}
