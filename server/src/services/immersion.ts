import { ImmersionPlan, ImmersionSlot, Organisation, Pandal, QRIdentity } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { nextImmersionCode } from "./codes.js";
import { AUDIT_ACTIONS, IMMERSION_STATUS, PANDAL_STATUS, ROLES } from "../lib/constants.js";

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
  const pandal = await Pandal.findById(input.pandalId);
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const org = await Organisation.findById(pandal.organisation).select("owner").lean();
  if (user.role === ROLES.ORGANISER && String(org?.owner) !== user.id) {
    throw new HttpError("This pandal does not belong to your organisation", 403);
  }
  if (!["APPROVED", "ACTIVE"].includes(pandal.status!)) {
    throw new HttpError("Immersion can only be registered for an approved pandal", 409);
  }

  const data = {
    requestedDate: new Date(input.requestedDate),
    vehicleType: input.vehicleType,
    vehicleNumber: input.vehicleNumber ?? undefined,
    driverName: input.driverName ?? undefined,
    driverPhone: input.driverPhone ?? undefined,
    personCount: input.personCount,
    escortRequired: (pandal.expectedDailyFootfall ?? 0) > 12_000,
  };

  const existing = await ImmersionPlan.findOne({ pandal: pandal._id });
  const plan = existing
    ? await ImmersionPlan.findByIdAndUpdate(existing._id, data, { new: true })
    : await ImmersionPlan.create({
        ...data,
        immersionCode: await nextImmersionCode(new Date().getFullYear()),
        pandal: pandal._id,
        status: IMMERSION_STATUS.REGISTERED,
        policeStatus: "PENDING",
      });

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_REGISTERED,
    entityType: "ImmersionPlan",
    entityId: String(plan!._id),
    pandalId: String(pandal._id),
    summary: `${plan!.immersionCode} registered for ${data.requestedDate.toDateString()} — ${input.vehicleType}, ${input.personCount} persons`,
    actor: user,
  });

  await notify({
    title: `Immersion registered — ${plan!.immersionCode}`,
    body: `${pandal.name} requests a slot on ${data.requestedDate.toDateString()}.`,
    targetRole: ROLES.TRAFFIC_OFFICER,
    entityType: "ImmersionPlan",
    entityId: String(plan!._id),
    pandalId: String(pandal._id),
  });

  return plan!;
}

export async function allocateSlot(planId: string, slotId: string, user: SessionUser) {
  const [plan, slot] = await Promise.all([
    ImmersionPlan.findById(planId),
    ImmersionSlot.findById(slotId),
  ]);
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (!slot) throw new HttpError("Slot not found", 404);
  if (slot.status === "CLOSED") throw new HttpError("This slot is closed", 409);
  if ((slot.allocated ?? 0) >= (slot.capacity ?? 0)) {
    throw new HttpError("This slot is already full", 409);
  }

  // Release the previously held slot before taking the new one.
  if (plan.slot && String(plan.slot) !== slotId) {
    await ImmersionSlot.findByIdAndUpdate(plan.slot, { $inc: { allocated: -1 }, status: "OPEN" });
  }

  if (String(plan.slot) !== slotId) {
    const updated = await ImmersionSlot.findByIdAndUpdate(
      slotId,
      { $inc: { allocated: 1 } },
      { new: true },
    );
    if (updated && (updated.allocated ?? 0) >= (updated.capacity ?? 0)) {
      await ImmersionSlot.findByIdAndUpdate(slotId, { status: "FULL" });
    }
  }

  plan.set({
    slot: slotId,
    requestedDate: slot.date,
    status: IMMERSION_STATUS.SLOT_ALLOCATED,
    policeStatus: "ALLOCATED",
  });
  await plan.save();

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_SLOT_ALLOCATED,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: String(plan.pandal),
    summary: `${plan.immersionCode} allocated ${slot.startTime}–${slot.endTime} on ${slot.date!.toDateString()} at ${slot.immersionPointName}`,
    actor: user,
  });

  const pandal = await Pandal.findById(plan.pandal).select("organisation").lean();
  const org = await Organisation.findById(pandal?.organisation).select("owner").lean();
  if (org?.owner) {
    await notify({
      title: `Immersion slot allocated — ${plan.immersionCode}`,
      body: `${slot.date!.toDateString()}, ${slot.startTime}–${slot.endTime} at ${slot.immersionPointName}.`,
      userId: String(org.owner),
      entityType: "ImmersionPlan",
      entityId: planId,
      pandalId: String(plan.pandal),
    });
  }

  return plan;
}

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
  const plan = await ImmersionPlan.findById(planId).populate("slot");
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (!plan.slot) throw new HttpError("Allocate a slot before assigning a route", 409);

  const slot = plan.slot as unknown as {
    latitude: number;
    longitude: number;
    immersionPointName: string;
  };
  const pandal = await Pandal.findById(plan.pandal).select("location").lean();
  const from = pandal?.location;

  // A straight three-point corridor; a production deployment would take this
  // from the GIS routing service.
  const route =
    from?.latitude != null
      ? {
          type: "LineString",
          coordinates: [
            [from.longitude, from.latitude],
            [(from.longitude! + slot.longitude) / 2, (from.latitude + slot.latitude) / 2 + 0.0015],
            [slot.longitude, slot.latitude],
          ],
        }
      : undefined;

  plan.set({
    holdingAreaName: input.holdingAreaName,
    trafficControls: input.trafficControls,
    route,
    routeDistanceKm: input.routeDistanceKm ?? undefined,
    escortRequired: input.escortRequired ?? plan.escortRequired,
    status: IMMERSION_STATUS.ROUTE_ASSIGNED,
    policeStatus: "ROUTE_ASSIGNED",
  });
  await plan.save();

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_ROUTE_ASSIGNED,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: String(plan.pandal),
    summary: `${plan.immersionCode} routed via ${input.holdingAreaName} to ${slot.immersionPointName}`,
    actor: user,
  });

  return plan;
}

export async function advanceImmersion(
  planId: string,
  stage: "VERIFIED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED",
  user: SessionUser,
  remarks?: string,
) {
  const plan = await ImmersionPlan.findById(planId);
  if (!plan) throw new HttpError("Immersion plan not found", 404);

  const now = new Date();
  const patch: Record<string, unknown> = { status: stage, remarks: remarks ?? plan.remarks };

  if (stage === "VERIFIED") {
    if (plan.status !== IMMERSION_STATUS.ROUTE_ASSIGNED) {
      throw new HttpError("Assign a route before verifying", 409);
    }
    patch.policeStatus = "VERIFIED";
  } else if (stage === "IN_PROGRESS") {
    patch.policeStatus = "IN_TRANSIT";
    patch.departedAt = now;
  } else if (stage === "COMPLETED") {
    patch.policeStatus = "COMPLETED";
    patch.arrivedAt = plan.arrivedAt ?? now;
    patch.completedAt = now;
  } else {
    patch.policeStatus = "CANCELLED";
    if (plan.slot) {
      await ImmersionSlot.findByIdAndUpdate(plan.slot, { $inc: { allocated: -1 }, status: "OPEN" });
    }
  }

  plan.set(patch);
  await plan.save();

  await recordAudit({
    action:
      stage === "VERIFIED"
        ? AUDIT_ACTIONS.IMMERSION_VERIFIED
        : stage === "IN_PROGRESS"
          ? AUDIT_ACTIONS.IMMERSION_STARTED
          : AUDIT_ACTIONS.IMMERSION_COMPLETED,
    entityType: "ImmersionPlan",
    entityId: planId,
    pandalId: String(plan.pandal),
    summary:
      stage === "COMPLETED"
        ? `${plan.immersionCode} completed`
        : `${plan.immersionCode} — ${stage.replace("_", " ").toLowerCase()}`,
    actor: user,
  });

  return plan;
}

/** Closes the season for a pandal whose immersion is complete. */
export async function archiveAfterImmersion(planId: string, user: SessionUser) {
  const plan = await ImmersionPlan.findById(planId);
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (plan.status !== IMMERSION_STATUS.COMPLETED) {
    throw new HttpError("The immersion must be completed before archiving", 409);
  }

  const pandal = await Pandal.findByIdAndUpdate(
    plan.pandal,
    { status: PANDAL_STATUS.ARCHIVED, archivedAt: new Date() },
    { new: true },
  );
  await QRIdentity.findOneAndUpdate({ pandal: plan.pandal }, { status: "EXPIRED" });

  await recordAudit({
    action: AUDIT_ACTIONS.PANDAL_ARCHIVED,
    entityType: "Pandal",
    entityId: String(plan.pandal),
    pandalId: String(plan.pandal),
    summary: `${pandal?.name} archived after immersion ${plan.immersionCode}`,
    actor: user,
  });

  return { archived: true };
}
