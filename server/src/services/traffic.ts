import { TrafficIncident, TrafficPlan } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { recordAudit } from "./audit.js";
import { AUDIT_ACTIONS } from "../lib/constants.js";

/** Traffic measures: hotspots, diversions, parking, blocks, corridors. */

export async function createTrafficPlan(
  user: SessionUser,
  input: {
    title: string;
    type: string;
    description?: string | null;
    ward?: string | null;
    city?: string;
    latitude: number;
    longitude: number;
    severity?: string;
    status?: string;
    pandalId?: string | null;
    activeFrom?: string | null;
    activeTo?: string | null;
  },
) {
  const plan = await TrafficPlan.create({
    title: input.title,
    type: input.type,
    description: input.description ?? undefined,
    ward: input.ward ?? undefined,
    city: input.city,
    latitude: input.latitude,
    longitude: input.longitude,
    severity: input.severity ?? "MEDIUM",
    status: input.status ?? "ACTIVE",
    activeFrom: input.activeFrom ? new Date(input.activeFrom) : new Date(),
    activeTo: input.activeTo ? new Date(input.activeTo) : undefined,
    pandal: input.pandalId ?? undefined,
    createdBy: user.id,
  });

  await recordAudit({
    action: AUDIT_ACTIONS.TRAFFIC_PLAN_CREATED,
    entityType: "TrafficPlan",
    entityId: String(plan._id),
    pandalId: input.pandalId ?? null,
    summary: `${input.type.replace(/_/g, " ")} created — ${input.title}`,
    actor: user,
  });

  return plan;
}

export async function updateTrafficPlan(
  id: string,
  user: SessionUser,
  input: { status?: string; severity?: string; description?: string | null },
) {
  const plan = await TrafficPlan.findById(id);
  if (!plan) throw new HttpError("Traffic measure not found", 404);

  if (input.status) {
    plan.status = input.status;
    // Lifting a measure stamps the moment it stopped applying.
    plan.activeTo = input.status === "LIFTED" ? new Date() : undefined;
  }
  if (input.severity) plan.severity = input.severity;
  if (input.description !== undefined) plan.description = input.description ?? undefined;
  await plan.save();

  await recordAudit({
    action: AUDIT_ACTIONS.TRAFFIC_PLAN_UPDATED,
    entityType: "TrafficPlan",
    entityId: id,
    pandalId: plan.pandal ? String(plan.pandal) : null,
    summary: `${plan.title} set to ${plan.status}`,
    actor: user,
  });

  return plan;
}

/** Everything the /traffic screen renders, minus the map payload. */
export async function getTrafficBoard() {
  const [plans, incidents, byType] = await Promise.all([
    TrafficPlan.find()
      .populate("pandal", "name")
      .populate("createdBy", "name")
      .sort({ status: 1, severity: -1 })
      .lean(),
    TrafficIncident.find()
      .populate("pandal", "name")
      .sort({ reportedAt: -1 })
      .limit(30)
      .lean(),
    TrafficPlan.aggregate<{ _id: string; count: number }>([
      { $match: { status: { $in: ["ACTIVE", "PLANNED"] } } },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]),
  ]);

  const incidentCounts = await TrafficIncident.aggregate<{ _id: unknown; count: number }>([
    { $match: { trafficPlan: { $in: plans.map((p) => p._id) } } },
    { $group: { _id: "$trafficPlan", count: { $sum: 1 } } },
  ]);
  const incidentsBy = new Map(incidentCounts.map((r) => [String(r._id), r.count]));

  return {
    plans: plans.map((p) => ({ ...p, incidentCount: incidentsBy.get(String(p._id)) ?? 0 })),
    incidents,
    byType: byType.map((t) => ({ type: t._id, count: t.count })),
  };
}
