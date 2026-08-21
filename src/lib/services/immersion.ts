import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { nextImmersionCode } from "@/lib/services/codes";
import {
  AUDIT_ACTIONS,
  IMMERSION_STATUS,
  PANDAL_STATUS,
  ROLES,
} from "@/lib/constants/domain";

/**
 * IMMERSION LIFECYCLE
 *
 *   Register → Allocate slot → Route → Verify → Monitor → Close
 *
 * Slot capacity is enforced here so two organisers cannot be given the last
 * place in the same window, and completion is what allows a pandal to be
 * archived for the season.
 */

export async function registerImmersion(
  user: SessionUser,
  input: {
    pandalId: string;
    requestedDate: string;
    vehicleType: string;
    vehicleNumber?: string | null;
    driverName?: string | null;
    driverPhone?: string | null;
    personCount: number;
  },
) {
  const pandal = await prisma.pandal.findUnique({
    where: { id: input.pandalId },
    include: { organisation: true, immersionPlan: true },
  });
  if (!pandal) throw new HttpError("Pandal not found", 404);

  // An organiser may only register for their own pandal.
  if (
    user.role === ROLES.ORGANISER &&
    pandal.organisation.ownerUserId !== user.id
  ) {
    throw new HttpError("This pandal does not belong to your organisation", 403);
  }
  if (!["APPROVED", "ACTIVE"].includes(pandal.status)) {
    throw new HttpError(
      "Immersion can only be registered for an approved pandal",
      409,
    );
  }

  const data = {
    requestedDate: new Date(input.requestedDate),
    vehicleType: input.vehicleType,
    vehicleNumber: input.vehicleNumber ?? null,
    driverName: input.driverName ?? null,
    driverPhone: input.driverPhone ?? null,
    personCount: input.personCount,
    escortRequired: pandal.expectedDailyFootfall > 12_000,
  };

  const plan = pandal.immersionPlan
    ? await prisma.immersionPlan.update({
        where: { pandalId: pandal.id },
        data,
      })
    : await prisma.immersionPlan.create({
        data: {
          ...data,
          immersionCode: await nextImmersionCode(prisma, new Date().getFullYear()),
          pandalId: pandal.id,
          status: IMMERSION_STATUS.REGISTERED,
          policeStatus: "PENDING",
        },
      });

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_REGISTERED,
    entityType: "ImmersionPlan",
    entityId: plan.id,
    pandalId: pandal.id,
    summary: `${plan.immersionCode} registered for ${data.requestedDate.toDateString()} — ${input.vehicleType}, ${input.personCount} persons`,
    actor: user,
  });

  await notify({
    title: `Immersion registered — ${plan.immersionCode}`,
    body: `${pandal.name} requests a slot on ${data.requestedDate.toDateString()}.`,
    type: "INFO",
    targetRole: ROLES.TRAFFIC_OFFICER,
    entityType: "ImmersionPlan",
    entityId: plan.id,
    pandalId: pandal.id,
  });

  return plan;
}

/** Allocates a time slot, respecting capacity. */
export async function allocateSlot(
  planId: string,
  slotId: string,
  user: SessionUser,
) {
  const [plan, slot] = await Promise.all([
    prisma.immersionPlan.findUnique({
      where: { id: planId },
      include: { pandal: { include: { organisation: true } } },
    }),
    prisma.immersionSlot.findUnique({ where: { id: slotId } }),
  ]);
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (!slot) throw new HttpError("Slot not found", 404);
  if (slot.status === "CLOSED") throw new HttpError("This slot is closed", 409);
  if (slot.allocated >= slot.capacity) {
    throw new HttpError("This slot is already full", 409);
  }

  // Release the previously held slot before taking the new one.
  if (plan.slotId && plan.slotId !== slotId) {
    await prisma.immersionSlot.update({
      where: { id: plan.slotId },
      data: { allocated: { decrement: 1 } },
    });
  }

  if (plan.slotId !== slotId) {
    const updatedSlot = await prisma.immersionSlot.update({
      where: { id: slotId },
      data: { allocated: { increment: 1 } },
    });
    if (updatedSlot.allocated >= updatedSlot.capacity) {
      await prisma.immersionSlot.update({
        where: { id: slotId },
        data: { status: "FULL" },
      });
    }
  }

  const updated = await prisma.immersionPlan.update({
    where: { id: planId },
    data: {
      slotId,
      requestedDate: slot.date,
      status: IMMERSION_STATUS.SLOT_ALLOCATED,
      policeStatus: "ALLOCATED",
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_SLOT_ALLOCATED,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: plan.pandalId,
    summary: `${plan.immersionCode} allocated ${slot.startTime}–${slot.endTime} on ${slot.date.toDateString()} at ${slot.immersionPointName}`,
    actor: user,
  });

  await notify({
    title: `Immersion slot allocated — ${plan.immersionCode}`,
    body: `${slot.date.toDateString()}, ${slot.startTime}–${slot.endTime} at ${slot.immersionPointName}.`,
    type: "INFO",
    userId: plan.pandal.organisation.ownerUserId,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: plan.pandalId,
  });

  return updated;
}

/** Assigns the GIS route, holding area and traffic controls. */
export async function assignRoute(
  planId: string,
  input: {
    holdingAreaName: string;
    trafficControls: string;
    routeDistanceKm?: number | null;
    escortRequired?: boolean;
  },
  user: SessionUser,
) {
  const plan = await prisma.immersionPlan.findUnique({
    where: { id: planId },
    include: {
      slot: true,
      pandal: { include: { location: true, organisation: true } },
    },
  });
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (!plan.slot) {
    throw new HttpError("Allocate a slot before assigning a route", 409);
  }

  // A straight three-point corridor from the pandal to the immersion point.
  // A production deployment would take this from the GIS routing service.
  const from = plan.pandal.location;
  const routeJson =
    from && plan.slot
      ? JSON.stringify({
          type: "LineString",
          coordinates: [
            [from.longitude, from.latitude],
            [
              (from.longitude + plan.slot.longitude) / 2,
              (from.latitude + plan.slot.latitude) / 2 + 0.0015,
            ],
            [plan.slot.longitude, plan.slot.latitude],
          ],
        })
      : null;

  const updated = await prisma.immersionPlan.update({
    where: { id: planId },
    data: {
      holdingAreaName: input.holdingAreaName,
      trafficControls: input.trafficControls,
      routeJson,
      routeDistanceKm: input.routeDistanceKm ?? null,
      escortRequired: input.escortRequired ?? plan.escortRequired,
      status: IMMERSION_STATUS.ROUTE_ASSIGNED,
      policeStatus: "ROUTE_ASSIGNED",
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_ROUTE_ASSIGNED,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: plan.pandalId,
    summary: `${plan.immersionCode} routed via ${input.holdingAreaName} to ${plan.slot.immersionPointName}`,
    actor: user,
  });

  await notify({
    title: `Immersion route assigned — ${plan.immersionCode}`,
    body: `Holding area: ${input.holdingAreaName}. ${input.trafficControls}`,
    type: "INFO",
    userId: plan.pandal.organisation.ownerUserId,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: plan.pandalId,
  });

  return updated;
}

/** Police verification at the holding area, then departure and arrival. */
export async function advanceImmersion(
  planId: string,
  stage: "VERIFIED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED",
  user: SessionUser,
  remarks?: string,
) {
  const plan = await prisma.immersionPlan.findUnique({
    where: { id: planId },
    include: { pandal: { include: { organisation: true } }, slot: true },
  });
  if (!plan) throw new HttpError("Immersion plan not found", 404);

  const now = new Date();
  const data: Record<string, unknown> = { status: stage, remarks: remarks ?? plan.remarks };

  if (stage === "VERIFIED") {
    if (plan.status !== IMMERSION_STATUS.ROUTE_ASSIGNED) {
      throw new HttpError("Assign a route before verifying", 409);
    }
    data.policeStatus = "VERIFIED";
  } else if (stage === "IN_PROGRESS") {
    data.policeStatus = "IN_TRANSIT";
    data.departedAt = now;
  } else if (stage === "COMPLETED") {
    data.policeStatus = "COMPLETED";
    data.arrivedAt = plan.arrivedAt ?? now;
    data.completedAt = now;
  } else if (stage === "CANCELLED") {
    data.policeStatus = "CANCELLED";
    if (plan.slotId) {
      await prisma.immersionSlot.update({
        where: { id: plan.slotId },
        data: { allocated: { decrement: 1 }, status: "OPEN" },
      });
    }
  }

  const updated = await prisma.immersionPlan.update({
    where: { id: planId },
    data,
  });

  const action =
    stage === "VERIFIED"
      ? AUDIT_ACTIONS.IMMERSION_VERIFIED
      : stage === "IN_PROGRESS"
        ? AUDIT_ACTIONS.IMMERSION_STARTED
        : AUDIT_ACTIONS.IMMERSION_COMPLETED;

  await recordAudit({
    action,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: plan.pandalId,
    summary:
      stage === "COMPLETED"
        ? `${plan.immersionCode} completed at ${plan.slot?.immersionPointName ?? "the immersion point"}`
        : `${plan.immersionCode} — ${stage.replace("_", " ").toLowerCase()}`,
    actor: user,
  });

  if (stage === "COMPLETED") {
    await notify({
      title: `Immersion completed — ${plan.immersionCode}`,
      body: `${plan.pandal.name} immersion completed. The pandal can now be archived.`,
      type: "INFO",
      userId: plan.pandal.organisation.ownerUserId,
      entityType: "ImmersionPlan",
      entityId: planId,
      pandalId: plan.pandalId,
    });
  }

  return updated;
}

/** Closes the season for a pandal whose immersion is complete. */
export async function archiveAfterImmersion(planId: string, user: SessionUser) {
  const plan = await prisma.immersionPlan.findUnique({
    where: { id: planId },
    include: { pandal: true },
  });
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (plan.status !== IMMERSION_STATUS.COMPLETED) {
    throw new HttpError("The immersion must be completed before archiving", 409);
  }

  await prisma.pandal.update({
    where: { id: plan.pandalId },
    data: { status: PANDAL_STATUS.ARCHIVED, archivedAt: new Date() },
  });

  await prisma.qRIdentity
    .update({
      where: { pandalId: plan.pandalId },
      data: { status: "EXPIRED" },
    })
    .catch(() => {
      /* a pandal without a QR is still archivable */
    });

  await recordAudit({
    action: AUDIT_ACTIONS.PANDAL_ARCHIVED,
    entityType: "Pandal",
    entityId: plan.pandalId,
    pandalId: plan.pandalId,
    summary: `${plan.pandal.name} archived after immersion ${plan.immersionCode}`,
    actor: user,
  });

  return { archived: true };
}
