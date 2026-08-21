import { Complaint, DepartmentApproval, Organisation, Pandal, QRIdentity } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { generateQrIdentity, revokeQrIdentity } from "./qr.js";
import { recomputePandalRisk } from "./risk.js";
import {
  AUDIT_ACTIONS,
  OPEN_COMPLAINT_STATUSES,
  PANDAL_STATUS,
  QR_STATUS,
} from "../lib/constants.js";

/**
 * Pandal lifecycle transitions.
 *
 * Each transition is the single place where a status change, its QR
 * consequence, its audit entry and the risk recomputation happen together — so
 * the Pandal 360 view, the public QR page and the command centre can never
 * disagree about what state a pandal is in.
 */

async function loadPandal(pandalId: string) {
  const pandal = await Pandal.findById(pandalId);
  if (!pandal) throw new HttpError("Pandal not found", 404);
  const organisation = await Organisation.findById(pandal.organisation).select("owner name").lean();
  return { pandal, ownerId: organisation?.owner ? String(organisation.owner) : null };
}

/** APPROVED → ACTIVE. Issues the QR identity if one does not exist yet. */
export async function activatePandal(pandalId: string, actor: SessionUser) {
  const { pandal, ownerId } = await loadPandal(pandalId);

  if (!["APPROVED", "SUSPENDED"].includes(pandal.status!)) {
    throw new HttpError(`Cannot activate a pandal in status ${pandal.status}`, 409);
  }

  const pendingApprovals = await DepartmentApproval.countDocuments({
    pandal: pandalId,
    status: { $ne: "APPROVED" },
  });
  if (pendingApprovals > 0) {
    throw new HttpError(`${pendingApprovals} department approval(s) still outstanding`, 409);
  }

  const now = new Date();
  pandal.set({
    status: PANDAL_STATUS.ACTIVE,
    activatedAt: pandal.activatedAt ?? now,
    suspendedAt: undefined,
  });
  await pandal.save();

  const existingQr = await QRIdentity.findOne({ pandal: pandalId });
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
    existingQr.set({ status: QR_STATUS.ACTIVE, revokedAt: undefined });
    await existingQr.save();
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
    userId: ownerId,
    type: "INFO",
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
  });

  return recomputePandalRisk(pandalId, "PERMISSION_ACTIVATED", actor.id);
}

/** ACTIVE → SUSPENDED. Revokes the QR so the citizen page shows REVOKED. */
export async function suspendPandal(pandalId: string, actor: SessionUser, reason?: string) {
  const { pandal, ownerId } = await loadPandal(pandalId);

  if (!["ACTIVE", "APPROVED"].includes(pandal.status!)) {
    throw new HttpError(`Cannot suspend a pandal in status ${pandal.status}`, 409);
  }

  pandal.set({ status: PANDAL_STATUS.SUSPENDED, suspendedAt: new Date() });
  await pandal.save();
  await revokeQrIdentity(pandalId);

  await recordAudit({
    action: AUDIT_ACTIONS.PERMISSION_SUSPENDED,
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
    summary: reason ? `Permission suspended — ${reason}` : "Permission suspended; QR revoked",
    actor,
  });

  await notify({
    title: "Permission suspended",
    body: `${pandal.name}: permission suspended and QR revoked.`,
    userId: ownerId,
    type: "CRITICAL",
    entityType: "Pandal",
    entityId: pandalId,
    pandalId,
  });

  return recomputePandalRisk(pandalId, "PERMISSION_SUSPENDED", actor.id);
}

/** SUSPENDED → ACTIVE. */
export async function reinstatePandal(pandalId: string, actor: SessionUser) {
  const { pandal } = await loadPandal(pandalId);
  if (pandal.status !== PANDAL_STATUS.SUSPENDED) {
    throw new HttpError("Only a suspended pandal can be reinstated", 409);
  }

  pandal.set({ status: PANDAL_STATUS.ACTIVE, suspendedAt: undefined });
  await pandal.save();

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
  const { pandal } = await loadPandal(pandalId);

  const openComplaints = await Complaint.countDocuments({
    pandal: pandalId,
    status: { $in: OPEN_COMPLAINT_STATUSES },
  });
  if (openComplaints > 0) {
    throw new HttpError(
      `${openComplaints} complaint(s) are still open. Close them before archiving.`,
      409,
    );
  }

  pandal.set({ status: PANDAL_STATUS.ARCHIVED, archivedAt: new Date() });
  await pandal.save();

  await QRIdentity.findOneAndUpdate({ pandal: pandalId }, { status: QR_STATUS.EXPIRED });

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
  const { pandal } = await loadPandal(pandalId);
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
 * for now it is triggered from the command centre and the public QR page.
 */
export async function expireLapsedPermissions() {
  const now = new Date();
  const lapsed = await Pandal.find({
    status: { $in: ["ACTIVE", "APPROVED"] },
    permissionValidTo: { $lt: now },
  })
    .select("name pandalCode")
    .lean();

  for (const pandal of lapsed) {
    await Pandal.findByIdAndUpdate(pandal._id, { status: PANDAL_STATUS.EXPIRED });
    await recordAudit({
      action: AUDIT_ACTIONS.PERMISSION_EXPIRED,
      entityType: "Pandal",
      entityId: String(pandal._id),
      pandalId: String(pandal._id),
      summary: `Permission validity ended for ${pandal.pandalCode}`,
      actorName: "SYSTEM",
    });
  }

  return lapsed.length;
}
