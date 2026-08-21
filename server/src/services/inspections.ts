import { Inspection, Pandal } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { nextInspectionCode } from "./codes.js";
import { recomputePandalRisk } from "./risk.js";
import { saveDataUrl } from "./uploads.js";
import {
  AUDIT_ACTIONS,
  CHECKLIST,
  INSPECTION_RESULTS,
  INSPECTION_STATUS,
  LOCATION_MISMATCH_THRESHOLD_M,
  ROLES,
} from "../lib/constants.js";
import { distanceMeters } from "../lib/utils.js";

/**
 * DIGITAL INSPECTION
 *
 * Every completed inspection is a permanent record: checklist answers, GPS
 * position, timestamp, photographs and remarks — with the result feeding
 * straight back into the risk engine.
 */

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
  const pandal = await Pandal.findById(pandalId).select("name location").lean();
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const now = new Date();
  const inspection = await Inspection.create({
    inspectionCode: await nextInspectionCode(now.getFullYear()),
    pandal: pandalId,
    officer: user.id,
    complaint: options.complaintId ?? undefined,
    type: options.type ?? "ROUTINE",
    status: INSPECTION_STATUS.IN_PROGRESS,
    scheduledAt: now,
    startedAt: now,
    latitude: options.latitude ?? undefined,
    longitude: options.longitude ?? undefined,
    // Seeded so answers are always recorded against a known instrument.
    items: CHECKLIST.map((item) => ({
      category: item.category,
      code: item.code,
      label: item.label,
      result: "NA",
      severity: "NONE",
    })),
  });

  await recordAudit({
    action: AUDIT_ACTIONS.INSPECTION_STARTED,
    entityType: "Inspection",
    entityId: String(inspection._id),
    pandalId,
    summary: `${inspection.inspectionCode} started at ${pandal.name}`,
    actor: user,
  });

  return inspection;
}

export async function completeInspection(
  inspectionId: string,
  user: SessionUser,
  input: {
    answers: Array<{ code: string; result: "YES" | "NO" | "NA"; remarks?: string | null }>;
    remarks?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    evidence?: Array<{ dataUrl: string; caption?: string | null }>;
  },
) {
  const inspection = await Inspection.findById(inspectionId);
  if (!inspection) throw new HttpError("Inspection not found", 404);
  if (inspection.status === INSPECTION_STATUS.COMPLETED) {
    throw new HttpError("This inspection has already been completed", 409);
  }
  if (
    String(inspection.officer) !== user.id &&
    user.role !== ROLES.SUPER_ADMIN &&
    user.role !== ROLES.POLICE_OFFICER
  ) {
    throw new HttpError("Only the assigned officer can complete this inspection", 403);
  }

  const pandal = await Pandal.findById(inspection.pandal);
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const now = new Date();
  const definitions = new Map(CHECKLIST.map((i) => [i.code as string, i]));

  // ---- Score the checklist ----
  let failed = 0;
  let criticalIssues = 0;
  let answered = 0;

  for (const answer of input.answers) {
    const definition = definitions.get(answer.code);
    if (!definition) continue;

    const isFail = answer.result === "NO";
    if (answer.result !== "NA") answered += 1;
    if (isFail) {
      failed += 1;
      if (definition.critical) criticalIssues += 1;
    }

    const item = inspection.items.find((i) => i.code === answer.code);
    if (item) {
      item.result = answer.result;
      item.severity = isFail ? (definition.critical ? "CRITICAL" : "MEDIUM") : "NONE";
      item.remarks = answer.remarks ?? undefined;
    }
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
  const location = pandal.location;

  if (input.latitude != null && input.longitude != null && location?.latitude != null) {
    mismatchDistance = distanceMeters(
      location.latitude,
      location.longitude!,
      input.latitude,
      input.longitude,
    );
    locationVerified = true;
  }

  const locationMismatch =
    mismatchDistance != null && mismatchDistance > LOCATION_MISMATCH_THRESHOLD_M;

  // ---- Evidence ----
  for (const file of input.evidence ?? []) {
    const stored = await saveDataUrl(file.dataUrl, "inspections");
    inspection.evidence.push({
      ...stored,
      caption: file.caption ?? undefined,
      latitude: input.latitude ?? undefined,
      longitude: input.longitude ?? undefined,
      capturedAt: now,
      uploadedBy: user.id,
    } as never);
  }

  inspection.set({
    status: INSPECTION_STATUS.COMPLETED,
    completedAt: now,
    latitude: input.latitude ?? inspection.latitude,
    longitude: input.longitude ?? inspection.longitude,
    locationVerified,
    locationMismatchM: mismatchDistance ?? undefined,
    overallResult,
    score,
    criticalIssues,
    remarks: input.remarks ?? undefined,
  });
  await inspection.save();

  if (input.evidence?.length) {
    await recordAudit({
      action: AUDIT_ACTIONS.INSPECTION_EVIDENCE_UPLOADED,
      entityType: "Inspection",
      entityId: inspectionId,
      pandalId: String(pandal._id),
      summary: `${input.evidence.length} photograph(s) filed with ${inspection.inspectionCode}`,
      actor: user,
    });
  }

  // ---- A location mismatch is a finding in its own right ----
  if (location) {
    location.verifiedLatitude = input.latitude ?? undefined;
    location.verifiedLongitude = input.longitude ?? undefined;
    location.verifiedAt = now;
    location.mismatchDistanceM = mismatchDistance ?? undefined;
    pandal.locationMismatch = locationMismatch;
    await pandal.save();
  }

  if (locationMismatch) {
    await recordAudit({
      action: AUDIT_ACTIONS.LOCATION_MISMATCH_FLAGGED,
      entityType: "Pandal",
      entityId: String(pandal._id),
      pandalId: String(pandal._id),
      summary: `Physical pandal found ${mismatchDistance} m from the approved location during ${inspection.inspectionCode}`,
      actor: user,
    });
    await notify({
      title: "Location mismatch flagged",
      body: `${pandal.name} is ${mismatchDistance} m from its approved point.`,
      type: "CRITICAL",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Pandal",
      entityId: String(pandal._id),
      pandalId: String(pandal._id),
    });
  }

  await recordAudit({
    action: AUDIT_ACTIONS.INSPECTION_COMPLETED,
    entityType: "Inspection",
    entityId: inspectionId,
    pandalId: String(pandal._id),
    summary: `${inspection.inspectionCode} completed — ${overallResult} (${score}%), ${criticalIssues} critical issue(s)`,
    actor: user,
    meta: { score, overallResult, criticalIssues, failed },
  });

  if (overallResult === INSPECTION_RESULTS.FAIL) {
    await notify({
      title: `Inspection FAILED — ${pandal.name}`,
      body: `${criticalIssues} critical deficiency(ies) recorded in ${inspection.inspectionCode}.`,
      type: "CRITICAL",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Inspection",
      entityId: inspectionId,
      pandalId: String(pandal._id),
    });
  }

  const risk = await recomputePandalRisk(String(pandal._id), "INSPECTION_COMPLETED", user.id);

  return {
    inspectionId,
    inspectionCode: inspection.inspectionCode,
    score,
    overallResult,
    criticalIssues,
    mismatchDistance,
    locationMismatch,
    risk,
  };
}
