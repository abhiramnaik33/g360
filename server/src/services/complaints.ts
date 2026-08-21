import { randomBytes } from "node:crypto";
import { Complaint, Pandal, SlaPolicy, User } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { nextComplaintCode } from "./codes.js";
import { recomputePandalRisk } from "./risk.js";
import { classifyComplaint } from "./ai.js";
import { findDuplicate } from "./duplicates.js";
import {
  AUDIT_ACTIONS,
  CATEGORY_DEFAULT_PRIORITY,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUS,
  DEFAULT_SLA_MINUTES,
  ESCALATION_LADDER,
  OPEN_COMPLAINT_STATUSES,
  PRIORITIES,
  ROLES,
  type ComplaintCategory,
  type Priority,
} from "../lib/constants.js";

/**
 * COMPLAINT ENGINE
 *
 * Owns NEW → ACKNOWLEDGED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED, plus
 * the ESCALATED branch. Every transition stamps the timing field the SLA report
 * depends on, writes an audit row, and refreshes the pandal's risk.
 */

async function slaMinutesFor(priority: Priority): Promise<number> {
  const policy = await SlaPolicy.findOne({ priority }).lean();
  return policy?.responseMinutes ?? DEFAULT_SLA_MINUTES[priority];
}

async function requireComplaint(id: string) {
  const complaint = await Complaint.findById(id);
  if (!complaint) throw new HttpError("Complaint not found", 404);
  return complaint;
}

export async function createComplaint(
  input: {
    pandalCode?: string | null;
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
    evidence?: Array<{ filePath: string; fileName: string; mimeType: string; caption?: string | null }>;
    missingPerson?: {
      name?: string | null;
      age?: number | null;
      gender?: string | null;
      clothing?: string | null;
      lastSeenPlace?: string | null;
      lastSeenAt?: string | null;
      identifyingMarks?: string | null;
      contactName?: string | null;
      contactPhone?: string | null;
    } | null;
  },
  actor?: SessionUser | null,
) {
  const pandal = input.pandalId
    ? await Pandal.findById(input.pandalId).select("name pandalCode").lean()
    : input.pandalCode
      ? await Pandal.findOne({ pandalCode: input.pandalCode }).select("name pandalCode").lean()
      : null;

  if ((input.pandalId || input.pandalCode) && !pandal) {
    throw new HttpError("Pandal not found", 404);
  }

  const priority = input.priority ?? CATEGORY_DEFAULT_PRIORITY[input.category];
  const slaMinutes = await slaMinutesFor(priority);
  const now = new Date();

  // A database lookup, so it runs inline: ten reports of one fire arrive
  // exactly when the system is busiest and least able to wait on anything.
  const duplicate = pandal
    ? await findDuplicate({
        pandalId: String(pandal._id),
        category: input.category,
        description: input.description,
        latitude: input.latitude,
        longitude: input.longitude,
      })
    : null;

  const complaint = await Complaint.create({
    complaintCode: await nextComplaintCode(now.getFullYear()),
    pandal: pandal?._id,
    category: input.category,
    description: input.description,
    priority,
    status: COMPLAINT_STATUS.NEW,
    source: input.source ?? "QR",
    citizenName: input.isAnonymous ? undefined : (input.citizenName ?? undefined),
    citizenPhone: input.isAnonymous ? undefined : (input.citizenPhone ?? undefined),
    isAnonymous: input.isAnonymous ?? true,
    latitude: input.latitude ?? undefined,
    longitude: input.longitude ?? undefined,
    address: input.address ?? undefined,
    reportedAt: now,
    slaMinutes,
    slaDueAt: new Date(now.getTime() + slaMinutes * 60_000),
    trackingToken: randomBytes(12).toString("hex"),
    duplicateOf: duplicate?.complaintId,
    duplicateScore: duplicate?.score,
    duplicateReason: duplicate?.reason,
    missingPerson:
      input.category === COMPLAINT_CATEGORIES.MISSING_PERSON && input.missingPerson
        ? {
            ...input.missingPerson,
            age: input.missingPerson.age ?? undefined,
            lastSeenAt: input.missingPerson.lastSeenAt
              ? new Date(input.missingPerson.lastSeenAt)
              : undefined,
          }
        : undefined,
    evidence: (input.evidence ?? []).map((f) => ({
      ...f,
      source: actor ? "OFFICER" : "CITIZEN",
      latitude: input.latitude ?? undefined,
      longitude: input.longitude ?? undefined,
      uploadedBy: actor?.id,
    })),
  });

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_CREATED,
    entityType: "Complaint",
    entityId: String(complaint._id),
    complaintId: String(complaint._id),
    pandalId: pandal ? String(pandal._id) : null,
    summary: `${complaint.complaintCode} — ${input.category} reported${pandal ? ` at ${pandal.name}` : ""}`,
    actor: actor ?? null,
    actorName: actor ? undefined : input.isAnonymous ? "Anonymous Citizen" : (input.citizenName ?? "Citizen"),
    meta: { priority, slaMinutes },
  });

  await notify({
    title: `${priority} complaint — ${complaint.complaintCode}`,
    body: `${input.category} reported${pandal ? ` at ${pandal.name}` : ""}. Response due in ${slaMinutes} minutes.`,
    type: priority === "EMERGENCY" ? "CRITICAL" : priority === "HIGH" ? "WARNING" : "INFO",
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Complaint",
    entityId: String(complaint._id),
    pandalId: pandal ? String(pandal._id) : null,
    complaintId: String(complaint._id),
  });

  if (pandal) await recomputePandalRisk(String(pandal._id), "COMPLAINT_CREATED");

  // Classification is deliberately not awaited. It calls an external model, and
  // a citizen standing in a street must get their complaint code back at once;
  // the suggestion is advisory and can land a moment later. Failure is logged
  // inside the service and leaves the complaint exactly as the citizen filed it.
  void classifyComplaint(input.description, {
    pandalName: pandal?.name,
    citizenCategory: input.category,
  })
    .then(async (suggestion) => {
      if (!suggestion) return;
      await Complaint.findByIdAndUpdate(complaint._id, {
        aiSuggestedCategory: suggestion.category,
        aiSuggestedPriority: suggestion.priority,
        aiConfidence: suggestion.confidence,
        aiRationale: suggestion.rationale,
      });

      // The citizen's own choice stands. An officer is told only when the
      // model reads the situation as more urgent than it was filed, because
      // that is the case where waiting for a human to notice costs something.
      if (
        suggestion.priority === PRIORITIES.EMERGENCY &&
        priority !== PRIORITIES.EMERGENCY &&
        suggestion.confidence >= 0.7
      ) {
        await notify({
          title: `Possible emergency — ${complaint.complaintCode}`,
          body: `Filed as ${priority}, but the text reads as an emergency: ${suggestion.rationale}`,
          type: "CRITICAL",
          targetRole: ROLES.POLICE_OFFICER,
          entityType: "Complaint",
          entityId: String(complaint._id),
          complaintId: String(complaint._id),
          pandalId: pandal ? String(pandal._id) : null,
        });
      }
    })
    .catch((cause) => {
      console.error("[complaints] classification failed:", cause);
    });

  return complaint;
}

export async function acknowledgeComplaint(id: string, actor: SessionUser) {
  const complaint = await requireComplaint(id);
  if (complaint.status !== COMPLAINT_STATUS.NEW) {
    throw new HttpError("Only a new complaint can be acknowledged", 409);
  }

  complaint.set({ status: COMPLAINT_STATUS.ACKNOWLEDGED, acknowledgedAt: new Date() });
  complaint.actions.push({
    actor: actor.id,
    actorName: actor.name,
    actionType: "ACKNOWLEDGED",
    note: "Complaint acknowledged by control room",
    createdAt: new Date(),
  } as never);
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ACKNOWLEDGED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${complaint.complaintCode} acknowledged`,
    actor,
  });

  return complaint;
}

export async function assignComplaint(
  id: string,
  assignedToUserId: string,
  actor: SessionUser,
  note?: string,
) {
  const complaint = await requireComplaint(id);
  if (["RESOLVED", "CLOSED"].includes(complaint.status!)) {
    throw new HttpError("This complaint is already closed", 409);
  }

  const officer = await User.findById(assignedToUserId).select("name beat role").lean();
  if (!officer) throw new HttpError("Officer not found", 404);

  const now = new Date();

  // Earlier assignments are superseded, not deleted — the history stays intact.
  complaint.assignments.forEach((a) => {
    if (a.status === "ACTIVE") a.status = "REASSIGNED";
  });
  complaint.assignments.push({
    assignedTo: assignedToUserId,
    assignedBy: actor.id,
    assignedToName: officer.name,
    assignedByName: actor.name,
    level: complaint.escalationLevel || 1,
    status: "ACTIVE",
    note: note ?? undefined,
    assignedAt: now,
  } as never);

  complaint.set({
    status: COMPLAINT_STATUS.ASSIGNED,
    assignedAt: complaint.assignedAt ?? now,
    acknowledgedAt: complaint.acknowledgedAt ?? now,
  });
  complaint.actions.push({
    actor: actor.id,
    actorName: actor.name,
    actionType: "ASSIGNED",
    note: `Assigned to ${officer.name}${officer.beat ? ` (${officer.beat})` : ""}`,
    createdAt: now,
  } as never);
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ASSIGNED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${complaint.complaintCode} assigned to ${officer.name}`,
    actor,
  });
  await notify({
    title: `Complaint assigned — ${complaint.complaintCode}`,
    body: `${complaint.category} · respond within SLA. ${note ?? ""}`.trim(),
    type: complaint.priority === "EMERGENCY" ? "CRITICAL" : "WARNING",
    userId: assignedToUserId,
    entityType: "Complaint",
    entityId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    complaintId: id,
  });

  return complaint;
}

/** The officer has reached the spot — this stamps the first-response time. */
export async function startResponding(id: string, actor: SessionUser) {
  const complaint = await requireComplaint(id);
  if (["RESOLVED", "CLOSED"].includes(complaint.status!)) {
    throw new HttpError("This complaint is already closed", 409);
  }

  const now = new Date();
  complaint.set({
    status: COMPLAINT_STATUS.IN_PROGRESS,
    firstResponseAt: complaint.firstResponseAt ?? now,
  });
  complaint.assignments.forEach((a) => {
    if (a.status === "ACTIVE" && String(a.assignedTo) === actor.id) a.acceptedAt = now;
  });
  complaint.actions.push({
    actor: actor.id,
    actorName: actor.name,
    actionType: "ON_SITE",
    note: "Officer on site and responding",
    createdAt: now,
  } as never);
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_IN_PROGRESS,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${complaint.complaintCode} — officer responding on site`,
    actor,
  });

  return complaint;
}

export async function addComplaintEvidence(
  id: string,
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
  const complaint = await requireComplaint(id);
  files.forEach((f) =>
    complaint.evidence.push({
      ...f,
      source: "OFFICER",
      uploadedBy: actor.id,
      capturedAt: new Date(),
    } as never),
  );
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_EVIDENCE_UPLOADED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${files.length} evidence file(s) uploaded for ${complaint.complaintCode}`,
    actor,
  });

  return { uploaded: files.length };
}

export async function resolveComplaint(
  id: string,
  input: { summary: string; category: string },
  actor: SessionUser,
) {
  const complaint = await requireComplaint(id);
  if (["RESOLVED", "CLOSED"].includes(complaint.status!)) {
    throw new HttpError("This complaint is already resolved", 409);
  }

  const now = new Date();
  complaint.set({
    status: COMPLAINT_STATUS.RESOLVED,
    resolvedAt: now,
    firstResponseAt: complaint.firstResponseAt ?? now,
    resolutionSummary: input.summary,
    resolutionCategory: input.category,
    slaBreached: now > complaint.slaDueAt!,
  });
  complaint.assignments.forEach((a) => {
    if (a.status === "ACTIVE") {
      a.status = "COMPLETED";
      a.completedAt = now;
    }
  });
  complaint.actions.push({
    actor: actor.id,
    actorName: actor.name,
    actionType: "RESOLVED",
    note: input.summary,
    createdAt: now,
  } as never);
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_RESOLVED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${complaint.complaintCode} resolved — ${input.category}`,
    actor,
    meta: {
      withinSla: now <= complaint.slaDueAt!,
      minutesTaken: Math.round((now.getTime() - complaint.reportedAt!.getTime()) / 60_000),
    },
  });

  if (complaint.pandal) {
    await recomputePandalRisk(String(complaint.pandal), "COMPLAINT_RESOLVED", actor.id);
  }

  return complaint;
}

export async function closeComplaint(id: string, actor: SessionUser, note?: string) {
  const complaint = await requireComplaint(id);
  if (complaint.status !== COMPLAINT_STATUS.RESOLVED) {
    throw new HttpError("Only a resolved complaint can be closed", 409);
  }

  complaint.set({ status: COMPLAINT_STATUS.CLOSED, closedAt: new Date() });
  complaint.actions.push({
    actor: actor.id,
    actorName: actor.name,
    actionType: "CLOSED",
    note: note ?? "Complaint closed",
    createdAt: new Date(),
  } as never);
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_CLOSED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    summary: `${complaint.complaintCode} closed`,
    actor,
  });

  if (complaint.pandal) {
    await recomputePandalRisk(String(complaint.pandal), "COMPLAINT_CLOSED", actor.id);
  }

  return complaint;
}

export async function escalateComplaint(
  id: string,
  actor: SessionUser | null,
  reason: string,
) {
  const complaint = await requireComplaint(id);
  const nextLevel = Math.min(ESCALATION_LADDER.length, (complaint.escalationLevel || 1) + 1);
  const rung = ESCALATION_LADDER[nextLevel - 1];

  complaint.set({
    status: COMPLAINT_STATUS.ESCALATED,
    escalationLevel: nextLevel,
    escalatedAt: new Date(),
    slaBreached: true,
  });
  await complaint.save();

  await recordAudit({
    action: AUDIT_ACTIONS.COMPLAINT_ESCALATED,
    entityType: "Complaint",
    entityId: id,
    complaintId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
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
    entityId: id,
    pandalId: complaint.pandal ? String(complaint.pandal) : null,
    complaintId: id,
  });

  return complaint;
}

/**
 * SLA sweep. Marks breaches and escalates one rung per SLA period past the
 * deadline. Designed to run on a schedule; also triggerable from the console
 * so escalation is demonstrable without a worker process.
 */
export async function runSlaSweep() {
  const now = new Date();
  const overdue = await Complaint.find({
    status: { $in: OPEN_COMPLAINT_STATUSES },
    slaDueAt: { $lt: now },
  })
    .select("complaintCode status slaDueAt slaBreached escalationLevel priority")
    .lean();

  let breached = 0;
  let escalated = 0;

  for (const complaint of overdue) {
    if (!complaint.slaBreached) {
      await Complaint.findByIdAndUpdate(complaint._id, { slaBreached: true });
      breached += 1;
    }

    const periodMs = DEFAULT_SLA_MINUTES[complaint.priority as Priority] * 60_000;
    const overdueBy = now.getTime() - new Date(complaint.slaDueAt!).getTime();
    const deserved = Math.min(ESCALATION_LADDER.length, 1 + Math.floor(overdueBy / periodMs));

    if (deserved > (complaint.escalationLevel || 1)) {
      await escalateComplaint(
        String(complaint._id),
        null,
        `SLA breached by ${Math.round(overdueBy / 60_000)} minutes`,
      );
      escalated += 1;
    }
  }

  return { checked: overdue.length, breached, escalated };
}

/** Public tracking view — deliberately free of officer and organiser detail. */
export async function getComplaintForCitizen(token: string) {
  return Complaint.findOne({ $or: [{ trackingToken: token }, { complaintCode: token }] })
    .select(
      "complaintCode category description priority status reportedAt acknowledgedAt assignedAt firstResponseAt resolvedAt closedAt slaMinutes resolutionSummary resolutionCategory pandal",
    )
    .populate("pandal", "name pandalCode")
    .lean();
}
