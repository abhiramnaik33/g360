import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { generateQrIdentity } from "@/lib/services/qr";
import { recomputePandalRisk } from "@/lib/services/risk";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  PANDAL_STATUS,
} from "@/lib/constants/domain";

/**
 * THE POLICE DECISION ON A HOST REQUEST.
 *
 * The five-department workflow still exists and is still the detailed path.
 * This is the single-action path the police portal leads with: an officer
 * approves or denies the request as a whole.
 *
 * Approving records any still-pending department clearance **on the deciding
 * officer's authority** — that is written explicitly into each clearance and
 * into the audit trail, so the record never implies a department signed
 * something it did not. A department that has already recorded its own
 * decision is left untouched.
 */

export async function approveHostRequest(
  applicationId: string,
  user: SessionUser,
  remarks?: string,
) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      organisation: true,
      pandal: true,
      approvals: { include: { department: true } },
    },
  });
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status === APPLICATION_STATUS.APPROVED) {
    throw new HttpError("This request has already been approved", 409);
  }
  if (application.status === APPLICATION_STATUS.REJECTED) {
    throw new HttpError("This request was denied and cannot be approved", 409);
  }
  if (!application.pandal) {
    throw new HttpError("This application has no pandal attached", 409);
  }

  const rejected = application.approvals.filter(
    (a) => a.status === APPROVAL_STATUS.REJECTED,
  );
  if (rejected.length) {
    throw new HttpError(
      `${rejected.map((a) => a.department.code).join(", ")} has objected. Resolve that objection before approving.`,
      409,
    );
  }

  const now = new Date();
  const pending = application.approvals.filter(
    (a) => a.status !== APPROVAL_STATUS.APPROVED,
  );

  for (const approval of pending) {
    await prisma.departmentApproval.update({
      where: { id: approval.id },
      data: {
        status: APPROVAL_STATUS.APPROVED,
        officerUserId: user.id,
        decidedAt: now,
        remarks: `Cleared by ${user.name} (${user.rank ?? user.role}) on police authority during consolidated review.`,
      },
    });
  }

  const festivalStart = application.pandal.festivalStartDate ?? now;
  const festivalEnd =
    application.pandal.festivalEndDate ?? new Date(now.getTime() + 11 * 86_400_000);

  await prisma.application.update({
    where: { id: applicationId },
    data: {
      status: APPLICATION_STATUS.APPROVED,
      decidedAt: now,
      decisionRemarks:
        remarks?.trim() ||
        "Host request approved. Permission granted subject to the standard conditions.",
    },
  });

  await prisma.pandal.update({
    where: { id: application.pandalId! },
    data: {
      status: PANDAL_STATUS.ACTIVE,
      permissionValidFrom: festivalStart,
      permissionValidTo: festivalEnd,
      activatedAt: now,
    },
  });

  // The ID already exists; this issues the QR the host prints and displays.
  const qr = await generateQrIdentity(application.pandalId!);

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_APPROVED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
    summary:
      pending.length > 0
        ? `${application.applicationCode} approved by ${user.name}; ${pending.length} department clearance(s) recorded on police authority`
        : `${application.applicationCode} approved by ${user.name}`,
    actor: user,
    meta: { clearedOnPoliceAuthority: pending.map((p) => p.department.code) },
  });
  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_ACTIVATED,
    entityType: "Pandal",
    entityId: application.pandalId!,
    pandalId: application.pandalId,
    summary: `Permission active for ${application.pandal.pandalCode}`,
    actor: user,
  });
  await recordAudit({
    action: AUDIT_ACTIONS.QR_GENERATED,
    entityType: "Pandal",
    entityId: application.pandalId!,
    pandalId: application.pandalId,
    summary: `QR identity issued for ${application.pandal.pandalCode}`,
    actor: user,
  });

  await notify({
    title: `Approved — ${application.applicationCode}`,
    body: `${application.pandal.name} is approved. Your Pandal ID ${application.pandal.pandalCode} and QR code are ready to print.`,
    type: "INFO",
    userId: application.organisation.ownerUserId,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
  });

  await recomputePandalRisk(application.pandalId!, "HOST_REQUEST_APPROVED", user.id);

  return {
    pandalCode: application.pandal.pandalCode,
    pandalId: application.pandalId,
    qrPath: qr.publicPath,
    clearedOnPoliceAuthority: pending.map((p) => p.department.code),
  };
}

export async function denyHostRequest(
  applicationId: string,
  user: SessionUser,
  reason: string,
) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { organisation: true, pandal: true },
  });
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status === APPLICATION_STATUS.APPROVED) {
    throw new HttpError("This request has already been approved", 409);
  }
  if (!reason?.trim()) {
    throw new HttpError("A reason is required to deny a request", 422);
  }

  const now = new Date();

  await prisma.application.update({
    where: { id: applicationId },
    data: {
      status: APPLICATION_STATUS.REJECTED,
      decidedAt: now,
      decisionRemarks: reason.trim(),
    },
  });

  if (application.pandalId) {
    await prisma.pandal.update({
      where: { id: application.pandalId },
      data: { status: PANDAL_STATUS.REJECTED },
    });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_REJECTED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
    summary: `${application.applicationCode} denied by ${user.name} — ${reason.trim()}`,
    actor: user,
  });

  await notify({
    title: `Request denied — ${application.applicationCode}`,
    body: reason.trim(),
    type: "CRITICAL",
    userId: application.organisation.ownerUserId,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
  });

  return { denied: true };
}
