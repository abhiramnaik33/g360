import {
  Application,
  Department,
  DepartmentApproval,
  Organisation,
  Pandal,
  PoliceStation,
} from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { nextApplicationCode, nextPandalCode } from "./codes.js";
import { recomputePandalRisk } from "./risk.js";
import { saveDataUrl } from "./uploads.js";
import { scopedPandalIds } from "./scope.js";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  DEPARTMENT_ORDER,
  PANDAL_STATUS,
  ROLES,
  crowdCategoryFor,
} from "../lib/constants.js";

/**
 * APPLICATION LIFECYCLE
 *
 *   Draft → Submitted → Under Review → Department Approval → Approved → Activated
 *
 * Submission creates the Pandal record up front (in PENDING) so the pandal is
 * the spine of everything that follows — location, documents, approvals and the
 * audit timeline all hang off it from the first moment.
 */

export type ApplicationPayload = {
  organisation: {
    name: string;
    type: string;
    registrationNumber?: string | null;
    establishedYear?: number | null;
    address: string;
    presidentName: string;
    presidentPhone: string;
    secretaryName?: string | null;
    secretaryPhone?: string | null;
    email?: string | null;
  };
  location: {
    latitude: number;
    longitude: number;
    address: string;
    landmark?: string | null;
    ward: string;
    beat?: string | null;
    policeStationId: string;
    roadType: string;
    accessWidthM?: number | null;
    nearSensitiveLocation: boolean;
    sensitiveLocationNote?: string | null;
  };
  festival: {
    pandalName: string;
    festivalStartDate: string;
    festivalEndDate: string;
    expectedDailyFootfall: number;
    peakHoursStart: string;
    peakHoursEnd: string;
    soundSystemUsed: boolean;
    soundStartTime?: string | null;
    soundEndTime?: string | null;
    volunteerCount: number;
    pandalSizeSqm?: number | null;
    idolHeightFt?: number | null;
  };
  safety: {
    fireExtinguishers: number;
    fireNocNumber?: string | null;
    electricalLoadKw?: number | null;
    electricalContractor?: string | null;
    emergencyExits: number;
    cctvCameras: number;
    firstAidAvailable: boolean;
    drinkingWaterAvailable: boolean;
    toiletsAvailable: boolean;
  };
  documents: Array<{ type: string; dataUrl?: string; fileName: string }>;
  immersion?: {
    requestedDate?: string | null;
    vehicleType?: string | null;
    vehicleNumber?: string | null;
    personCount?: number | null;
    escortRequired?: boolean;
  } | null;
};

const EDITABLE = [APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.CHANGES_REQUESTED] as string[];

/** Creates or updates the organiser's working draft. */
export async function saveDraft(
  user: SessionUser,
  payload: Record<string, unknown>,
  step: number,
  applicationId?: string,
) {
  const organisation = await Organisation.findOne({ owner: user.id });
  if (!organisation) {
    throw new HttpError(
      "No organisation is linked to this account. Contact the command centre.",
      409,
    );
  }

  if (applicationId) {
    const existing = await Application.findOne({ _id: applicationId, submittedBy: user.id });
    if (!existing) throw new HttpError("Application not found", 404);
    if (!EDITABLE.includes(existing.status!)) {
      throw new HttpError("This application can no longer be edited", 409);
    }
    existing.set({ formData: payload, currentStep: step });
    await existing.save();
    return existing;
  }

  const year = new Date().getFullYear();
  return Application.create({
    applicationCode: await nextApplicationCode(year),
    organisation: organisation._id,
    submittedBy: user.id,
    status: APPLICATION_STATUS.DRAFT,
    currentStep: step,
    formData: payload,
  });
}

/**
 * Final submission. Creates the Pandal, its location, its documents and one
 * PENDING approval row per department, then notifies the reviewing station.
 */
export async function submitApplication(
  user: SessionUser,
  applicationId: string,
  payload: ApplicationPayload,
) {
  const application = await Application.findOne({ _id: applicationId, submittedBy: user.id });
  if (!application) throw new HttpError("Application not found", 404);
  if (!EDITABLE.includes(application.status!)) {
    throw new HttpError("This application has already been submitted", 409);
  }

  const station = await PoliceStation.findById(payload.location.policeStationId);
  if (!station) throw new HttpError("Select a valid police station", 422);

  const now = new Date();
  const year = now.getFullYear();

  // Keep the organiser's own record current with what they just declared.
  await Organisation.findByIdAndUpdate(application.organisation, {
    name: payload.organisation.name,
    type: payload.organisation.type,
    registrationNumber: payload.organisation.registrationNumber ?? undefined,
    establishedYear: payload.organisation.establishedYear ?? undefined,
    address: payload.organisation.address,
    ward: payload.location.ward,
    presidentName: payload.organisation.presidentName,
    presidentPhone: payload.organisation.presidentPhone,
    secretaryName: payload.organisation.secretaryName ?? undefined,
    secretaryPhone: payload.organisation.secretaryPhone ?? undefined,
    email: payload.organisation.email ?? undefined,
  });

  const attributes = {
    name: payload.festival.pandalName,
    status: PANDAL_STATUS.PENDING,
    policeStation: station._id,
    festivalStartDate: new Date(payload.festival.festivalStartDate),
    festivalEndDate: new Date(payload.festival.festivalEndDate),
    expectedDailyFootfall: payload.festival.expectedDailyFootfall,
    crowdCategory: crowdCategoryFor(payload.festival.expectedDailyFootfall),
    peakHoursStart: payload.festival.peakHoursStart,
    peakHoursEnd: payload.festival.peakHoursEnd,
    soundSystemUsed: payload.festival.soundSystemUsed,
    soundStartTime: payload.festival.soundStartTime ?? undefined,
    soundEndTime: payload.festival.soundEndTime ?? undefined,
    volunteerCount: payload.festival.volunteerCount,
    pandalSizeSqm: payload.festival.pandalSizeSqm ?? undefined,
    idolHeightFt: payload.festival.idolHeightFt ?? undefined,
    fireExtinguishers: payload.safety.fireExtinguishers,
    fireNocNumber: payload.safety.fireNocNumber ?? undefined,
    electricalLoadKw: payload.safety.electricalLoadKw ?? undefined,
    electricalContractor: payload.safety.electricalContractor ?? undefined,
    emergencyExits: payload.safety.emergencyExits,
    cctvCameras: payload.safety.cctvCameras,
    firstAidAvailable: payload.safety.firstAidAvailable,
    drinkingWaterAvailable: payload.safety.drinkingWaterAvailable,
    toiletsAvailable: payload.safety.toiletsAvailable,
    // The location is embedded, so it is written in the same operation rather
    // than upserted into a side table.
    location: {
      latitude: payload.location.latitude,
      longitude: payload.location.longitude,
      address: payload.location.address,
      landmark: payload.location.landmark ?? undefined,
      city: station.city,
      ward: payload.location.ward,
      zone: station.zone,
      policeStationName: station.name,
      beat: payload.location.beat ?? undefined,
      roadType: payload.location.roadType,
      accessWidthM: payload.location.accessWidthM ?? undefined,
      nearSensitiveLocation: payload.location.nearSensitiveLocation,
      sensitiveLocationNote: payload.location.sensitiveLocationNote ?? undefined,
    },
  };

  // Re-submission after CHANGES_REQUESTED reuses the existing pandal.
  const pandal = application.pandal
    ? await Pandal.findByIdAndUpdate(application.pandal, attributes, { new: true })
    : await Pandal.create({
        ...attributes,
        pandalCode: await nextPandalCode(year),
        organisation: application.organisation,
        year,
      });
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const stored = [];
  for (const doc of payload.documents ?? []) {
    if (!doc.dataUrl) continue;
    const file = await saveDataUrl(doc.dataUrl, "documents");
    stored.push({
      type: doc.type,
      fileName: doc.fileName || file.fileName,
      filePath: file.filePath,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      uploadedBy: user.id,
    });
  }
  if (stored.length) application.documents.push(...(stored as never[]));

  // One PENDING row per department — the approvals queue is now real work.
  const departments = await Department.find({ code: { $in: DEPARTMENT_ORDER } });
  for (const department of departments) {
    await DepartmentApproval.findOneAndUpdate(
      { application: application._id, department: department._id },
      {
        $set: {
          pandal: pandal._id,
          status: APPROVAL_STATUS.PENDING,
          decidedAt: null,
          officer: null,
          remarks: null,
        },
        $setOnInsert: { slaDueAt: new Date(now.getTime() + 3 * 86_400_000) },
      },
      { upsert: true },
    );
  }

  application.set({
    pandal: pandal._id,
    status: APPLICATION_STATUS.SUBMITTED,
    currentStep: 8,
    formData: payload,
    submittedAt: now,
  });
  await application.save();

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_SUBMITTED,
    entityType: "Application",
    entityId: String(application._id),
    pandalId: String(pandal._id),
    summary: `${application.applicationCode} submitted for ${pandal.name} with ${stored.length} document(s)`,
    actor: user,
  });

  await notify({
    title: `New application — ${application.applicationCode}`,
    body: `${pandal.name} at ${payload.location.ward} awaits review at ${station.name}.`,
    type: "INFO",
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Application",
    entityId: String(application._id),
    pandalId: String(pandal._id),
  });

  await recomputePandalRisk(String(pandal._id), "APPLICATION_SUBMITTED");

  return { application, pandal };
}

/** Moves SUBMITTED → UNDER_REVIEW the first time an officer opens it. */
export async function startReview(applicationId: string, user: SessionUser) {
  const application = await Application.findById(applicationId);
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status !== APPLICATION_STATUS.SUBMITTED) return application;

  application.set({ status: APPLICATION_STATUS.UNDER_REVIEW, reviewStartedAt: new Date() });
  await application.save();

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_REVIEW_STARTED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandal ? String(application.pandal) : null,
    summary: `Review started for ${application.applicationCode}`,
    actor: user,
  });

  return application;
}

/** Sends the application back to the organiser with a note on what to fix. */
export async function requestChanges(
  applicationId: string,
  user: SessionUser,
  remarks?: string,
) {
  const application = await Application.findById(applicationId).populate(
    "organisation",
    "owner name",
  );
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status === APPLICATION_STATUS.APPROVED) {
    throw new HttpError("An approved application cannot be sent back", 409);
  }

  application.set({
    status: APPLICATION_STATUS.CHANGES_REQUESTED,
    currentStep: 1,
    decisionRemarks: remarks,
  });
  await application.save();

  const organisation = application.organisation as unknown as { owner?: unknown } | null;

  await recordAudit({
    action: AUDIT_ACTIONS.DEPARTMENT_CHANGES_REQUESTED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandal ? String(application.pandal) : null,
    summary: remarks
      ? `Changes requested on ${application.applicationCode} — ${remarks}`
      : `Changes requested on ${application.applicationCode}`,
    actor: user,
  });

  await notify({
    title: "Changes requested",
    body: remarks ?? `${application.applicationCode} needs changes before it can proceed.`,
    type: "WARNING",
    userId: organisation?.owner ? String(organisation.owner) : null,
    entityType: "Application",
    entityId: applicationId,
  });

  return application;
}

/** The officer's review queue. */
export async function listApplications(
  user: SessionUser,
  filters: { status?: string; search?: string } = {},
) {
  const scopeIds = await scopedPandalIds(user);
  const query: Record<string, unknown> = {};

  if (scopeIds !== null) query.pandal = { $in: scopeIds };
  if (filters.status && filters.status !== "ALL") {
    query.status = filters.status === "OPEN"
      ? { $in: [APPLICATION_STATUS.SUBMITTED, APPLICATION_STATUS.UNDER_REVIEW] }
      : filters.status;
  } else {
    // The queue is about live work — drafts belong to the organiser's portal.
    query.status = { $ne: APPLICATION_STATUS.DRAFT };
  }
  if (filters.search) {
    const needle = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.applicationCode = needle;
  }

  const applications = await Application.find(query)
    .select("-formData -documents")
    .populate("organisation", "name presidentName presidentPhone")
    .populate("pandal", "name pandalCode status location currentRiskLevel")
    .sort({ submittedAt: -1, createdAt: -1 })
    .lean();

  const approvals = await DepartmentApproval.find({
    application: { $in: applications.map((a) => a._id) },
  })
    .populate("department", "code name")
    .lean();

  return applications.map((application) => ({
    ...application,
    approvals: approvals.filter((a) => String(a.application) === String(application._id)),
  }));
}

/** One application with everything a reviewer needs on screen. */
export async function getApplication(id: string, user: SessionUser) {
  const application = await Application.findById(id)
    .populate({ path: "organisation", populate: { path: "owner", select: "name email phone" } })
    .populate("submittedBy", "name email")
    .populate({ path: "pandal", populate: { path: "policeStation", select: "name" } })
    .lean();
  if (!application) return null;

  // An organiser only ever sees their own application.
  if (user.role === ROLES.ORGANISER) {
    const organisation = application.organisation as unknown as { owner?: { _id?: unknown } };
    if (String(organisation?.owner?._id ?? "") !== user.id) {
      throw new HttpError("This application belongs to another organisation", 403);
    }
  }

  const approvals = await DepartmentApproval.find({ application: id })
    .populate("department", "code name")
    .populate("officer", "name rank")
    .lean();

  const approvalsByDepartment = DEPARTMENT_ORDER.map((code) => {
    const found = approvals.find(
      (a) => (a.department as { code?: string } | null)?.code === code,
    );
    const department = found?.department as { name?: string } | null;
    const officer = found?.officer as { name?: string; rank?: string } | null;
    return {
      id: found?._id ? String(found._id) : null,
      code,
      name: department?.name ?? code,
      status: found?.status ?? APPROVAL_STATUS.PENDING,
      officer: officer?.name ?? null,
      officerRank: officer?.rank ?? null,
      remarks: found?.remarks ?? null,
      conditions: found?.conditions ?? null,
      slaDueAt: found?.slaDueAt ?? null,
      decidedAt: found?.decidedAt ?? null,
    };
  });

  return { application, approvalsByDepartment };
}

/** The organiser's own applications, newest first. */
export async function listMyApplications(user: SessionUser) {
  return Application.find({ submittedBy: user.id })
    .populate("pandal", "name pandalCode status")
    .sort({ createdAt: -1 })
    .lean();
}
