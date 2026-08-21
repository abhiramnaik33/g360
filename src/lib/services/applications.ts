import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { nextApplicationCode, nextPandalCode } from "@/lib/services/codes";
import { generateQrIdentity } from "@/lib/services/qr";
import { recomputePandalRisk } from "@/lib/services/risk";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  DEPARTMENT_ORDER,
  PANDAL_STATUS,
  ROLES,
  type DepartmentCode,
} from "@/lib/constants/domain";

/**
 * APPLICATION LIFECYCLE
 *
 *   Draft → Submitted → Under Review → Department Approval → Approved → Activated
 *
 * Submission creates the Pandal record up front (in PENDING) so the pandal is
 * the spine of everything that follows — location, documents, approvals and
 * the audit timeline all hang off it from the first moment.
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
  documents: Array<{
    type: string;
    dataUrl?: string;
    fileName: string;
    filePath?: string;
    mimeType?: string;
    sizeBytes?: number;
  }>;
  immersion?: {
    requestedDate?: string | null;
    vehicleType?: string | null;
    vehicleNumber?: string | null;
    personCount?: number | null;
    escortRequired?: boolean;
  } | null;
};

/** Creates or updates the organiser's working draft. */
export async function saveDraft(
  user: SessionUser,
  payload: Partial<ApplicationPayload>,
  step: number,
  applicationId?: string,
) {
  const organisation = await prisma.organisation.findFirst({
    where: { ownerUserId: user.id },
  });
  if (!organisation) {
    throw new HttpError(
      "No organisation is linked to this account. Contact the command centre.",
      409,
    );
  }

  if (applicationId) {
    const existing = await prisma.application.findFirst({
      where: { id: applicationId, submittedByUserId: user.id },
    });
    if (!existing) throw new HttpError("Application not found", 404);
    if (existing.status !== APPLICATION_STATUS.DRAFT &&
        existing.status !== APPLICATION_STATUS.CHANGES_REQUESTED) {
      throw new HttpError("This application can no longer be edited", 409);
    }

    return prisma.application.update({
      where: { id: applicationId },
      data: {
        formData: JSON.stringify(payload),
        currentStep: step,
      },
    });
  }

  const year = new Date().getFullYear();
  return prisma.application.create({
    data: {
      applicationCode: await nextApplicationCode(prisma, year),
      organisationId: organisation.id,
      submittedByUserId: user.id,
      status: APPLICATION_STATUS.DRAFT,
      currentStep: step,
      formData: JSON.stringify(payload),
    },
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
  storedDocuments: Array<{
    type: string;
    fileName: string;
    filePath: string;
    mimeType: string;
    sizeBytes: number;
  }>,
) {
  const application = await prisma.application.findFirst({
    where: { id: applicationId, submittedByUserId: user.id },
    include: { organisation: true },
  });
  if (!application) throw new HttpError("Application not found", 404);
  if (
    ![APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.CHANGES_REQUESTED].includes(
      application.status as "DRAFT" | "CHANGES_REQUESTED",
    )
  ) {
    throw new HttpError("This application has already been submitted", 409);
  }

  const station = await prisma.policeStation.findUnique({
    where: { id: payload.location.policeStationId },
  });
  if (!station) throw new HttpError("Select a valid police station", 422);

  const now = new Date();
  const year = now.getFullYear();

  // Keep the organiser's own record current with what they just declared.
  await prisma.organisation.update({
    where: { id: application.organisationId },
    data: {
      name: payload.organisation.name,
      type: payload.organisation.type,
      registrationNumber: payload.organisation.registrationNumber ?? null,
      establishedYear: payload.organisation.establishedYear ?? null,
      address: payload.organisation.address,
      ward: payload.location.ward,
      presidentName: payload.organisation.presidentName,
      presidentPhone: payload.organisation.presidentPhone,
      secretaryName: payload.organisation.secretaryName ?? null,
      secretaryPhone: payload.organisation.secretaryPhone ?? null,
      email: payload.organisation.email ?? null,
    },
  });

  // Re-submission after CHANGES_REQUESTED reuses the existing pandal.
  const pandal = application.pandalId
    ? await prisma.pandal.update({
        where: { id: application.pandalId },
        data: {
          name: payload.festival.pandalName,
          status: PANDAL_STATUS.PENDING,
          policeStationId: station.id,
          festivalStartDate: new Date(payload.festival.festivalStartDate),
          festivalEndDate: new Date(payload.festival.festivalEndDate),
          expectedDailyFootfall: payload.festival.expectedDailyFootfall,
          peakHoursStart: payload.festival.peakHoursStart,
          peakHoursEnd: payload.festival.peakHoursEnd,
          soundSystemUsed: payload.festival.soundSystemUsed,
          soundStartTime: payload.festival.soundStartTime ?? null,
          soundEndTime: payload.festival.soundEndTime ?? null,
          volunteerCount: payload.festival.volunteerCount,
          pandalSizeSqm: payload.festival.pandalSizeSqm ?? null,
          idolHeightFt: payload.festival.idolHeightFt ?? null,
          fireExtinguishers: payload.safety.fireExtinguishers,
          fireNocNumber: payload.safety.fireNocNumber ?? null,
          electricalLoadKw: payload.safety.electricalLoadKw ?? null,
          electricalContractor: payload.safety.electricalContractor ?? null,
          emergencyExits: payload.safety.emergencyExits,
          cctvCameras: payload.safety.cctvCameras,
          firstAidAvailable: payload.safety.firstAidAvailable,
          drinkingWaterAvailable: payload.safety.drinkingWaterAvailable,
          toiletsAvailable: payload.safety.toiletsAvailable,
        },
      })
    : await prisma.pandal.create({
        data: {
          pandalCode: await nextPandalCode(prisma, year),
          name: payload.festival.pandalName,
          organisationId: application.organisationId,
          status: PANDAL_STATUS.PENDING,
          year,
          policeStationId: station.id,
          festivalStartDate: new Date(payload.festival.festivalStartDate),
          festivalEndDate: new Date(payload.festival.festivalEndDate),
          expectedDailyFootfall: payload.festival.expectedDailyFootfall,
          peakHoursStart: payload.festival.peakHoursStart,
          peakHoursEnd: payload.festival.peakHoursEnd,
          soundSystemUsed: payload.festival.soundSystemUsed,
          soundStartTime: payload.festival.soundStartTime ?? null,
          soundEndTime: payload.festival.soundEndTime ?? null,
          volunteerCount: payload.festival.volunteerCount,
          pandalSizeSqm: payload.festival.pandalSizeSqm ?? null,
          idolHeightFt: payload.festival.idolHeightFt ?? null,
          fireExtinguishers: payload.safety.fireExtinguishers,
          fireNocNumber: payload.safety.fireNocNumber ?? null,
          electricalLoadKw: payload.safety.electricalLoadKw ?? null,
          electricalContractor: payload.safety.electricalContractor ?? null,
          emergencyExits: payload.safety.emergencyExits,
          cctvCameras: payload.safety.cctvCameras,
          firstAidAvailable: payload.safety.firstAidAvailable,
          drinkingWaterAvailable: payload.safety.drinkingWaterAvailable,
          toiletsAvailable: payload.safety.toiletsAvailable,
        },
      });

  await prisma.pandalLocation.upsert({
    where: { pandalId: pandal.id },
    create: {
      pandalId: pandal.id,
      latitude: payload.location.latitude,
      longitude: payload.location.longitude,
      address: payload.location.address,
      landmark: payload.location.landmark ?? null,
      ward: payload.location.ward,
      zone: station.zone,
      policeStationName: station.name,
      beat: payload.location.beat ?? null,
      roadType: payload.location.roadType,
      accessWidthM: payload.location.accessWidthM ?? null,
      nearSensitiveLocation: payload.location.nearSensitiveLocation,
      sensitiveLocationNote: payload.location.sensitiveLocationNote ?? null,
    },
    update: {
      latitude: payload.location.latitude,
      longitude: payload.location.longitude,
      address: payload.location.address,
      landmark: payload.location.landmark ?? null,
      ward: payload.location.ward,
      zone: station.zone,
      policeStationName: station.name,
      beat: payload.location.beat ?? null,
      roadType: payload.location.roadType,
      accessWidthM: payload.location.accessWidthM ?? null,
      nearSensitiveLocation: payload.location.nearSensitiveLocation,
      sensitiveLocationNote: payload.location.sensitiveLocationNote ?? null,
    },
  });

  if (storedDocuments.length) {
    await prisma.document.createMany({
      data: storedDocuments.map((doc) => ({
        applicationId: application.id,
        pandalId: pandal.id,
        type: doc.type,
        fileName: doc.fileName,
        filePath: doc.filePath,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        uploadedByUserId: user.id,
      })),
    });
  }

  // One PENDING row per department — the approvals queue is now real work.
  const departments = await prisma.department.findMany({
    where: { code: { in: [...DEPARTMENT_ORDER] } },
  });
  for (const department of departments) {
    await prisma.departmentApproval.upsert({
      where: {
        applicationId_departmentId: {
          applicationId: application.id,
          departmentId: department.id,
        },
      },
      create: {
        applicationId: application.id,
        pandalId: pandal.id,
        departmentId: department.id,
        status: APPROVAL_STATUS.PENDING,
        slaDueAt: new Date(now.getTime() + 3 * 86_400_000),
      },
      update: {
        pandalId: pandal.id,
        status: APPROVAL_STATUS.PENDING,
        decidedAt: null,
        officerUserId: null,
        remarks: null,
      },
    });
  }

  const updated = await prisma.application.update({
    where: { id: application.id },
    data: {
      pandalId: pandal.id,
      status: APPLICATION_STATUS.SUBMITTED,
      currentStep: 8,
      formData: JSON.stringify(payload),
      submittedAt: now,
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_SUBMITTED,
    entityType: "Application",
    entityId: application.id,
    pandalId: pandal.id,
    summary: `${application.applicationCode} submitted for ${pandal.name} with ${storedDocuments.length} document(s)`,
    actor: user,
  });

  await notify({
    title: `New application — ${application.applicationCode}`,
    body: `${pandal.name} at ${payload.location.ward} awaits review at ${station.name}.`,
    type: "INFO",
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Application",
    entityId: application.id,
    pandalId: pandal.id,
  });

  await recomputePandalRisk(pandal.id, "APPLICATION_SUBMITTED");

  return { application: updated, pandal };
}

/** Moves SUBMITTED → UNDER_REVIEW the first time an officer opens it. */
export async function startReview(applicationId: string, user: SessionUser) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
  });
  if (!application) throw new HttpError("Application not found", 404);
  if (application.status !== APPLICATION_STATUS.SUBMITTED) return application;

  const updated = await prisma.application.update({
    where: { id: applicationId },
    data: {
      status: APPLICATION_STATUS.UNDER_REVIEW,
      reviewStartedAt: new Date(),
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_REVIEW_STARTED,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
    summary: `Review started for ${application.applicationCode}`,
    actor: user,
  });

  return updated;
}

/**
 * A single department's decision. When the last department clears, the
 * application is approved and the pandal advances to APPROVED with a QR issued.
 */
export async function decideDepartmentApproval(
  approvalId: string,
  decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED",
  input: { remarks: string; conditions?: string | null },
  user: SessionUser,
) {
  const approval = await prisma.departmentApproval.findUnique({
    where: { id: approvalId },
    include: {
      department: true,
      application: { include: { organisation: true } },
      pandal: true,
    },
  });
  if (!approval) throw new HttpError("Approval not found", 404);
  if (approval.status !== APPROVAL_STATUS.PENDING) {
    throw new HttpError("This department has already recorded a decision", 409);
  }

  // A department officer may only decide for their own department; police and
  // command roles can act across departments.
  const departmentCode = approval.department.code as DepartmentCode;
  if (
    user.role === ROLES.DEPARTMENT_OFFICER &&
    user.departmentCode !== departmentCode
  ) {
    throw new HttpError(
      `You can only decide ${user.departmentCode} approvals`,
      403,
    );
  }
  if (user.role === ROLES.TRAFFIC_OFFICER && departmentCode !== "TRAFFIC") {
    throw new HttpError("You can only decide TRAFFIC approvals", 403);
  }

  const now = new Date();

  await prisma.departmentApproval.update({
    where: { id: approvalId },
    data: {
      status: decision,
      officerUserId: user.id,
      remarks: input.remarks,
      conditions: decision === "APPROVED" ? (input.conditions ?? null) : null,
      decidedAt: now,
    },
  });

  const auditAction =
    decision === "APPROVED"
      ? AUDIT_ACTIONS.DEPARTMENT_APPROVED
      : decision === "REJECTED"
        ? AUDIT_ACTIONS.DEPARTMENT_REJECTED
        : AUDIT_ACTIONS.DEPARTMENT_CHANGES_REQUESTED;

  await recordAudit({
    action: auditAction,
    entityType: "DepartmentApproval",
    entityId: approvalId,
    pandalId: approval.pandalId,
    departmentCode,
    summary: `${departmentCode} ${decision.toLowerCase().replace("_", " ")} — ${input.remarks}`,
    actor: user,
  });

  const ownerUserId = approval.application.organisation.ownerUserId;

  // ---- Rejection ends the application immediately ----
  if (decision === "REJECTED") {
    await prisma.application.update({
      where: { id: approval.applicationId },
      data: {
        status: APPLICATION_STATUS.REJECTED,
        decidedAt: now,
        decisionRemarks: `${departmentCode}: ${input.remarks}`,
      },
    });
    if (approval.pandalId) {
      await prisma.pandal.update({
        where: { id: approval.pandalId },
        data: { status: PANDAL_STATUS.REJECTED },
      });
    }
    await recordAudit({
      action: AUDIT_ACTIONS.APPLICATION_REJECTED,
      entityType: "Application",
      entityId: approval.applicationId,
      pandalId: approval.pandalId,
      departmentCode,
      summary: `${approval.application.applicationCode} rejected on ${departmentCode} objection`,
      actor: user,
    });
    await notify({
      title: `Application rejected — ${approval.application.applicationCode}`,
      body: `${departmentCode}: ${input.remarks}`,
      type: "CRITICAL",
      userId: ownerUserId,
      entityType: "Application",
      entityId: approval.applicationId,
      pandalId: approval.pandalId,
    });
    return { outcome: "REJECTED" as const };
  }

  // ---- Changes requested sends it back to the organiser ----
  if (decision === "CHANGES_REQUESTED") {
    await prisma.application.update({
      where: { id: approval.applicationId },
      data: { status: APPLICATION_STATUS.CHANGES_REQUESTED },
    });
    await notify({
      title: `Changes requested — ${approval.application.applicationCode}`,
      body: `${departmentCode}: ${input.remarks}`,
      type: "WARNING",
      userId: ownerUserId,
      entityType: "Application",
      entityId: approval.applicationId,
      pandalId: approval.pandalId,
    });
    return { outcome: "CHANGES_REQUESTED" as const };
  }

  // ---- Approval: is this the last department? ----
  const outstanding = await prisma.departmentApproval.count({
    where: {
      applicationId: approval.applicationId,
      status: { not: APPROVAL_STATUS.APPROVED },
    },
  });

  if (outstanding > 0) {
    return { outcome: "APPROVED" as const, remainingDepartments: outstanding };
  }

  // Every department has cleared — approve and issue the pandal identity.
  await prisma.application.update({
    where: { id: approval.applicationId },
    data: {
      status: APPLICATION_STATUS.APPROVED,
      decidedAt: now,
      decisionRemarks:
        "All departmental clearances received. Permission granted subject to conditions.",
    },
  });

  if (approval.pandalId && approval.pandal) {
    const festivalStart = approval.pandal.festivalStartDate ?? now;
    const festivalEnd =
      approval.pandal.festivalEndDate ?? new Date(now.getTime() + 11 * 86_400_000);

    await prisma.pandal.update({
      where: { id: approval.pandalId },
      data: {
        status: PANDAL_STATUS.APPROVED,
        permissionValidFrom: festivalStart,
        permissionValidTo: festivalEnd,
      },
    });

    await generateQrIdentity(approval.pandalId);

    await recordAudit({
      action: AUDIT_ACTIONS.APPLICATION_APPROVED,
      entityType: "Application",
      entityId: approval.applicationId,
      pandalId: approval.pandalId,
      summary: `${approval.application.applicationCode} approved — all five departments cleared`,
      actor: user,
    });
    await recordAudit({
      action: AUDIT_ACTIONS.QR_GENERATED,
      entityType: "Pandal",
      entityId: approval.pandalId,
      pandalId: approval.pandalId,
      summary: `Pandal ID ${approval.pandal.pandalCode} issued with a dynamic QR identity`,
      actor: user,
    });

    await recomputePandalRisk(approval.pandalId, "APPLICATION_APPROVED", user.id);
  }

  await notify({
    title: `Application approved — ${approval.application.applicationCode}`,
    body: `${approval.pandal?.name ?? "Your pandal"} is approved. Your Pandal ID and QR code are ready.`,
    type: "INFO",
    userId: ownerUserId,
    entityType: "Application",
    entityId: approval.applicationId,
    pandalId: approval.pandalId,
  });

  return { outcome: "FULLY_APPROVED" as const };
}
