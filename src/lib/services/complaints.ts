import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { nextComplaintCode } from "@/lib/services/codes";
import { recomputePandalRisk } from "@/lib/services/risk";
import {
  AUDIT_ACTIONS,
  CATEGORY_DEFAULT_PRIORITY,
  COMPLAINT_STATUS,
  DEFAULT_SLA_MINUTES,
  ESCALATION_LADDER,
  OPEN_COMPLAINT_STATUSES,
  ROLES,
  type ComplaintCategory,
  type Priority,
} from "@/lib/constants/domain";

/**
 * COMPLAINT ENGINE
 *
 * Owns the lifecycle NEW → ACKNOWLEDGED → ASSIGNED → IN_PROGRESS → RESOLVED →
 * CLOSED, plus the ESCALATED branch. Every transition stamps the timing field
 * the SLA report depends on, writes an audit row and, where the complaint is
 * tied to a pandal, refreshes that pandal's risk.
 */

/** SLA minutes come from the configurable policy table, falling back to code. */
async function slaMinutesFor(priority: Priority): Promise<number> {
  const policy = await prisma.slaPolicy.findUnique({ where: { priority } });
  return policy?.responseMinutes ?? DEFAULT_SLA_MINUTES[priority];
}

export type CreateComplaintInput = {
  pandalId?: string | null;
  category: ComplaintCategory;
  description: string;
  priority?: Priority;
  source?: string;
  citizenName?: string | null;
  citizenPhone?: string | null;
  isAnonymous?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  evidence?: Array<{
    filePath: string;
    fileName: string;
    mimeType: string;
    caption?: string | null;
  }>;
};

export async function createComplaint(
  input: CreateComplaintInput,
  actor?: SessionUser | null,
) {
  const priority = input.priority ?? CATEGORY_DEFAULT_PRIORITY[input.category];
  const slaMinutes = await slaMinutesFor(priority);
  const now = new Date();
  const year = now.getFullYear();

  const pandal = input.pandalId
    ? await prisma.pandal.findUnique({
        where: { id: input.pandalId },
        select: { id: true, name: true, pandalCode: true, policeStationId: true },
      })
    : null;

  if (input.pandalId && !pandal) {
    throw new HttpError("Pandal not found", 404);
  }

  const complaint = await prisma.complaint.create({
    data: {
      complaintCode: await nextComplaintCode(prisma, year),
      pandalId: pandal?.id ?? null,
      category: input.category,
      description: input.description,
      priority,
      status: COMPLAINT_STATUS.NEW,
      source: input.source ?? "QR",
      citizenName: input.isAnonymous ? null : (input.citizenName ?? null),
      citizenPhone: input.isAnonymous ? null : (input.citizenPhone ?? null),
      isAnonymous: input.isAnonymous ?? true,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      address: input.address ?? null,
      reportedAt: now,
      slaMinutes,
      slaDueAt: new Date(now.getTime() + slaMinutes * 60_000),
      citizenTrackingToken: randomBytes(12).toString("hex"),
    },
  });

  if (input.evidence?.length) {
    await prisma.complaintEvidence.createMany({
      data: input.evidence.map((file) => ({
        complaintId: complaint.id,
        source: actor ? "OFFICER" : "CITIZEN",
        filePath: file.filePath,
        fileName: file.fileName,
        mimeType: file.mimeType,
        caption: file.caption ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        uploadedByUserId: actor?.id ?? null,
      })),
    });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_CREATED,
    entityType: "Complaint",
    entityId: complaint.id,
    complaintId: complaint.id,
    pandalId: pandal?.id ?? null,
    summary: `${complaint.complaintCode} — ${input.category} reported${pandal ? ` at ${pandal.name}` : ""}`,
    actor: actor ?? null,
    actorName: actor ? undefined : input.isAnonymous ? "Anonymous Citizen" : (input.citizenName ?? "Citizen"),
    meta: { priority, slaMinutes },
  });

  // Control room and the owning station both need to see it immediately.
  await notify({
    title: `${priority} complaint — ${complaint.complaintCode}`,
    body: `${input.category} reported${pandal ? ` at ${pandal.name}` : ""}. Response due in ${slaMinutes} minutes.`,
    type: priority === "EMERGENCY" ? "CRITICAL" : priority === "HIGH" ? "WARNING" : "INFO",
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Complaint",
    entityId: complaint.id,
    pandalId: pandal?.id ?? null,
    complaintId: complaint.id,
  });

  if (pandal) {
    await recomputePandalRisk(pandal.id, "COMPLAINT_CREATED");
  }

  return complaint;
}

export async function acknowledgeComplaint(
  complaintId: string,
  actor: SessionUser,
) {
  const complaint = await requireComplaint(complaintId);
  if (complaint.status !== COMPLAINT_STATUS.NEW) {
    throw new HttpError("Only a new complaint can be acknowledged", 409);
  }

  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: COMPLAINT_STATUS.ACKNOWLEDGED,
      acknowledgedAt: new Date(),
    },
  });

  await logAction(complaintId, actor, "ACKNOWLEDGED", "Complaint acknowledged by control room");
  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ACKNOWLEDGED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} acknowledged`,
    actor,
  });

  return updated;
}

export async function assignComplaint(
  complaintId: string,
  assignedToUserId: string,
  actor: SessionUser,
  note?: string,
) {
  const complaint = await requireComplaint(complaintId);
  if (["RESOLVED", "CLOSED"].includes(complaint.status)) {
    throw new HttpError("This complaint is already closed", 409);
  }

  const officer = await prisma.user.findUnique({
    where: { id: assignedToUserId },
    select: { id: true, name: true, beat: true, role: true },
  });
  if (!officer) throw new HttpError("Officer not found", 404);

  const now = new Date();

  // Any earlier active assignment is superseded, not deleted — the history of
  // who held the complaint stays intact.
  await prisma.complaintAssignment.updateMany({
    where: { complaintId, status: "ACTIVE" },
    data: { status: "REASSIGNED" },
  });

  await prisma.complaintAssignment.create({
    data: {
      complaintId,
      assignedToUserId,
      assignedByUserId: actor.id,
      level: complaint.escalationLevel || 1,
      status: "ACTIVE",
      note: note ?? null,
      assignedAt: now,
    },
  });

  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: COMPLAINT_STATUS.ASSIGNED,
      assignedAt: complaint.assignedAt ?? now,
      acknowledgedAt: complaint.acknowledgedAt ?? now,
    },
  });

  await logAction(
    complaintId,
    actor,
    "ASSIGNED",
    `Assigned to ${officer.name}${officer.beat ? ` (${officer.beat})` : ""}`,
  );
  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ASSIGNED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} assigned to ${officer.name}`,
    actor,
  });
  await notify({
    title: `Complaint assigned — ${complaint.complaintCode}`,
    body: `${complaint.category} · respond within SLA. ${note ?? ""}`.trim(),
    type: complaint.priority === "EMERGENCY" ? "CRITICAL" : "WARNING",
    userId: assignedToUserId,
    entityType: "Complaint",
    entityId: complaintId,
    pandalId: complaint.pandalId,
    complaintId,
  });

  return updated;
}

/** The officer has reached the spot — this stamps the first-response time. */
export async function startResponding(complaintId: string, actor: SessionUser) {
  const complaint = await requireComplaint(complaintId);
  if (["RESOLVED", "CLOSED"].includes(complaint.status)) {
    throw new HttpError("This complaint is already closed", 409);
  }

  const now = new Date();
  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: COMPLAINT_STATUS.IN_PROGRESS,
      firstResponseAt: complaint.firstResponseAt ?? now,
    },
  });

  await prisma.complaintAssignment.updateMany({
    where: { complaintId, assignedToUserId: actor.id, status: "ACTIVE" },
    data: { acceptedAt: now },
  });

  await logAction(complaintId, actor, "ON_SITE", "Officer on site and responding");
  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_IN_PROGRESS,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} — officer responding on site`,
    actor,
  });

  return updated;
}

export async function addComplaintEvidence(
  complaintId: string,
  files: Array<{
    filePath: string;
    fileName: string;
    mimeType: string;
    caption?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }>,
  actor: SessionUser,
) {
  const complaint = await requireComplaint(complaintId);

  await prisma.complaintEvidence.createMany({
    data: files.map((file) => ({
      complaintId,
      source: "OFFICER",
      filePath: file.filePath,
      fileName: file.fileName,
      mimeType: file.mimeType,
      caption: file.caption ?? null,
      latitude: file.latitude ?? null,
      longitude: file.longitude ?? null,
      uploadedByUserId: actor.id,
    })),
  });

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_EVIDENCE_UPLOADED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${files.length} evidence file(s) uploaded for ${complaint.complaintCode}`,
    actor,
  });

  return { uploaded: files.length };
}

export async function resolveComplaint(
  complaintId: string,
  input: { summary: string; category: string },
  actor: SessionUser,
) {
  const complaint = await requireComplaint(complaintId);
  if (["RESOLVED", "CLOSED"].includes(complaint.status)) {
    throw new HttpError("This complaint is already resolved", 409);
  }

  const now = new Date();
  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: COMPLAINT_STATUS.RESOLVED,
      resolvedAt: now,
      firstResponseAt: complaint.firstResponseAt ?? now,
      resolutionSummary: input.summary,
      resolutionCategory: input.category,
      slaBreached: now > complaint.slaDueAt,
    },
  });

  await prisma.complaintAssignment.updateMany({
    where: { complaintId, status: "ACTIVE" },
    data: { status: "COMPLETED", completedAt: now },
  });

  await logAction(complaintId, actor, "RESOLVED", input.summary);
  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_RESOLVED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} resolved — ${input.category}`,
    actor,
    meta: {
      withinSla: now <= complaint.slaDueAt,
      minutesTaken: Math.round(
        (now.getTime() - complaint.reportedAt.getTime()) / 60_000,
      ),
    },
  });

  if (complaint.pandalId) {
    await recomputePandalRisk(complaint.pandalId, "COMPLAINT_RESOLVED", actor.id);
  }

  return updated;
}

export async function closeComplaint(
  complaintId: string,
  actor: SessionUser,
  note?: string,
) {
  const complaint = await requireComplaint(complaintId);
  if (complaint.status !== COMPLAINT_STATUS.RESOLVED) {
    throw new HttpError("Only a resolved complaint can be closed", 409);
  }

  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: { status: COMPLAINT_STATUS.CLOSED, closedAt: new Date() },
  });

  await logAction(complaintId, actor, "CLOSED", note ?? "Complaint closed");
  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_CLOSED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} closed`,
    actor,
  });

  if (complaint.pandalId) {
    await recomputePandalRisk(complaint.pandalId, "COMPLAINT_CLOSED", actor.id);
  }

  return updated;
}

export async function escalateComplaint(
  complaintId: string,
  actor: SessionUser | null,
  reason: string,
) {
  const complaint = await requireComplaint(complaintId);
  const nextLevel = Math.min(
    ESCALATION_LADDER.length,
    (complaint.escalationLevel || 1) + 1,
  );
  const rung = ESCALATION_LADDER[nextLevel - 1];

  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: COMPLAINT_STATUS.ESCALATED,
      escalationLevel: nextLevel,
      escalatedAt: new Date(),
      slaBreached: true,
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ESCALATED,
    entityType: "Complaint",
    entityId: complaintId,
    complaintId,
    pandalId: complaint.pandalId,
    summary: `${complaint.complaintCode} escalated to ${rung.label} — ${reason}`,
    actor,
    actorName: actor ? undefined : "SYSTEM",
  });

  await notify({
    title: `Escalated to ${rung.label} — ${complaint.complaintCode}`,
    body: reason,
    type: "CRITICAL",
    targetRole: rung.role,
    entityType: "Complaint",
    entityId: complaintId,
    pandalId: complaint.pandalId,
    complaintId,
  });

  return updated;
}

/**
 * SLA sweep. Marks breached complaints and escalates them one rung. Designed to
 * run on a schedule; the command centre also triggers it on load so the demo
 * shows live escalation without a cron worker.
 */
export async function runSlaSweep() {
  const now = new Date();

  const overdue = await prisma.complaint.findMany({
    where: {
      status: { in: [...OPEN_COMPLAINT_STATUSES] },
      slaDueAt: { lt: now },
    },
    select: {
      id: true,
      complaintCode: true,
      status: true,
      slaDueAt: true,
      slaBreached: true,
      escalationLevel: true,
      escalatedAt: true,
      priority: true,
    },
  });

  let breached = 0;
  let escalated = 0;

  for (const complaint of overdue) {
    if (!complaint.slaBreached) {
      await prisma.complaint.update({
        where: { id: complaint.id },
        data: { slaBreached: true },
      });
      breached += 1;
    }

    // Escalate one rung per SLA period past the deadline, at most once per run.
    const periodMs = DEFAULT_SLA_MINUTES[complaint.priority as Priority] * 60_000;
    const overdueBy = now.getTime() - complaint.slaDueAt.getTime();
    const deservedLevel = Math.min(
      ESCALATION_LADDER.length,
      1 + Math.floor(overdueBy / periodMs),
    );

    if (deservedLevel > (complaint.escalationLevel || 1)) {
      await escalateComplaint(
        complaint.id,
        null,
        `SLA breached by ${Math.round(overdueBy / 60_000)} minutes`,
      );
      escalated += 1;
    }
  }

  return { checked: overdue.length, breached, escalated };
}

// ---------------------------------------------------------------------------

async function requireComplaint(complaintId: string) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
  });
  if (!complaint) throw new HttpError("Complaint not found", 404);
  return complaint;
}

async function logAction(
  complaintId: string,
  actor: SessionUser,
  actionType: string,
  note: string,
) {
  await prisma.complaintAction.create({
    data: {
      complaintId,
      actorUserId: actor.id,
      actorName: actor.name,
      actionType,
      note,
    },
  });
}

/** Public tracking view — deliberately free of officer and organiser detail. */
export async function getComplaintForCitizen(token: string) {
  const complaint = await prisma.complaint.findFirst({
    where: { OR: [{ citizenTrackingToken: token }, { complaintCode: token }] },
    select: {
      complaintCode: true,
      category: true,
      description: true,
      priority: true,
      status: true,
      reportedAt: true,
      acknowledgedAt: true,
      assignedAt: true,
      firstResponseAt: true,
      resolvedAt: true,
      closedAt: true,
      slaMinutes: true,
      resolutionSummary: true,
      resolutionCategory: true,
      pandal: { select: { name: true, pandalCode: true } },
    },
  });
  return complaint;
}
