import { Application, DepartmentApproval, Organisation, Pandal } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { generateQrIdentity } from "./qr.js";
import { recomputePandalRisk } from "./risk.js";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  PANDAL_STATUS,
} from "../lib/constants.js";

/**
 * THE POLICE DECISION ON A HOST REQUEST.
 *
 * The five-department workflow still exists and is still the detailed path.
 * This is the single-action path the police portal leads with.
 *
 * Approving records any still-pending department clearance **on the deciding
 * officer's authority** — written explicitly into each clearance and into the
 * audit trail, so the record never implies a department signed something it did
 * not. A department that already decided for itself is left untouched.
 */
export async function approveHostRequest(
  applicationId: string,
  user: SessionUser,
  remarks?: string,
) {
  const application = await Application.findById(applicationId);
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status === APPLICATION_STATUS.APPROVED) {
    throw new HttpError("This request has already been approved", 409);
  }
  if (application.status === APPLICATION_STATUS.REJECTED) {
    throw new HttpError("This request was denied and cannot be approved", 409);
  }
  if (!application.pandal) throw new HttpError("This application has no pandal attached", 409);

  const approvals = await DepartmentApproval.find({ application: applicationId }).populate(
    "department",
    "code",
  );

  const rejected = approvals.filter((a) => a.status === APPROVAL_STATUS.REJECTED);
  if (rejected.length) {
    const codes = rejected.map((a) => (a.department as unknown as { code: string }).code);
    throw new HttpError(
      `${codes.join(", ")} has objected. Resolve that objection before approving.`,
      409,
    );
  }

  const pandal = await Pandal.findById(application.pandal);
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const now = new Date();
  const pending = approvals.filter((a) => a.status !== APPROVAL_STATUS.APPROVED);

  for (const approval of pending) {
    approval.set({
      status: APPROVAL_STATUS.APPROVED,
      officer: user.id,
      decidedAt: now,
      remarks: `Cleared by ${user.name} (${user.rank ?? user.role}) on police authority during consolidated review.`,
    });
    await approval.save();
  }

  const festivalStart = pandal.festivalStartDate ?? now;
  const festivalEnd = pandal.festivalEndDate ?? new Date(now.getTime() + 11 * 86_400_000);

  application.set({
    status: APPLICATION_STATUS.APPROVED,
    decidedAt: now,
    decisionRemarks:
      remarks?.trim() ||
      "Host request approved. Permission granted subject to the standard conditions.",
  });
  await application.save();

  pandal.set({
    status: PANDAL_STATUS.ACTIVE,
    permissionValidFrom: festivalStart,
    permissionValidTo: festivalEnd,
    activatedAt: now,
  });
  await pandal.save();

  // The ID already exists; this issues the QR the host prints and displays.
  const qr = await generateQrIdentity(String(pandal._id));

  const clearedCodes = pending.map((p) => (p.department as unknown as { code: string }).code);

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_APPROVED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: String(pandal._id),
    summary: clearedCodes.length
      ? `${application.applicationCode} approved by ${user.name}; ${clearedCodes.length} department clearance(s) recorded on police authority`
      : `${application.applicationCode} approved by ${user.name}`,
    actor: user,
    meta: { clearedOnPoliceAuthority: clearedCodes },
  });
  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_ACTIVATED,
    entityType: "Pandal",
    entityId: String(pandal._id),
    pandalId: String(pandal._id),
    summary: `Permission active for ${pandal.pandalCode}`,
    actor: user,
  });
  await recordAudit({
    action: AUDIT_ACTIONS.QR_GENERATED,
    entityType: "Pandal",
    entityId: String(pandal._id),
    pandalId: String(pandal._id),
    summary: `QR identity issued for ${pandal.pandalCode}`,
    actor: user,
  });

  const org = await Organisation.findById(application.organisation).select("owner").lean();
  if (org?.owner) {
    await notify({
      title: `Approved — ${application.applicationCode}`,
      body: `${pandal.name} is approved. Your Pandal ID ${pandal.pandalCode} and QR code are ready to print.`,
      userId: String(org.owner),
      entityType: "Application",
      entityId: applicationId,
      pandalId: String(pandal._id),
    });
  }

  await recomputePandalRisk(String(pandal._id), "HOST_REQUEST_APPROVED", user.id);

  return {
    pandalCode: pandal.pandalCode,
    pandalId: String(pandal._id),
    qrPath: qr.publicPath,
    clearedOnPoliceAuthority: clearedCodes,
  };
}

export async function denyHostRequest(applicationId: string, user: SessionUser, reason: string) {
  const application = await Application.findById(applicationId);
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status === APPLICATION_STATUS.APPROVED) {
    throw new HttpError("This request has already been approved", 409);
  }
  if (!reason?.trim()) throw new HttpError("A reason is required to deny a request", 422);

  const now = new Date();
  application.set({
    status: APPLICATION_STATUS.REJECTED,
    decidedAt: now,
    decisionRemarks: reason.trim(),
  });
  await application.save();

  if (application.pandal) {
    await Pandal.findByIdAndUpdate(application.pandal, { status: PANDAL_STATUS.REJECTED });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_REJECTED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandal ? String(application.pandal) : null,
    summary: `${application.applicationCode} denied by ${user.name} — ${reason.trim()}`,
    actor: user,
  });

  const org = await Organisation.findById(application.organisation).select("owner").lean();
  if (org?.owner) {
    await notify({
      title: `Request denied — ${application.applicationCode}`,
      body: reason.trim(),
      type: "CRITICAL",
      userId: String(org.owner),
      entityType: "Application",
      entityId: applicationId,
      pandalId: application.pandal ? String(application.pandal) : null,
    });
  }

  return { denied: true };
}

/** One department recording its own decision — the detailed path. */
export async function decideDepartmentApproval(
  approvalId: string,
  decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED",
  input: { remarks: string; conditions?: string | null },
  user: SessionUser,
) {
  const approval = await DepartmentApproval.findById(approvalId).populate("department", "code name");
  if (!approval) throw new HttpError("Approval not found", 404);
  if (approval.status !== APPROVAL_STATUS.PENDING) {
    throw new HttpError("This department has already recorded a decision", 409);
  }

  const departmentCode = (approval.department as unknown as { code: string }).code;

  // A department officer may only decide for their own department.
  if (user.role === "DEPARTMENT_OFFICER" && user.departmentCode !== departmentCode) {
    throw new HttpError(`You can only decide ${user.departmentCode} approvals`, 403);
  }
  if (user.role === "TRAFFIC_OFFICER" && departmentCode !== "TRAFFIC") {
    throw new HttpError("You can only decide TRAFFIC approvals", 403);
  }

  approval.set({
    status: decision,
    officer: user.id,
    remarks: input.remarks,
    conditions: decision === "APPROVED" ? (input.conditions ?? undefined) : undefined,
    decidedAt: new Date(),
  });
  await approval.save();

  await recordAudit({
    action:
      decision === "APPROVED"
        ? AUDIT_ACTIONS.DEPARTMENT_APPROVED
        : decision === "REJECTED"
          ? AUDIT_ACTIONS.DEPARTMENT_REJECTED
          : AUDIT_ACTIONS.DEPARTMENT_CHANGES_REQUESTED,
    entityType: "DepartmentApproval",
    entityId: approvalId,
    pandalId: approval.pandal ? String(approval.pandal) : null,
    departmentCode,
    summary: `${departmentCode} ${decision.toLowerCase().replace("_", " ")} — ${input.remarks}`,
    actor: user,
  });

  if (decision === "REJECTED") {
    return denyHostRequest(
      String(approval.application),
      user,
      `${departmentCode}: ${input.remarks}`,
    ).then(() => ({ outcome: "REJECTED" as const }));
  }

  if (decision === "CHANGES_REQUESTED") {
    await Application.findByIdAndUpdate(approval.application, {
      status: APPLICATION_STATUS.CHANGES_REQUESTED,
    });
    return { outcome: "CHANGES_REQUESTED" as const };
  }

  const outstanding = await DepartmentApproval.countDocuments({
    application: approval.application,
    status: { $ne: APPROVAL_STATUS.APPROVED },
  });

  if (outstanding > 0) {
    return { outcome: "APPROVED" as const, remainingDepartments: outstanding };
  }

  // Every department cleared — approve and issue the pandal identity.
  await approveHostRequest(String(approval.application), user);
  return { outcome: "FULLY_APPROVED" as const };
}
