import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { nextInspectionCode } from "@/lib/services/codes";
import { recomputePandalRisk } from "@/lib/services/risk";
import { notify } from "@/lib/services/notifications";
import { saveDataUrl } from "@/lib/services/uploads";
import {
  AUDIT_ACTIONS,
  INSPECTION_RESULTS,
  INSPECTION_STATUS,
  LOCATION_MISMATCH_THRESHOLD_M,
  ROLES,
} from "@/lib/constants/domain";
import { distanceMeters } from "@/lib/utils";

/**
 * DIGITAL INSPECTION
 *
 * The checklist below is the field instrument. Every completed inspection is a
 * permanent record: checklist answers, GPS position, timestamp, photographs and
 * remarks, with the result feeding straight back into the risk engine.
 */

export const CHECKLIST = [
  { category: "PERMISSION", code: "PERM_DISPLAYED", label: "Permission certificate displayed at pandal", critical: false },
  { category: "PERMISSION", code: "PERM_VALID", label: "Permission valid for current date", critical: true },
  { category: "PERMISSION", code: "QR_WORKING", label: "QR code present and scanning correctly", critical: false },
  { category: "PERMISSION", code: "LOCATION_MATCH", label: "Physical location matches approved location", critical: true },

  { category: "FIRE", code: "FIRE_EXTINGUISHERS", label: "Fire extinguishers present, charged and accessible", critical: true },
  { category: "FIRE", code: "FIRE_ACCESS", label: "Fire tender access route kept clear", critical: true },
  { category: "FIRE", code: "EXIT_CLEAR", label: "Emergency exits marked and unobstructed", critical: true },

  { category: "ELECTRICAL", code: "WIRING_SAFE", label: "Wiring insulated, no temporary joints", critical: false },
  { category: "ELECTRICAL", code: "DB_PROTECTED", label: "Distribution board covered and earthed", critical: false },
  { category: "ELECTRICAL", code: "NO_EXPOSED_HAZARD", label: "No exposed live conductors in public area", critical: true },

  { category: "CROWD", code: "ENTRY_EXIT", label: "Separate entry and exit maintained", critical: false },
  { category: "CROWD", code: "QUEUE_CONTROL", label: "Queue barricading adequate", critical: false },
  { category: "CROWD", code: "VOLUNTEERS", label: "Volunteers present and identifiable", critical: false },

  { category: "TRAFFIC", code: "PARKING", label: "Parking arrangement as per plan", critical: false },
  { category: "TRAFFIC", code: "ROAD_CLEARANCE", label: "Carriageway clearance maintained", critical: false },
  { category: "TRAFFIC", code: "EMERGENCY_CORRIDOR", label: "Emergency corridor kept open", critical: true },
] as const;

export const CHECKLIST_CATEGORIES = [
  { key: "PERMISSION", label: "Permission" },
  { key: "FIRE", label: "Fire Safety" },
  { key: "ELECTRICAL", label: "Electrical" },
  { key: "CROWD", label: "Crowd Management" },
  { key: "TRAFFIC", label: "Traffic & Access" },
] as const;

export type ChecklistAnswer = {
  code: string;
  result: "YES" | "NO" | "NA";
  remarks?: string | null;
};

/** Opens an inspection and stamps the officer's position at the start. */
export async function startInspection(
  pandalId: string,
  user: SessionUser,
  options: {
    type?: string;
    complaintId?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } = {},
) {
  const pandal = await prisma.pandal.findUnique({
    where: { id: pandalId },
    include: { location: true },
  });
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const now = new Date();
  const inspection = await prisma.safetyInspection.create({
    data: {
      inspectionCode: await nextInspectionCode(prisma, now.getFullYear()),
      pandalId,
      officerUserId: user.id,
      complaintId: options.complaintId ?? null,
      type: options.type ?? "ROUTINE",
      status: INSPECTION_STATUS.IN_PROGRESS,
      scheduledAt: now,
      startedAt: now,
      latitude: options.latitude ?? null,
      longitude: options.longitude ?? null,
    },
  });

  // Seed the checklist so answers are always against a known instrument.
  await prisma.inspectionItem.createMany({
    data: CHECKLIST.map((item) => ({
      inspectionId: inspection.id,
      category: item.category,
      code: item.code,
      label: item.label,
      result: "NA",
      severity: "NONE",
    })),
  });

  await recordAudit({
    action: AUDIT_ACTIONS.INSPECTION_STARTED,
    entityType: "SafetyInspection",
    entityId: inspection.id,
    pandalId,
    summary: `${inspection.inspectionCode} started at ${pandal.name}`,
    actor: user,
  });

  return inspection;
}

/**
 * Completes the inspection: scores the checklist, verifies the officer's GPS
 * against the approved location, files evidence and recomputes risk.
 */
export async function completeInspection(
  inspectionId: string,
  user: SessionUser,
  input: {
    answers: ChecklistAnswer[];
    remarks?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    evidence?: Array<{ dataUrl: string; caption?: string | null }>;
  },
) {
  const inspection = await prisma.safetyInspection.findUnique({
    where: { id: inspectionId },
    include: { pandal: { include: { location: true } } },
  });
  if (!inspection) throw new HttpError("Inspection not found", 404);
  if (inspection.status === INSPECTION_STATUS.COMPLETED) {
    throw new HttpError("This inspection has already been completed", 409);
  }
  if (
    inspection.officerUserId !== user.id &&
    user.role !== ROLES.SUPER_ADMIN &&
    user.role !== ROLES.POLICE_OFFICER
  ) {
    throw new HttpError("Only the assigned officer can complete this inspection", 403);
  }

  const now = new Date();
  const definitions = new Map(CHECKLIST.map((item) => [item.code, item]));

  // ---- Score the checklist ----
  let failed = 0;
  let criticalIssues = 0;
  let answered = 0;

  for (const answer of input.answers) {
    const definition = definitions.get(answer.code as (typeof CHECKLIST)[number]["code"]);
    if (!definition) continue;

    const isFail = answer.result === "NO";
    if (answer.result !== "NA") answered += 1;
    if (isFail) {
      failed += 1;
      if (definition.critical) criticalIssues += 1;
    }

    await prisma.inspectionItem.updateMany({
      where: { inspectionId, code: answer.code },
      data: {
        result: answer.result,
        severity: isFail ? (definition.critical ? "CRITICAL" : "MEDIUM") : "NONE",
        remarks: answer.remarks ?? null,
      },
    });
  }

  const score = answered ? Math.round(((answered - failed) / answered) * 100) : 0;
  const overallResult =
    criticalIssues > 0
      ? INSPECTION_RESULTS.FAIL
      : failed > 0
        ? INSPECTION_RESULTS.PASS_WITH_OBSERVATIONS
        : INSPECTION_RESULTS.PASS;

  // ---- Verify the officer's position against the approved location ----
  let mismatchDistance: number | null = null;
  let locationVerified = false;
  const location = inspection.pandal.location;

  if (input.latitude != null && input.longitude != null && location) {
    mismatchDistance = distanceMeters(
      location.latitude,
      location.longitude,
      input.latitude,
      input.longitude,
    );
    locationVerified = true;
  }

  const locationMismatch =
    mismatchDistance != null && mismatchDistance > LOCATION_MISMATCH_THRESHOLD_M;

  await prisma.safetyInspection.update({
    where: { id: inspectionId },
    data: {
      status: INSPECTION_STATUS.COMPLETED,
      completedAt: now,
      latitude: input.latitude ?? inspection.latitude,
      longitude: input.longitude ?? inspection.longitude,
      locationVerified,
      locationMismatchM: mismatchDistance,
      overallResult,
      score,
      criticalIssues,
      remarks: input.remarks ?? null,
    },
  });

  // ---- Evidence ----
  if (input.evidence?.length) {
    for (const file of input.evidence) {
      const stored = await saveDataUrl(file.dataUrl, "inspections");
      await prisma.inspectionEvidence.create({
        data: {
          inspectionId,
          filePath: stored.filePath,
          fileName: stored.fileName,
          mimeType: stored.mimeType,
          caption: file.caption ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          capturedAt: now,
          uploadedByUserId: user.id,
        },
      });
    }
    await recordAudit({
      action: AUDIT_ACTIONS.INSPECTION_EVIDENCE_UPLOADED,
      entityType: "SafetyInspection",
      entityId: inspectionId,
      pandalId: inspection.pandalId,
      summary: `${input.evidence.length} photograph(s) filed with ${inspection.inspectionCode}`,
      actor: user,
    });
  }

  // ---- Location mismatch is a finding in its own right ----
  if (locationMismatch && location) {
    await prisma.pandalLocation.update({
      where: { pandalId: inspection.pandalId },
      data: {
        verifiedLatitude: input.latitude,
        verifiedLongitude: input.longitude,
        verifiedAt: now,
        mismatchDistanceM: mismatchDistance,
      },
    });
    await prisma.pandal.update({
      where: { id: inspection.pandalId },
      data: { locationMismatch: true },
    });
    await recordAudit({
      action: AUDIT_ACTIONS.LOCATION_MISMATCH_FLAGGED,
      entityType: "Pandal",
      entityId: inspection.pandalId,
      pandalId: inspection.pandalId,
      summary: `Physical pandal found ${mismatchDistance} m from the approved location during ${inspection.inspectionCode}`,
      actor: user,
    });
    await notify({
      title: "Location mismatch flagged",
      body: `${inspection.pandal.name} is ${mismatchDistance} m from its approved point.`,
      type: "CRITICAL",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Pandal",
      entityId: inspection.pandalId,
      pandalId: inspection.pandalId,
    });
  } else if (locationVerified && location) {
    // A clean reading clears any earlier flag.
    await prisma.pandalLocation.update({
      where: { pandalId: inspection.pandalId },
      data: {
        verifiedLatitude: input.latitude,
        verifiedLongitude: input.longitude,
        verifiedAt: now,
        mismatchDistanceM: mismatchDistance,
      },
    });
    if (inspection.pandal.locationMismatch) {
      await prisma.pandal.update({
        where: { id: inspection.pandalId },
        data: { locationMismatch: false },
      });
    }
  }

  await recordAudit({
    action: AUDIT_ACTIONS.INSPECTION_COMPLETED,
    entityType: "SafetyInspection",
    entityId: inspectionId,
    pandalId: inspection.pandalId,
    summary: `${inspection.inspectionCode} completed — ${overallResult} (${score}%), ${criticalIssues} critical issue(s)`,
    actor: user,
    meta: { score, overallResult, criticalIssues, failed },
  });

  if (overallResult === INSPECTION_RESULTS.FAIL) {
    await notify({
      title: `Inspection FAILED — ${inspection.pandal.name}`,
      body: `${criticalIssues} critical deficiency(ies) recorded in ${inspection.inspectionCode}.`,
      type: "CRITICAL",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "SafetyInspection",
      entityId: inspectionId,
      pandalId: inspection.pandalId,
    });
  }

  const risk = await recomputePandalRisk(
    inspection.pandalId,
    "INSPECTION_COMPLETED",
    user.id,
  );

  return {
    inspectionId,
    score,
    overallResult,
    criticalIssues,
    mismatchDistance,
    locationMismatch,
    risk,
  };
}
